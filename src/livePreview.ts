/**
 * Live Preview: replaces `@trigger …` lines with a block widget unless the
 * selection touches that line (then the source is shown for editing).
 *
 * Block decorations must come from a StateField, not a ViewPlugin.
 */

import { EditorState, Extension, RangeSetBuilder, StateEffect, StateField, Text, Transaction } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { findDirectives, LocatedDirective, MapDirective } from "./parser";
import { renderMap, RenderHost } from "./render";
import { parseSize, resolveSize } from "./size";

/** Dispatch to force a rebuild (e.g. after settings changed). */
export const refreshEffect = StateEffect.define<null>();

const cleanupFor = new WeakMap<HTMLElement, () => void>();

/**
 * Documents are immutable, so the scan result can be reused for every
 * transaction that only moves the cursor.
 */
const scanCache = new WeakMap<Text, LocatedDirective[]>();
function directivesIn(doc: Text): LocatedDirective[] {
	let found = scanCache.get(doc);
	if (!found) {
		found = doc.length === 0 ? [] : findDirectives(doc.toString().split("\n"));
		scanCache.set(doc, found);
	}
	return found;
}

class MapWidget extends WidgetType {
	constructor(
		private host: RenderHost,
		private d: MapDirective,
		private generation: number,
	) {
		super();
	}

	eq(other: MapWidget): boolean {
		return (
			other.generation === this.generation &&
			other.d.service === this.d.service &&
			other.d.place === this.d.place &&
			other.d.sizeText === this.d.sizeText
		);
	}

	toDOM(view: EditorView): HTMLElement {
		// Create in the editor's own document (pop-out windows have their own).
		const dom = view.dom.ownerDocument.createElement("div");
		dom.className = "ttm-block ttm-live";
		cleanupFor.set(dom, renderMap(dom, this.d, this.host));
		// Clicking outside the iframe/link moves the cursor onto the line to edit it.
		dom.addEventListener("mousedown", (ev) => {
			const target = ev.target as Element | null;
			if (target?.closest?.("a, iframe, .leaflet-container")) return;
			ev.preventDefault();
			const pos = view.posAtDOM(dom);
			view.dispatch({ selection: { anchor: pos } });
			view.focus();
		});
		return dom;
	}

	destroy(dom: HTMLElement): void {
		cleanupFor.get(dom)?.();
		cleanupFor.delete(dom);
	}

	ignoreEvent(): boolean {
		return true;
	}

	get estimatedHeight(): number {
		if (this.d.place === "") return -1;
		const service = this.host.resolveService(this.d);
		if (!service.embedUrl) return -1; // link only: one text line
		return resolveSize(parseSize(this.d.sizeText), this.host.settings.mapHeight).heightPx + 30;
	}
}

export function livePreviewExtension(host: RenderHost, generation: () => number): Extension {
	const build = (state: EditorState): DecorationSet => {
		if (!state.field(editorLivePreviewField, false)) return Decoration.none;
		const doc = state.doc;
		const builder = new RangeSetBuilder<Decoration>();
		const gen = generation();
		for (const { line, directive } of directivesIn(doc)) {
			const l = doc.line(line + 1);
			const touched = state.selection.ranges.some((r) => r.from <= l.to && r.to >= l.from);
			if (touched) continue;
			builder.add(
				l.from,
				l.to,
				Decoration.replace({ widget: new MapWidget(host, directive, gen), block: true }),
			);
		}
		return builder.finish();
	};

	const needsRebuild = (tr: Transaction) =>
		tr.docChanged ||
		tr.selection !== undefined ||
		tr.effects.some((e) => e.is(refreshEffect)) ||
		tr.startState.field(editorLivePreviewField, false) !== tr.state.field(editorLivePreviewField, false);

	return StateField.define<DecorationSet>({
		create: build,
		update: (deco, tr) => (needsRebuild(tr) ? build(tr.state) : deco),
		provide: (f) => EditorView.decorations.from(f),
	});
}
