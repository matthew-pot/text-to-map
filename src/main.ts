import type { Extension } from "@codemirror/state";
import { debounce, Editor, getLanguage, MarkdownRenderChild, MarkdownView, Notice, Plugin } from "obsidian";
import { GeocodeService } from "./geocode";
import { Lang, normalizeLang, t } from "./i18n";
import { livePreviewExtension, resetScanCache } from "./livePreview";
import { configureTriggers, MapDirective, parseCodeBlock } from "./parser";
import { makeReadingModeProcessor } from "./readingMode";
import { renderMap, RenderHost } from "./render";
import { getService, MapService, ServiceId } from "./services";
import { DEFAULT_SERVICES, DEFAULT_SETTINGS, PluginData, TextToMapSettings } from "./settings";
import { TextToMapSettingTab } from "./settingsTab";
import { effectiveTriggers, sanitizeOverrides, TRIGGER_TARGETS } from "./triggers";

export default class TextToMapPlugin extends Plugin implements RenderHost {
	settings: TextToMapSettings = { ...DEFAULT_SETTINGS };
	geocoder!: GeocodeService;
	private data: PluginData = { settings: this.settings, geocodeCache: {} };
	/** Bumped on settings change so Live Preview widgets re-render. */
	private generation = 0;
	/**
	 * Registered once; its contents are swapped on settings change and
	 * applied with workspace.updateOptions() (Obsidian's documented pattern).
	 */
	private editorExtensions: Extension[] = [];
	/** Code block languages registered so far (cannot be unregistered until reload). */
	private codeBlocks = new Set<string>();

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
		this.editorExtensions.push(livePreviewExtension(this, () => this.generation));
		this.registerEditorExtension(this.editorExtensions);

		// Code block form: ```map / ```gmap / ...
		this.registerCodeBlocks();

		const lang = this.uiLang();
		this.addCommand({
			id: "insert-map",
			name: t(lang, "command.insertMap"),
			editorCallback: (editor: Editor) => {
				const insert = `@${this.genericTrigger()} `;
				const cur = editor.getCursor();
				const line = editor.getLine(cur.line);
				if (line.trim() === "") {
					editor.setLine(cur.line, insert);
					editor.setCursor({ line: cur.line, ch: insert.length });
				} else {
					editor.replaceRange(`\n${insert}`, { line: cur.line, ch: line.length });
					editor.setCursor({ line: cur.line + 1, ch: insert.length });
				}
			},
		});
		this.addCommand({
			id: "insert-map-code-block",
			name: t(lang, "command.insertMapBlock"),
			editorCallback: (editor: Editor) => {
				const cur = editor.getCursor();
				const prefix = editor.getLine(cur.line).trim() === "" ? "" : "\n";
				editor.replaceSelection(`${prefix}\`\`\`${this.genericTrigger()}\n\n\`\`\`\n`);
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

	/** Obsidian's UI language. */
	uiLang(): Lang {
		return normalizeLang(getLanguage());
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

	/** First name of the generic trigger (`map` unless the user renamed it). */
	private genericTrigger(): string {
		return effectiveTriggers("auto", this.settings.triggers)[0];
	}

	/**
	 * Registers a code block processor for every current trigger name not yet
	 * registered. A name the user later removes stays registered until reload,
	 * so the handler re-checks it and falls back to a plain code block.
	 */
	private registerCodeBlocks() {
		for (const target of TRIGGER_TARGETS) {
			for (const trigger of effectiveTriggers(target, this.settings.triggers)) {
				for (const name of new Set([trigger, trigger.toLowerCase()])) {
					if (this.codeBlocks.has(name)) continue;
					this.codeBlocks.add(name);
					try {
						this.registerMarkdownCodeBlockProcessor(name, (source, el, ctx) => {
							const d = parseCodeBlock(name, source);
							if (!d) {
								el.createEl("pre").createEl("code", { text: source });
								return;
							}
							const child = new MarkdownRenderChild(el);
							child.register(renderMap(el, d, this));
							ctx.addChild(child);
						});
					} catch (e) {
						// e.g. another plugin already owns this code block language
						console.warn(`[text-to-map] could not register code block "${name}"`, e);
					}
				}
			}
		}
	}

	private async loadPluginData() {
		const raw = ((await this.loadData()) ?? {}) as Partial<PluginData>;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings ?? {});
		// Yandex is no longer selectable as @map's service (e.g. a saved "yandex").
		if (!DEFAULT_SERVICES.includes(this.settings.defaultService)) {
			this.settings.defaultService = DEFAULT_SETTINGS.defaultService;
		}
		this.settings.triggers = sanitizeOverrides(this.settings.triggers);
		configureTriggers(this.settings.triggers);
		this.data = { settings: this.settings, geocodeCache: raw.geocodeCache ?? {} };
	}

	private async persist() {
		this.data.settings = this.settings;
		await this.saveData(this.data);
	}

	async saveSettings() {
		await this.persist();
		// Trigger names take effect at once; rendering follows (debounced).
		configureTriggers(this.settings.triggers);
		this.registerCodeBlocks();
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
		resetScanCache();
		// A new StateField instance is created from scratch in every editor,
		// so all Live Preview widgets are rebuilt with the new settings.
		this.editorExtensions.length = 0;
		this.editorExtensions.push(livePreviewExtension(this, () => this.generation));
		this.app.workspace.updateOptions();
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) leaf.view.previewMode?.rerender(true);
		});
	}
}
