/**
 * Optional coordinate route: geocode the place name and draw it with Leaflet.
 * Uses a circle marker so no marker image assets are needed.
 */

import * as L from "leaflet";
import { t } from "./i18n";
import type { RenderHost } from "./render";

export function renderLeaflet(box: HTMLElement, place: string, host: RenderHost): () => void {
	let map: L.Map | null = null;
	let ro: ResizeObserver | null = null;
	let cancelled = false;
	const lang = host.uiLang();
	const s = host.settings;

	box.addClass("ttm-leaflet");

	host.geocoder
		.lookup(place)
		.then((coord) => {
			if (cancelled) return;
			if (!coord) {
				box.addClass("ttm-leaflet-message");
				box.setText(t(lang, "error.geocodeNotFound", { place }));
				return;
			}
			map = L.map(box, { scrollWheelZoom: false, attributionControl: true }).setView(
				[coord.lat, coord.lon],
				15,
			);
			map.attributionControl.setPrefix(
				s.geocoder === "nominatim"
					? 'Geocoding: <a href="https://nominatim.org/">Nominatim</a> / OSM (ODbL)'
					: 'Geocoding: <a href="https://photon.komoot.io/">Photon</a> / OSM (ODbL)',
			);
			L.tileLayer(s.tileUrl, { attribution: s.tileAttribution, maxZoom: 18 }).addTo(map);
			// Leaflet treats string content as HTML. The place name comes from the
			// note, so pass it as a text-only element to rule out script injection.
			const label = box.ownerDocument.createElement("span");
			label.textContent = place;
			L.circleMarker([coord.lat, coord.lon], { radius: 8, weight: 2 })
				.bindTooltip(label)
				.addTo(map);
			// Attribution links must open in the browser, not inside Obsidian's window.
			box.querySelectorAll<HTMLAnchorElement>(".leaflet-control-attribution a").forEach((a) => {
				a.target = "_blank";
				a.rel = "noopener noreferrer";
			});
			// Live Preview widgets may be attached before they have a size.
			const win = (box.ownerDocument.defaultView ?? window) as Window & typeof globalThis;
			ro = new win.ResizeObserver(() => map?.invalidateSize());
			ro.observe(box);
		})
		.catch((e: unknown) => {
			if (cancelled) return;
			box.addClass("ttm-leaflet-message");
			box.setText(t(lang, "error.geocodeFailed", { error: e instanceof Error ? e.message : String(e) }));
		});

	return () => {
		cancelled = true;
		ro?.disconnect();
		map?.remove();
		map = null;
	};
}
