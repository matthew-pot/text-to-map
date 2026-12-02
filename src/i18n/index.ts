/**
 * UI translations. One file per language; a missing key falls back to English.
 *
 * The spec lists 15 languages. v0.1 ships en and ja; the others are declared
 * in SUPPORTED_LANGS (so the settings dropdown and language detection already
 * know about them) and currently render in English until a translation file
 * is added to LOCALES. Translations should be checked by native speakers.
 */

import en, { I18nKey, Strings } from "./en";
import ja from "./ja";

export type { I18nKey };

/** Language codes as used by Obsidian (to be confirmed — spec 未検証). */
export const SUPPORTED_LANGS = [
	"en", "de", "es", "fr", "id", "it", "ja", "ko",
	"pt-BR", "ru", "tr", "uk", "vi", "zh", "zh-TW",
] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

/** Native names for the language dropdown. */
export const LANG_NAMES: Record<Lang, string> = {
	en: "English",
	de: "Deutsch",
	es: "Español",
	fr: "Français",
	id: "Bahasa Indonesia",
	it: "Italiano",
	ja: "日本語",
	ko: "한국어",
	"pt-BR": "Português (Brasil)",
	ru: "Русский",
	tr: "Türkçe",
	uk: "Українська",
	vi: "Tiếng Việt",
	zh: "简体中文",
	"zh-TW": "繁體中文",
};

const LOCALES: Partial<Record<Lang, Strings>> = { en, ja };

/** Maps an Obsidian language code to a supported one, or "en". */
export function normalizeLang(code: string | null | undefined): Lang {
	if (!code) return "en";
	if (code === "pt") return "pt-BR";
	if ((SUPPORTED_LANGS as readonly string[]).includes(code)) return code as Lang;
	const lower = code.toLowerCase();
	if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-hant") return "zh-TW";
	if (lower.startsWith("zh")) return "zh";
	const base = lower.split(/[-_]/)[0];
	if (base === "pt") return "pt-BR";
	if ((SUPPORTED_LANGS as readonly string[]).includes(base)) return base as Lang;
	return "en";
}

export function t(lang: Lang, key: I18nKey, vars?: Record<string, string | number>): string {
	let s = LOCALES[lang]?.[key] ?? en[key];
	if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
	return s;
}
