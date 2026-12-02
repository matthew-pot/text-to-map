import * as obsidian from "obsidian";
import { debounce, Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { GeocodeService } from "./geocode";
import { Lang, normalizeLang, t } from "./i18n";
import { livePreviewExtension, refreshEffect } from "./livePreview";
import { MapDirective, parseCodeBlock } from "./parser";
import { makeReadingModeProcessor } from "./readingMode";
import { renderMap, RenderHost } from "./render";
import { GENERIC_TRIGGER, getService, MapService, SERVICES, ServiceId } from "./services";
import { DEFAULT_SERVICES, DEFAULT_SETTINGS, PluginData, TextToMapSettings } from "./settings";
import { TextToMapSettingTab } from "./settingsTab";

export default class TextToMapPlugin extends Plugin implements RenderHost {
	settings: TextToMapSettings = { ...DEFAULT_SETTINGS };
	geocoder!: GeocodeService;
	private data: PluginData = { settings: this.settings, geocodeCache: {} };
	/** Bumped on settings change so Live Preview widgets re-render. */
	private generation = 0;

	async onload() {
		await this.loadPluginData();
		this.geocoder = new GeocodeService(
			() => this.settings,
			this.data.geocodeCache,
			() => this.persist(),
			this.manifest.version,
		);

		this.addSettingTab(new TextToMapSettingTab(this.app, this));

		// Reading mode: `@trigger place` at line start
		this.registerMarkdownPostProcessor(makeReadingModeProcessor(this.app, this));

		// Live Preview
		this.registerEditorExtension(livePreviewExtension(this, () => this.generation));

		// Code block form: ```map / ```gmap / ...
		for (const name of this.codeBlockNames()) {
			try {
				this.registerMarkdownCodeBlockProcessor(name, (source, el, ctx) => {
					const d = parseCodeBlock(name, source);
					if (!d) return;
					const child = new obsidian.MarkdownRenderChild(el);
					const cleanup = renderMap(el, d, this);
					child.register(cleanup);
					ctx.addChild(child);
				});
			} catch (e) {
				console.warn(`[text-to-map] could not register code block "${name}"`, e);
			}
		}

		const lang = this.uiLang();
		this.addCommand({
			id: "insert-map",
			name: t(lang, "command.insertMap"),
			editorCallback: (editor: Editor) => {
				const cur = editor.getCursor();
				const line = editor.getLine(cur.line);
				if (line.trim() === "") {
					editor.setLine(cur.line, "@map ");
					editor.setCursor({ line: cur.line, ch: 5 });
				} else {
					editor.replaceRange("\n@map ", { line: cur.line, ch: line.length });
					editor.setCursor({ line: cur.line + 1, ch: 5 });
				}
			},
		});
		this.addCommand({
			id: "insert-map-code-block",
			name: t(lang, "command.insertMapBlock"),
			editorCallback: (editor: Editor) => {
				const cur = editor.getCursor();
				const prefix = editor.getLine(cur.line).trim() === "" ? "" : "\n";
				editor.replaceSelection(`${prefix}\`\`\`map\n\n\`\`\`\n`);
				const line = cur.line + (prefix ? 2 : 1);
				editor.setCursor({ line, ch: 0 });
			},
		});
		this.addCommand({
			id: "clear-geocode-cache",
			name: t(lang, "command.clearGeocodeCache"),
			callback: async () => {
				const n = await this.geocoder.clearCache();
				new Notice(t(this.uiLang(), "notice.cacheCleared", { count: n }));
			},
		});
	}

	// ---- RenderHost ----

	/** Obsidian's UI language. getLanguage() exists since 1.8.7; older builds keep it in localStorage. */
	uiLang(): Lang {
		const fn = (obsidian as { getLanguage?: () => string }).getLanguage;
		const code = typeof fn === "function" ? fn() : window.localStorage.getItem("language");
		return normalizeLang(code);
	}

	linkLang(): Lang {
		return this.settings.linkLang === "auto" ? this.uiLang() : this.settings.linkLang;
	}

	resolveService(d: MapDirective): MapService {
		if (d.service !== "auto") return getService(d.service);
		return getService(this.defaultServiceId());
	}

	private defaultServiceId(): ServiceId {
		const s = this.settings.defaultService;
		if (s !== "auto") return s;
		const lang = this.uiLang();
		if (lang === "zh") return "baidu";
		return "google";
	}

	// ---- settings / data ----

	private codeBlockNames(): string[] {
		const names = new Set<string>([GENERIC_TRIGGER]);
		for (const s of SERVICES) {
			for (const n of [s.trigger, ...s.aliases]) {
				names.add(n);
				names.add(n.toLowerCase());
			}
		}
		return [...names];
	}

	private async loadPluginData() {
		const raw = ((await this.loadData()) ?? {}) as Partial<PluginData>;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings ?? {});
		// Yandex is no longer selectable as @map's service (e.g. a saved "yandex").
		if (!DEFAULT_SERVICES.includes(this.settings.defaultService)) {
			this.settings.defaultService = DEFAULT_SETTINGS.defaultService;
		}
		this.data = { settings: this.settings, geocodeCache: raw.geocodeCache ?? {} };
	}

	private async persist() {
		this.data.settings = this.settings;
		await this.saveData(this.data);
	}

	async saveSettings() {
		await this.persist();
		this.refreshViewsSoon();
	}

	/**
	 * Debounced: text settings save on every keystroke, and each refresh
	 * reloads every visible map (a network request per map).
	 */
	private refreshViewsSoon = debounce(() => this.refreshViews(), 500, true);

	/** Re-render Live Preview widgets and reading views after a settings change. */
	private refreshViews() {
		this.generation++;
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) return;
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const cm = (view.editor as any).cm as import("@codemirror/view").EditorView | undefined;
			cm?.dispatch({ effects: refreshEffect.of(null) });
			view.previewMode?.rerender(true);
		});
	}
}
