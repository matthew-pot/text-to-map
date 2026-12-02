/**
 * Builds the DOM for one map directive: map (iframe or Leaflet) + link.
 * Shared by reading mode, Live Preview and code blocks.
 */

import { t, Lang } from "./i18n";
import { renderLeaflet } from "./leafletMap";
import type { MapDirective } from "./parser";
import { buildEmbedUrl, buildLinkUrl, MapService } from "./services";
import { MIN_PX, parseSize, resolveSize } from "./size";
import type { GeocodeService } from "./geocode";
import type { TextToMapSettings } from "./settings";

export interface RenderHost {
	settings: TextToMapSettings;
	geocoder: GeocodeService;
	uiLang(): Lang;
	linkLang(): Lang;
	resolveService(d: MapDirective): MapService;
}

/** Calls `onVisible` once when the element scrolls into view (lazy loading). */
function whenVisible(el: HTMLElement, onVisible: () => void): () => void {
	// Use the element's own window so this also works in pop-out windows.
	const win = (el.ownerDocument.defaultView ?? window) as Window & typeof globalThis;
	if (typeof win.IntersectionObserver === "undefined") {
		onVisible();
		return () => {};
	}
	const io = new win.IntersectionObserver(
		(entries) => {
			if (entries.some((e) => e.isIntersecting)) {
				io.disconnect();
				onVisible();
			}
		},
		{ rootMargin: "200px" },
	);
	io.observe(el);
	return () => io.disconnect();
}

/**
 * Renders into `parent`. Returns a cleanup function that must be called
 * when the element is discarded (tears down Leaflet / observers).
 */
export function renderMap(parent: HTMLElement, d: MapDirective, host: RenderHost): () => void {
	const s = host.settings;
	const uiLang = host.uiLang();
	const root = parent.createDiv({ cls: "ttm-container" });

	if (d.place === "") {
		root.createDiv({ cls: "ttm-error", text: t(uiLang, "error.noPlace") });
		return () => {};
	}

	const service = host.resolveService(d);
	const size = resolveSize(parseSize(d.sizeText), s.mapHeight);
	const embedUrl = buildEmbedUrl(service, d.place, s.baiduSrc);
	const cleanups: Array<() => void> = [];

	if (embedUrl) {
		const box = root.createDiv({ cls: "ttm-map" });
		box.style.height = `${size.heightPx}px`;
		box.style.width = size.width;
		box.style.minWidth = `${MIN_PX}px`;

		if (s.coordsEnabled) {
			let teardown: (() => void) | null = null;
			cleanups.push(whenVisible(box, () => (teardown = renderLeaflet(box, d.place, host))));
			cleanups.push(() => teardown?.());
		} else {
			const iframe = box.createEl("iframe", {
				cls: "ttm-iframe",
				attr: {
					src: embedUrl,
					loading: "lazy",
					allowfullscreen: "true",
					// No allow-top-navigation: an embedded page must never be able to
					// navigate the Obsidian window itself (frame-busting scripts).
					sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms",
					title: t(host.linkLang(), "link.text", { place: d.place }),
				},
			});
			iframe.style.height = "100%";
			iframe.style.width = "100%";
		}
	}

	if (!embedUrl || s.showLink) {
		const linkLang = host.linkLang();
		const text = t(linkLang, "link.withService", {
			text: t(linkLang, "link.text", { place: d.place }),
			service: t(linkLang, `service.${service.id}`),
		});
		const p = root.createDiv({ cls: "ttm-link-row" });
		p.createEl("a", {
			cls: "external-link ttm-link",
			text,
			href: buildLinkUrl(service, d.place, s.baiduSrc),
			attr: { target: "_blank", rel: "noopener noreferrer" },
		});
	}

	if (size.unrecognized && embedUrl) {
		root.createDiv({ cls: "ttm-note", text: t(uiLang, "error.sizeUnreadable") });
	}

	return () => cleanups.forEach((f) => f());
}
