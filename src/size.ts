/**
 * Interprets the size text after `|`. Pure functions, unit tested.
 */

import { SIZE_VOCAB, SizeVocab } from "./sizeVocab";

export type SizePreset = "small" | "medium" | "large" | "xlarge";

export const PRESET_HEIGHT: Record<SizePreset, number> = {
	small: 200,
	medium: 300,
	large: 500,
	xlarge: 800,
};

/** Minimum for both height and width (Google Embed API support floor). */
export const MIN_PX = 200;

export interface SizeSpec {
	preset: SizePreset | null;
	heightPx: number | null;
	width: { value: number; unit: "px" | "%" } | null;
	/** True if some part of the text could not be interpreted. */
	unrecognized: boolean;
}

export interface ResolvedSize {
	heightPx: number;
	/** CSS width value, e.g. "100%" or "600px". */
	width: string;
	unrecognized: boolean;
}

export function normalize(s: string): string {
	return s.normalize("NFKC").trim().toLowerCase();
}

function escapeRe(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collect(key: keyof SizeVocab): string[] {
	const words = new Set<string>();
	for (const v of Object.values(SIZE_VOCAB)) for (const w of v[key]) words.add(normalize(w));
	// longest first so that 特大 wins over 大, "extra large" over "large"
	return [...words].sort((a, b) => b.length - a.length);
}

function alt(words: string[]): string {
	return words.map(escapeRe).join("|");
}

/** Latin-only words need word boundaries ("xl" must not match inside "xlarge"). */
function bounded(words: string[]): string {
	return words
		.map((w) => (/^[a-z0-9 -]+$/.test(w) ? `(?<![a-z])${escapeRe(w)}(?![a-z])` : escapeRe(w)))
		.join("|");
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;

export function parseSize(text: string | null): SizeSpec {
	const spec: SizeSpec = { preset: null, heightPx: null, width: null, unrecognized: false };
	if (text === null) return spec;

	let s = normalize(text).replace(/に$/, "");
	if (s === "") return spec;

	const H = alt(collect("height"));
	const W = alt(collect("width"));
	const HALF = alt(collect("half"));

	const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
		s = s.replace(re, (...args) => {
			fn(args as unknown as RegExpExecArray);
			return " ";
		});
	};

	// 幅半分 / 半分の幅 / half width / width half
	take(new RegExp(`(?:${W})[\\s-]*(?:${HALF})|(?:${HALF})[\\s-]*(?:の\\s*)?(?:${W})`, "g"), () => {
		spec.width = { value: 50, unit: "%" };
	});

	// 高さ400 / height: 400px / 高度500
	take(new RegExp(`(?:${H})\\s*[:=]?\\s*${NUM}\\s*(px|%)?`, "g"), (m) => {
		if (m[2] === "%") spec.unrecognized = true; // height in % is not supported
		else spec.heightPx = parseFloat(m[1]);
	});

	// 幅60% / width 600px (no unit = %)
	take(new RegExp(`(?:${W})\\s*[:=]?\\s*${NUM}\\s*(px|%)?`, "g"), (m) => {
		spec.width = { value: parseFloat(m[1]), unit: m[2] === "px" ? "px" : "%" };
	});

	// bare 400px / 400 => height
	take(new RegExp(`${NUM}\\s*(px)?`, "g"), (m) => {
		spec.heightPx = parseFloat(m[1]);
	});

	const presets: SizePreset[] = ["xlarge", "large", "medium", "small"];
	const presetWords: [string, SizePreset][] = [];
	for (const p of presets) for (const w of collect(p)) presetWords.push([w, p]);
	presetWords.sort((a, b) => b[0].length - a[0].length);
	for (const [w, p] of presetWords) {
		take(new RegExp(bounded([w]), "g"), () => {
			spec.preset = p;
		});
	}

	// Anything left besides spaces / separators could not be read.
	if (s.replace(/[\s,、，;；・]+/g, "") !== "") spec.unrecognized = true;
	return spec;
}

export function resolveSize(spec: SizeSpec, defaultHeightPx: number): ResolvedSize {
	// 「中（既定）」: an explicit "medium" means the configured default height.
	const presetHeight =
		spec.preset && spec.preset !== "medium" ? PRESET_HEIGHT[spec.preset] : defaultHeightPx;
	let height = spec.heightPx ?? presetHeight;
	height = Math.max(MIN_PX, Math.round(height));

	let width = "100%";
	if (spec.width) {
		if (spec.width.unit === "px") {
			width = `${Math.max(MIN_PX, Math.round(spec.width.value))}px`;
		} else {
			width = `${Math.min(100, Math.max(1, spec.width.value))}%`;
		}
	}
	return { heightPx: height, width, unrecognized: spec.unrecognized };
}
