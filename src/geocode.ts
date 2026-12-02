/**
 * Geocoding for the optional coordinate route.
 *
 * Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 * - at most 1 request per second   → global queue, 1100 ms between requests
 * - identifying User-Agent         → sent below (plus `email` param if set)
 * - cache results                  → every result, including "not found", is persisted
 * - no autocomplete                → lookups happen only when a map is rendered
 * - switchable endpoint            → `geocoderUrl` setting
 */

import { requestUrl } from "obsidian";
import { Coord, Geocoder, PUBLIC_GEOCODER_URL, TextToMapSettings } from "./settings";

const MIN_INTERVAL_MS = 1100;

export class GeocodeService {
	private queue: Promise<unknown> = Promise.resolve();
	private lastRequest = 0;
	private inflight = new Map<string, Promise<Coord | null>>();

	constructor(
		private getSettings: () => TextToMapSettings,
		private cache: Record<string, Coord | null>,
		private persist: () => Promise<void>,
		private version: string,
	) {}

	static key(geocoder: Geocoder, place: string): string {
		return `${geocoder}\u0000${place}`;
	}

	cacheSize(): number {
		return Object.keys(this.cache).length;
	}

	async clearCache(): Promise<number> {
		const n = this.cacheSize();
		for (const k of Object.keys(this.cache)) delete this.cache[k];
		await this.persist();
		return n;
	}

	/** Resolves a place name; returns null when nothing was found. Throws on network errors. */
	lookup(place: string): Promise<Coord | null> {
		const s = this.getSettings();
		const key = GeocodeService.key(s.geocoder, place);
		if (key in this.cache) return Promise.resolve(this.cache[key]);
		const pending = this.inflight.get(key);
		if (pending) return pending;

		const p = this.enqueue(() => this.fetch(s, place))
			.then(async (coord) => {
				this.cache[key] = coord;
				await this.persist();
				return coord;
			})
			.finally(() => this.inflight.delete(key));
		this.inflight.set(key, p);
		return p;
	}

	private enqueue<T>(job: () => Promise<T>): Promise<T> {
		const run = async () => {
			const wait = this.lastRequest + MIN_INTERVAL_MS - Date.now();
			if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
			this.lastRequest = Date.now();
			return job();
		};
		const result = this.queue.then(run, run);
		this.queue = result.catch(() => undefined);
		return result;
	}

	private userAgent(s: TextToMapSettings): string {
		const contact = s.contactEmail.trim();
		return `ObsidianTextToMap/${this.version}${contact ? ` (${contact})` : ""}`;
	}

	private async fetch(s: TextToMapSettings, place: string): Promise<Coord | null> {
		const base = s.geocoderUrl.trim() || PUBLIC_GEOCODER_URL[s.geocoder];
		const url = new URL(base);
		if (s.geocoder === "nominatim") {
			url.searchParams.set("q", place);
			url.searchParams.set("format", "jsonv2");
			url.searchParams.set("limit", "1");
			if (s.contactEmail.trim()) url.searchParams.set("email", s.contactEmail.trim());
		} else {
			url.searchParams.set("q", place);
			url.searchParams.set("limit", "1");
		}

		const res = await requestUrl({
			url: url.toString(),
			headers: { "User-Agent": this.userAgent(s), Accept: "application/json" },
		});

		if (s.geocoder === "nominatim") {
			const arr = res.json as Array<{ lat: string; lon: string }>;
			if (!Array.isArray(arr) || arr.length === 0) return null;
			return validCoord(parseFloat(arr[0].lat), parseFloat(arr[0].lon));
		}
		const fc = res.json as { features?: Array<{ geometry?: { coordinates?: [number, number] } }> };
		const f = fc.features?.[0];
		if (!f) return null;
		const [lon, lat] = f.geometry?.coordinates ?? [];
		return validCoord(lat, lon);
	}
}

/** Rejects malformed responses so that garbage is never cached or drawn. */
function validCoord(lat: unknown, lon: unknown): Coord {
	if (
		typeof lat !== "number" || typeof lon !== "number" ||
		!Number.isFinite(lat) || !Number.isFinite(lon) ||
		Math.abs(lat) > 90 || Math.abs(lon) > 180
	) {
		throw new Error("Unexpected geocoder response");
	}
	return { lat, lon };
}
