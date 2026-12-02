import type { Lang } from "./i18n";
import type { TriggerOverrides } from "./triggers";

export type DefaultService = "auto" | "google" | "baidu";
export const DEFAULT_SERVICES: readonly DefaultService[] = ["auto", "google", "baidu"];
export type Geocoder = "nominatim" | "photon";

export interface TextToMapSettings {
	mapHeight: number;
	showLink: boolean;
	linkLang: "auto" | Lang;
	defaultService: DefaultService;
	baiduSrc: string;
	/** `@cmd(place)` inside sentences (link only). */
	inlineEnabled: boolean;
	/** Trigger names the user changed, per service. Others use the built-in names. */
	triggers: TriggerOverrides;
	// --- optional coordinate route ---
	coordsEnabled: boolean;
	geocoder: Geocoder;
	/** Empty = public server for the selected geocoder. */
	geocoderUrl: string;
	contactEmail: string;
	tileUrl: string;
	tileAttribution: string;
}

export const PUBLIC_GEOCODER_URL: Record<Geocoder, string> = {
	nominatim: "https://nominatim.openstreetmap.org/search",
	photon: "https://photon.komoot.io/api/",
};

export const TILE_PRESETS = {
	osm: {
		url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
		attribution:
			'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
	},
	gsi: {
		url: "https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png",
		attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>',
	},
} as const;

export const DEFAULT_SETTINGS: TextToMapSettings = {
	mapHeight: 300,
	showLink: true,
	linkLang: "auto",
	defaultService: "auto",
	baiduSrc: "text-to-map",
	inlineEnabled: true,
	triggers: {},
	coordsEnabled: false,
	geocoder: "nominatim",
	geocoderUrl: "",
	contactEmail: "",
	tileUrl: TILE_PRESETS.osm.url,
	tileAttribution: TILE_PRESETS.osm.attribution,
};

export interface Coord {
	lat: number;
	lon: number;
}

/** Shape of data.json */
export interface PluginData {
	settings: TextToMapSettings;
	/** key: `${geocoder}\u0000${place}`; null = looked up, nothing found */
	geocodeCache: Record<string, Coord | null>;
}
