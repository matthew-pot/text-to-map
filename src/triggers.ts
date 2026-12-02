/**
 * User-editable trigger names (the `kmap` in `@kmap 서울역`).
 * Pure functions only, unit tested.
 *
 * Settings store only the services the user changed; every other service
 * keeps its built-in names, so future default changes still reach them.
 */

import { GENERIC_TRIGGER, SERVICES, ServiceId } from "./services";

/** A service, or "auto" for the generic `@map` (follows *Default service*). */
export type TriggerTarget = ServiceId | "auto";

export type TriggerOverrides = Partial<Record<TriggerTarget, string[]>>;

/** Display order in the settings: @map first, then the services. */
export const TRIGGER_TARGETS: readonly TriggerTarget[] = ["auto", ...SERVICES.map((s) => s.id)];

/** Same character set as the line pattern in parser.ts. */
const NAME_RE = /^[\p{L}\p{N}_-]+$/u;

export function defaultTriggers(target: TriggerTarget): string[] {
	if (target === "auto") return [GENERIC_TRIGGER];
	const s = SERVICES.find((x) => x.id === target);
	return s ? [s.trigger, ...s.aliases] : [];
}

export function effectiveTriggers(target: TriggerTarget, overrides: TriggerOverrides): string[] {
	const custom = overrides[target];
	return custom && custom.length > 0 ? custom : defaultTriggers(target);
}

/** Lower-cased name → target, for every target. Used by the parser. */
export function buildTriggerTable(overrides: TriggerOverrides): Map<string, TriggerTarget> {
	const table = new Map<string, TriggerTarget>();
	for (const target of TRIGGER_TARGETS) {
		for (const name of effectiveTriggers(target, overrides)) {
			const key = name.toLowerCase();
			if (!table.has(key)) table.set(key, target);
		}
	}
	return table;
}

export function formatTriggerList(names: readonly string[]): string {
	return names.join(", ");
}

export type TriggerListError =
	| { kind: "empty" }
	| { kind: "invalid"; name: string }
	| { kind: "duplicate"; name: string; other: TriggerTarget };

/**
 * Syntax only: splits on commas (full-width too), trims spaces and a leading
 * `@`, and drops repeats within the list.
 */
export function parseNames(text: string): { names: string[] } | { error: TriggerListError } {
	const names: string[] = [];
	const seen = new Set<string>();
	for (const raw of text.normalize("NFKC").split(",")) {
		const name = raw.trim().replace(/^@/, "");
		if (name === "") continue;
		if (!NAME_RE.test(name)) return { error: { kind: "invalid", name } };
		const key = name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		names.push(name);
	}
	return names.length === 0 ? { error: { kind: "empty" } } : { names };
}

/** First name in `names` that another target already uses, if any. */
export function findConflict(
	names: readonly string[],
	target: TriggerTarget,
	overrides: TriggerOverrides,
): TriggerListError | null {
	for (const other of TRIGGER_TARGETS) {
		if (other === target) continue;
		const taken = new Set(effectiveTriggers(other, overrides).map((n) => n.toLowerCase()));
		const clash = names.find((n) => taken.has(n.toLowerCase()));
		if (clash) return { kind: "duplicate", name: clash, other };
	}
	return null;
}

/** Parses the text typed in the settings for one target and checks it against the others. */
export function parseTriggerList(
	text: string,
	target: TriggerTarget,
	overrides: TriggerOverrides,
): { names: string[] } | { error: TriggerListError } {
	const parsed = parseNames(text);
	if ("error" in parsed) return parsed;
	const conflict = findConflict(parsed.names, target, overrides);
	return conflict ? { error: conflict } : parsed;
}

/** Returns new overrides with `target` set; the entry is removed when it equals the defaults. */
export function withTriggers(overrides: TriggerOverrides, target: TriggerTarget, names: string[]): TriggerOverrides {
	const next: TriggerOverrides = { ...overrides };
	const defaults = defaultTriggers(target);
	const same =
		names.length === defaults.length && names.every((n, i) => n.toLowerCase() === defaults[i].toLowerCase());
	if (same) delete next[target];
	else next[target] = names;
	return next;
}

/** Drops invalid or conflicting entries, e.g. from a hand-edited data.json. */
export function sanitizeOverrides(raw: unknown): TriggerOverrides {
	if (typeof raw !== "object" || raw === null) return {};

	// Pass 1: keep syntactically valid lists, ignoring conflicts for now, so
	// that a saved swap (A↔B) is judged against the whole saved set.
	let candidate: TriggerOverrides = {};
	for (const target of TRIGGER_TARGETS) {
		const list = (raw as Record<string, unknown>)[target];
		if (!Array.isArray(list)) continue;
		const parsed = parseNames(list.filter((x): x is string => typeof x === "string").join(","));
		if ("names" in parsed) candidate = withTriggers(candidate, target, parsed.names);
	}

	// Pass 2: drop any entry that still clashes with another target.
	for (const target of TRIGGER_TARGETS) {
		const names = candidate[target];
		if (!names) continue;
		if (findConflict(names, target, candidate)) delete candidate[target];
	}
	return candidate;
}
