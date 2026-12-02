/**
 * Parsing of the `@<trigger> <place> | <size>` notation and the code block form.
 * Pure functions only: no Obsidian imports, so this can be unit tested.
 */

import { ServiceId } from "./services";
import { buildTriggerTable, TriggerOverrides, TriggerTarget } from "./triggers";

export interface MapDirective {
	/** Trigger as written (original case), without `@`. */
	trigger: string;
	/** Resolved service, or "auto" for `@map`. */
	service: ServiceId | "auto";
	/** Place name with `\|` unescaped and whitespace trimmed. May be empty. */
	place: string;
	/** Raw size text after the first unescaped `|`, or null when absent. */
	sizeText: string | null;
}

let table: Map<string, TriggerTarget> = buildTriggerTable({});

/** Applies the user's trigger names. Call again whenever they change. */
export function configureTriggers(overrides: TriggerOverrides): void {
	table = buildTriggerTable(overrides);
}

/**
 * Line pattern: `@` at column 0, a trigger made of letters/digits
 * (any script, so `@ЯКарты` works), then a half-width space or end of line.
 * A leading `\@` is an escape and never matches.
 */
const LINE_RE = /^@([\p{L}\p{N}_-]+)(?: (.*))?$/u;

/** Splits on the first `|` not preceded by a backslash, and unescapes `\|`. */
export function splitPlaceAndSize(rest: string): { place: string; sizeText: string | null } {
	let i = 0;
	while (i < rest.length) {
		if (rest[i] === "\\" && rest[i + 1] === "|") {
			i += 2;
			continue;
		}
		if (rest[i] === "|") {
			return {
				place: unescapePipe(rest.slice(0, i)).trim(),
				sizeText: rest.slice(i + 1).trim(),
			};
		}
		i++;
	}
	return { place: unescapePipe(rest).trim(), sizeText: null };
}

function unescapePipe(s: string): string {
	return s.replace(/\\\|/g, "|");
}

/** Resolves a trigger name (case-insensitive). */
export function resolveTrigger(name: string): ServiceId | "auto" | null {
	return table.get(name.toLowerCase()) ?? null;
}

/**
 * Parses one source line. Returns null if the line is not a map directive.
 * The line must start at column 0 (no indentation, not inside a list item).
 * A line that starts with a complete in-sentence command, even with spaces
 * before the bracket (`@map (Kyoto Station) …`), is not a map line.
 */
export function parseLine(line: string): MapDirective | null {
	const text = line.replace(/\r$/, "");
	const m = LINE_RE.exec(text);
	if (!m) return null;
	const service = resolveTrigger(m[1]);
	if (!service) return null;
	if (/^\s*[(（]/u.test(m[2] ?? "") && findInline(text).some((d) => d.start === 0)) return null;
	const { place, sizeText } = splitPlaceAndSize(m[2] ?? "");
	return { trigger: m[1], service, place, sizeText };
}

/**
 * Parses the body of a ```map code block: line 1 is the place name,
 * line 2 (optional) is the size. A `|` on line 1 is also accepted.
 */
export function parseCodeBlock(trigger: string, source: string): MapDirective | null {
	const service = resolveTrigger(trigger);
	if (!service) return null;
	const lines = source.split(/\r?\n/);
	const first = splitPlaceAndSize(lines[0] ?? "");
	const second = (lines[1] ?? "").trim();
	return {
		trigger,
		service,
		place: first.place,
		sizeText: first.sizeText ?? (second === "" ? null : second),
	};
}

export interface LocatedDirective {
	/** 0-based line index */
	line: number;
	directive: MapDirective;
}

function count(haystack: string, needle: string): number {
	return haystack.split(needle).length - 1;
}

/**
 * How each line of a document may be used:
 * - "skip": not rendered as text (front matter, fenced code, `$$` math,
 *   `%%` comments) — no commands at all
 * - "inline": text, but not a top-level paragraph line (headings, list
 *   items, quotes and their lazy continuation lines) — only `@cmd(place)`
 * - "line": top-level paragraph text — line-start `@cmd place` too
 */
export type LineContext = "skip" | "inline" | "line";

export function lineContexts(lines: readonly string[]): LineContext[] {
	const out: LineContext[] = new Array<LineContext>(lines.length).fill("skip");
	let i = 0;
	if (lines[0]?.trimEnd() === "---") {
		for (i = 1; i < lines.length; i++) {
			if (/^(---|\.\.\.)\s*$/.test(lines[i])) {
				i++;
				break;
			}
		}
		if (i >= lines.length) return out; // nothing after (or unterminated) front matter
	}
	let fence: { ch: string; len: number } | null = null;
	let inMath = false;
	let inComment = false;
	let container = false;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
		if (fence) {
			if (f && f[1][0] === fence.ch && f[1].length >= fence.len && line.trim() === f[1]) fence = null;
			continue;
		}
		if (inMath) {
			if (line.includes("$$")) inMath = false;
			continue;
		}
		if (inComment) {
			if (count(line, "%%") % 2 === 1) inComment = false;
			continue;
		}
		if (f) {
			fence = { ch: f[1][0], len: f[1].length };
			container = false;
			continue;
		}
		if (line.trim() === "") {
			container = false;
			out[i] = "line";
			continue;
		}
		const trimmed = line.trimStart();
		if (trimmed.startsWith("$$") && !trimmed.slice(2).includes("$$")) {
			inMath = true;
			continue;
		}
		if (count(line, "%%") % 2 === 1) {
			inComment = true;
			continue;
		}
		if (/^#{1,6}(\s|$)/.test(line)) {
			container = false;
			out[i] = "inline";
			continue;
		}
		if (/^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)|^ {0,3}>/.test(line)) {
			container = true;
			out[i] = "inline";
			continue;
		}
		out[i] = container ? "inline" : "line";
	}
	return out;
}

/**
 * Finds line-start directives in a whole document. Used by Live Preview,
 * where the parse tree may be incomplete for off-screen text. Only
 * top-level paragraph lines count, so that it agrees with reading mode.
 */
export function findDirectives(lines: readonly string[], contexts = lineContexts(lines)): LocatedDirective[] {
	const out: LocatedDirective[] = [];
	lines.forEach((line, i) => {
		if (contexts[i] !== "line") return;
		const d = parseLine(line);
		if (d) out.push({ line: i, directive: d });
	});
	return out;
}

// ---------------------------------------------------------------------------
// In-sentence commands: `@gmap(Shibuya Station)` / `@map（渋谷駅）` /
// `@map (Kyoto Station)` (spaces before the bracket are allowed)

export interface InlineDirective {
	/** Offset of `@` (or of the escaping `\`) in the scanned text */
	start: number;
	/** Offset just past the closing bracket */
	end: number;
	trigger: string;
	service: ServiceId | "auto";
	place: string;
	/** Written as `\@cmd(...)`: must be left as text */
	escaped: boolean;
}

/** Half-width spaces, tabs and full-width spaces (U+3000) may come between the trigger and the bracket. */
const INLINE_RE = /@([\p{L}\p{N}_-]+)[ \t\u3000]*([(（])/gu;
const CLOSE: Record<string, string> = { "(": ")", "（": "）" };
/**
 * Characters that may not come right before `@`: they mean the `@` is part
 * of an e-mail address, URL, handle or word (me@map(…), example.com/@gmap(…)).
 * Letters of scripts written without spaces (日本語, 中文) are allowed.
 */
const BLOCKED_BEFORE = /[A-Za-z0-9_@./:+\-%=~&#]/;
const MAX_PLACE = 200;

/**
 * Finds `@cmd(place)` in one piece of text (no line breaks inside a match).
 * Brackets must be the same kind; nested pairs of that kind are allowed:
 * `@gmap(Tokyo Station (Marunouchi))`.
 */
export function findInline(text: string): InlineDirective[] {
	const out: InlineDirective[] = [];
	INLINE_RE.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = INLINE_RE.exec(text))) {
		const at = m.index;
		const prev = at > 0 ? text[at - 1] : "";
		const escaped = prev === "\\";
		if (!escaped && prev && BLOCKED_BEFORE.test(prev)) continue;
		const service = resolveTrigger(m[1]);
		if (!service) continue;

		const open = m[2];
		const close = CLOSE[open];
		const bodyStart = at + m[0].length;
		let depth = 1;
		let j = bodyStart;
		for (; j < text.length && j - bodyStart <= MAX_PLACE; j++) {
			const ch = text[j];
			if (ch === "\n") break;
			if (ch === open) depth++;
			else if (ch === close && --depth === 0) break;
		}
		if (depth !== 0 || text[j] !== close) continue;
		const place = text.slice(bodyStart, j).trim();
		if (place === "") continue;

		out.push({
			start: escaped ? at - 1 : at,
			end: j + 1,
			trigger: m[1],
			service,
			place,
			escaped,
		});
		INLINE_RE.lastIndex = j + 1;
	}
	return out;
}

/**
 * Replaces Markdown that is not plain text (inline code, inline math,
 * links, bare URLs, comments) with spaces, keeping every offset, so that
 * commands inside them are not found.
 */
export function maskNonText(text: string): string {
	const blank = (s: string) => s.replace(/[^\n]/g, " ");
	return text
		.replace(/(`+)[^`\n][\s\S]*?\1/g, blank)
		.replace(/<!--[\s\S]*?-->/g, blank)
		.replace(/%%[\s\S]*?%%/g, blank)
		.replace(/\$(?=\S)[^$\n]*\S\$/g, blank)
		.replace(/!?\[\[[^\]\n]*\]\]/g, blank)
		.replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, blank)
		.replace(/<https?:\/\/[^>\s]*>|https?:\/\/[^\s)）]+/g, blank);
}

export interface LocatedInline extends InlineDirective {
	/** 0-based line index; start/end are offsets within that line */
	line: number;
}

/** In-sentence commands in a whole document (Live Preview). Escaped ones are left out. */
export function findInlineInDocument(lines: readonly string[], contexts = lineContexts(lines)): LocatedInline[] {
	const out: LocatedInline[] = [];
	lines.forEach((line, i) => {
		if (contexts[i] === "skip" || !line.includes("@")) return;
		if (contexts[i] === "line" && parseLine(line)) return; // the whole line is a map
		for (const d of findInline(maskNonText(line))) {
			if (!d.escaped) out.push({ ...d, line: i });
		}
	});
	return out;
}
