/**
 * Map service definitions.
 *
 * All per-service data lives here so that a service can be added or fixed
 * without touching rendering code. `{q}` is replaced with the URL-encoded
 * place name, `{src}` with the Baidu source identifier from the settings.
 *
 * `verified` records whether the URL format has been confirmed to work
 * (see "未検証事項と検証計画" in the spec).
 */

export type ServiceId =
	| "google"
	| "yandex"
	| "baidu"
	| "kakao"
	| "apple"
	| "naver"
	| "amap"
	| "yahoo"
	| "2gis"
	| "bing";

export interface MapService {
	id: ServiceId;
	/** Canonical trigger, written as `@<trigger>`. Matched case-insensitively. */
	trigger: string;
	/** Alternative triggers. Matched case-insensitively. */
	aliases: string[];
	/** iframe URL template. `null` means link only. */
	embedUrl: string | null;
	/** Link URL template opened in the external browser. */
	linkUrl: string;
	verified: { embed: boolean; link: boolean };
}

export const SERVICES: readonly MapService[] = [
	{
		id: "google",
		trigger: "gmap",
		aliases: [],
		embedUrl: "https://maps.google.com/maps?q={q}&output=embed",
		linkUrl: "https://www.google.com/maps/search/?api=1&query={q}",
		verified: { embed: true, link: true },
	},
	{
		id: "yandex",
		// Yandex is used only when written explicitly as @yxmap, @yamap or @ЯКарты
		// (case-insensitive). @map never resolves here.
		trigger: "yxmap",
		aliases: ["yamap", "ЯКарты"],
		embedUrl: "https://yandex.com/map-widget/v1/?mode=search&text={q}",
		linkUrl: "https://yandex.com/maps/?text={q}",
		verified: { embed: false, link: false },
	},
	{
		id: "baidu",
		trigger: "bmap",
		aliases: [],
		embedUrl: "https://api.map.baidu.com/geocoder?address={q}&output=html&src={src}",
		linkUrl: "https://api.map.baidu.com/geocoder?address={q}&output=html&src={src}",
		verified: { embed: false, link: false },
	},
	{
		id: "kakao",
		trigger: "kmap",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://map.kakao.com/link/search/{q}",
		verified: { embed: false, link: false },
	},
	{
		id: "apple",
		trigger: "applemap",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://maps.apple.com/?q={q}",
		verified: { embed: false, link: false },
	},
	{
		id: "naver",
		trigger: "nmap",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://map.naver.com/p/search/{q}",
		verified: { embed: false, link: false },
	},
	{
		id: "amap",
		trigger: "amap",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://uri.amap.com/search?keyword={q}",
		verified: { embed: false, link: false },
	},
	{
		id: "yahoo",
		trigger: "yahoomap",
		aliases: ["ymap"],
		embedUrl: null,
		linkUrl: "https://map.yahoo.co.jp/search?q={q}",
		verified: { embed: false, link: false },
	},
	{
		id: "2gis",
		trigger: "2gis",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://2gis.com/search/{q}",
		verified: { embed: false, link: false },
	},
	{
		id: "bing",
		trigger: "bingmap",
		aliases: [],
		embedUrl: null,
		linkUrl: "https://bing.com/maps/default.aspx?where1={q}",
		verified: { embed: false, link: true },
	},
];

/** The generic trigger whose service depends on settings / UI language. */
export const GENERIC_TRIGGER = "map";

export function getService(id: ServiceId): MapService {
	const s = SERVICES.find((x) => x.id === id);
	if (!s) throw new Error(`Unknown service: ${id}`);
	return s;
}

/**
 * Every trigger name (canonical + aliases + generic), lower-cased,
 * mapped to its service id, or "auto" for the generic `@map`.
 */
export function triggerTable(): Map<string, ServiceId | "auto"> {
	const table = new Map<string, ServiceId | "auto">();
	table.set(GENERIC_TRIGGER, "auto");
	for (const s of SERVICES) {
		table.set(s.trigger.toLowerCase(), s.id);
		for (const a of s.aliases) table.set(a.toLowerCase(), s.id);
	}
	return table;
}

function fill(template: string, place: string, baiduSrc: string): string {
	return template
		.replace(/\{q\}/g, encodeURIComponent(place))
		.replace(/\{src\}/g, encodeURIComponent(baiduSrc));
}

export function buildEmbedUrl(s: MapService, place: string, baiduSrc: string): string | null {
	return s.embedUrl ? fill(s.embedUrl, place, baiduSrc) : null;
}

export function buildLinkUrl(s: MapService, place: string, baiduSrc: string): string {
	return fill(s.linkUrl, place, baiduSrc);
}
