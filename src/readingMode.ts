/**
 * Reading mode: replaces paragraphs that contain `@trigger …` lines.
 *
 * The source text (via getSectionInfo) is used rather than the rendered text,
 * because rendering already removes the escapes `\@` and `\|`.
 * Non-directive lines of the same paragraph are re-rendered as Markdown.
 *
 * Where no source is available (Markdown rendered by other plugins, some
 * embeds), the rendered paragraph is split at <br> instead and the original
 * nodes are kept. In that fallback the escapes cannot be honoured.
 */

import { MarkdownPostProcessorContext, MarkdownRenderChild, MarkdownRenderer, App } from "obsidian";
import { MapDirective, parseLine } from "./parser";
import { renderMap, RenderHost } from "./render";

type Piece =
	| { kind: "text"; text: string }
	| { kind: "nodes"; nodes: Node[] }
	| { kind: "map"; directive: MapDirective };

/** Class of the wrapper around re-rendered text; the processor must not re-enter it. */
const TEXT_CLS = "ttm-text";

class MapBlockChild extends MarkdownRenderChild {
	private cleanups: Array<() => void> = [];
	private unloaded = false;

	constructor(
		containerEl: HTMLElement,
		private app: App,
		private host: RenderHost,
		private pieces: Piece[],
		private sourcePath: string,
	) {
		super(containerEl);
	}

	onload(): void {
		void this.renderPieces();
	}

	private async renderPieces(): Promise<void> {
		for (const piece of this.pieces) {
			if (this.unloaded) return;
			if (piece.kind === "map") {
				this.cleanups.push(renderMap(this.containerEl, piece.directive, this.host));
			} else if (piece.kind === "nodes") {
				const p = this.containerEl.createEl("p");
				piece.nodes.forEach((n) => p.appendChild(n));
			} else {
				const div = this.containerEl.createDiv({ cls: TEXT_CLS });
				await MarkdownRenderer.render(this.app, piece.text, div, this.sourcePath, this);
			}
		}
	}

	onunload() {
		this.unloaded = true;
		this.cleanups.forEach((f) => f());
		this.cleanups = [];
	}
}

function piecesFromSource(lines: string[]): Piece[] | null {
	const pieces: Piece[] = [];
	let buf: string[] = [];
	let found = false;
	for (const line of lines) {
		const d = parseLine(line);
		if (d) {
			found = true;
			if (buf.length) pieces.push({ kind: "text", text: buf.join("\n") });
			buf = [];
			pieces.push({ kind: "map", directive: d });
		} else {
			buf.push(line);
		}
	}
	if (buf.length) pieces.push({ kind: "text", text: buf.join("\n") });
	return found ? pieces : null;
}

/** Fallback without source: one group of nodes per rendered line (split at <br>). */
function piecesFromDom(p: HTMLElement): Piece[] | null {
	const groups: Node[][] = [[]];
	p.childNodes.forEach((n) => {
		if (n.nodeName === "BR") groups.push([]);
		else groups[groups.length - 1].push(n);
	});

	const pieces: Piece[] = [];
	let found = false;
	for (const nodes of groups) {
		const text = nodes.map((n) => n.textContent ?? "").join("").replace(/^\n/, "").trimEnd();
		const d = parseLine(text);
		if (d) {
			found = true;
			pieces.push({ kind: "map", directive: d });
			continue;
		}
		if (text.trim() === "") continue;
		const last = pieces[pieces.length - 1];
		if (last?.kind === "nodes") {
			last.nodes.push(createEl("br"), ...nodes);
		} else {
			pieces.push({ kind: "nodes", nodes: [...nodes] });
		}
	}
	return found ? pieces : null;
}

export function makeReadingModeProcessor(app: App, host: RenderHost) {
	return (el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		// Text we re-rendered ourselves: its directives are already extracted,
		// and what is left (e.g. `\@map …`) must stay text.
		if (el.closest(`.${TEXT_CLS}`)) return;

		// Not `instanceof HTMLElement`: that fails for notes in pop-out windows.
		const p = el.querySelector<HTMLElement>(":scope > p");
		if (!p || !p.textContent?.includes("@")) return;

		const info = ctx.getSectionInfo(el);
		const pieces = info
			? piecesFromSource(info.text.split("\n").slice(info.lineStart, info.lineEnd + 1))
			: piecesFromDom(p);
		if (!pieces) return;

		const container = createDiv({ cls: "ttm-block" });
		p.replaceWith(container);
		ctx.addChild(new MapBlockChild(container, app, host, pieces, ctx.sourcePath));
	};
}
