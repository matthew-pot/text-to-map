/**
 * Reading mode: replaces paragraphs that contain `@trigger …` lines, and
 * turns in-sentence `@trigger(place)` into links.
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
import { findInline, InlineDirective, MapDirective, maskNonText, parseLine } from "./parser";
import { renderInlineLink, renderMap, RenderHost } from "./render";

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
				processInline(p, null, this.host);
			} else {
				const div = this.containerEl.createDiv({ cls: TEXT_CLS });
				await MarkdownRenderer.render(this.app, piece.text, div, this.sourcePath, this);
				processInline(div, piece.text, this.host);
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

/** Elements whose text is never scanned for in-sentence commands. */
const INLINE_SKIP =
	"code, pre, a, .math, mjx-container, .internal-embed, .markdown-embed, .frontmatter, .metadata-container, .ttm-block";

function isSkipped(node: Node, root: HTMLElement): boolean {
	for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
		if (el.matches(INLINE_SKIP)) return true;
	}
	return false;
}

/**
 * Replaces `@trigger(place)` in the text nodes under `root` with links.
 *
 * `source` is the Markdown that produced `root`, when known. Rendering
 * removes the backslash of `\@gmap(…)`, so the commands found in the
 * rendered text are matched in order against those in the source to tell
 * which ones were escaped.
 */
export function processInline(root: HTMLElement, source: string | null, host: RenderHost): void {
	if (!host.settings.inlineEnabled || !root.textContent?.includes("@")) return;

	const inSource = source ? findInline(maskNonText(source)) : [];
	let next = 0;
	const escapedInSource = (d: InlineDirective): boolean => {
		for (let k = next; k < inSource.length; k++) {
			if (inSource[k].trigger === d.trigger && inSource[k].place === d.place) {
				next = k + 1;
				return inSource[k].escaped;
			}
		}
		return false;
	};

	const texts: Text[] = [];
	const walker = root.doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		if ((n as Text).data.includes("@") && !isSkipped(n, root)) texts.push(n as Text);
	}

	for (const node of texts) {
		const found = findInline(node.data);
		// Decide escapes in document order, then replace from the end so offsets stay valid.
		const keep = found.map((d) => d.escaped || escapedInSource(d));
		for (let k = found.length - 1; k >= 0; k--) {
			if (keep[k]) continue;
			const d = found[k];
			node.splitText(d.end);
			const middle = node.splitText(d.start);
			middle.replaceWith(renderInlineLink(d, host));
		}
	}
}

export function makeReadingModeProcessor(app: App, host: RenderHost) {
	return (el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		// Text we re-rendered ourselves: MapBlockChild handles it, and what is
		// left of its line-start commands (e.g. `\@map …`) must stay text.
		if (el.closest(`.${TEXT_CLS}`)) return;
		if (!el.textContent?.includes("@")) return;

		const info = ctx.getSectionInfo(el);
		const source = info ? info.text.split("\n").slice(info.lineStart, info.lineEnd + 1) : null;

		// Line-start commands: `@gmap Shibuya Station` (top-level paragraphs only).
		// Not `instanceof HTMLElement`: that fails for notes in pop-out windows.
		const p = el.querySelector<HTMLElement>(":scope > p");
		const pieces = p ? (source ? piecesFromSource(source) : piecesFromDom(p)) : null;
		if (p && pieces) {
			const container = createDiv({ cls: "ttm-block" });
			p.replaceWith(container);
			ctx.addChild(new MapBlockChild(container, app, host, pieces, ctx.sourcePath));
		}

		// In-sentence commands everywhere else in this section (lists, headings, quotes, tables…).
		processInline(el, source ? source.join("\n") : null, host);
	};
}
