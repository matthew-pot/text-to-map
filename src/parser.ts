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
 */
export function parseLine(line: string): MapDirective | null {
	const m = LINE_RE.exec(line.replace(/\r$/, ""));
	if (!m) return null;
	const service = resolveTrigger(m[1]);
	if (!service) return null;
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
 * Finds directive lines in a whole document. Used by Live Preview, where the
 * parse tree may be incomplete for off-screen text.
 *
 * Skips everything that reading mode does not render as a top-level paragraph,
 * so that both modes agree:
 * - YAML front matter
 * - fenced code blocks (``` / ~~~)
 * - `$$` math blocks and `%%` comment blocks
 * - lazy continuation lines of a list item or block quote
 *   (a column-0 line directly after `- item` / `> quote` belongs to that item)
 */
export function findDirectives(lines: readonly string[]): LocatedDirective[] {
	const out: LocatedDirective[] = [];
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
			continue;
		}
		if (/^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)|^ {0,3}>/.test(line)) {
			container = true;
			continue;
		}
		if (container) continue;
		const d = parseLine(line);
		if (d) out.push({ line: i, directive: d });
	}
	return out;
}
