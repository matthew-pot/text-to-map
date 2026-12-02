import { App, PluginSettingTab, Setting } from "obsidian";
import { LANG_NAMES, SUPPORTED_LANGS, t, I18nKey } from "./i18n";
import type TextToMapPlugin from "./main";
import { DEFAULT_SETTINGS, PUBLIC_GEOCODER_URL, TILE_PRESETS } from "./settings";

export class TextToMapSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: TextToMapPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		const p = this.plugin;
		const s = p.settings;
		const lang = p.uiLang();
		const tr = (k: I18nKey, v?: Record<string, string | number>) => t(lang, k, v);
		containerEl.empty();

		containerEl.createEl("p", { cls: "setting-item-description", text: tr("settings.privacy") });

		new Setting(containerEl).setName(tr("settings.heading.display")).setHeading();

		new Setting(containerEl)
			.setName(tr("settings.height.name"))
			.setDesc(tr("settings.height.desc"))
			.addText((c) =>
				c
					.setPlaceholder(String(DEFAULT_SETTINGS.mapHeight))
					.setValue(String(s.mapHeight))
					.onChange(async (v) => {
						const n = parseInt(v, 10);
						s.mapHeight = Number.isFinite(n) ? Math.max(200, n) : DEFAULT_SETTINGS.mapHeight;
						await p.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(tr("settings.showLink.name"))
			.setDesc(tr("settings.showLink.desc"))
			.addToggle((c) =>
				c.setValue(s.showLink).onChange(async (v) => {
					s.showLink = v;
					await p.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(tr("settings.linkLang.name"))
			.setDesc(tr("settings.linkLang.desc"))
			.addDropdown((c) => {
				c.addOption("auto", tr("option.auto"));
				for (const l of SUPPORTED_LANGS) c.addOption(l, LANG_NAMES[l]);
				c.setValue(s.linkLang).onChange(async (v) => {
					s.linkLang = v as typeof s.linkLang;
					await p.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(tr("settings.defaultService.name"))
			.setDesc(tr("settings.defaultService.desc"))
			.addDropdown((c) =>
				c
					.addOption("auto", tr("option.auto"))
					.addOption("google", tr("service.google"))
					.addOption("baidu", tr("service.baidu"))
					.setValue(s.defaultService)
					.onChange(async (v) => {
						s.defaultService = v as typeof s.defaultService;
						await p.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(tr("settings.baiduSrc.name"))
			.setDesc(tr("settings.baiduSrc.desc"))
			.addText((c) =>
				c.setValue(s.baiduSrc).onChange(async (v) => {
					s.baiduSrc = v.trim() || DEFAULT_SETTINGS.baiduSrc;
					await p.saveSettings();
				}),
			);

		new Setting(containerEl).setName(tr("settings.heading.coords")).setHeading();

		new Setting(containerEl)
			.setName(tr("settings.coords.name"))
			.setDesc(tr("settings.coords.desc"))
			.addToggle((c) =>
				c.setValue(s.coordsEnabled).onChange(async (v) => {
					s.coordsEnabled = v;
					await p.saveSettings();
					this.display();
				}),
			);

		if (!s.coordsEnabled) return;

		new Setting(containerEl).setName(tr("settings.geocoder.name")).addDropdown((c) =>
			c
				.addOption("nominatim", "Nominatim")
				.addOption("photon", "Photon")
				.setValue(s.geocoder)
				.onChange(async (v) => {
					s.geocoder = v as typeof s.geocoder;
					await p.saveSettings();
					this.display();
				}),
		);

		new Setting(containerEl)
			.setName(tr("settings.geocoderUrl.name"))
			.setDesc(tr("settings.geocoderUrl.desc"))
			.addText((c) =>
				c
					.setPlaceholder(PUBLIC_GEOCODER_URL[s.geocoder])
					.setValue(s.geocoderUrl)
					.onChange(async (v) => {
						s.geocoderUrl = v.trim();
						await p.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(tr("settings.email.name"))
			.setDesc(tr("settings.email.desc"))
			.addText((c) =>
				c.setValue(s.contactEmail).onChange(async (v) => {
					s.contactEmail = v.trim();
					await p.saveSettings();
				}),
			);

		const presetOf = () =>
			s.tileUrl === TILE_PRESETS.osm.url ? "osm" : s.tileUrl === TILE_PRESETS.gsi.url ? "gsi" : "custom";

		new Setting(containerEl).setName(tr("settings.tilePreset.name")).addDropdown((c) =>
			c
				.addOption("osm", tr("settings.tilePreset.osm"))
				.addOption("gsi", tr("settings.tilePreset.gsi"))
				.addOption("custom", tr("settings.tilePreset.custom"))
				.setValue(presetOf())
				.onChange(async (v) => {
					if (v === "osm" || v === "gsi") {
						s.tileUrl = TILE_PRESETS[v].url;
						s.tileAttribution = TILE_PRESETS[v].attribution;
						await p.saveSettings();
						this.display();
					}
				}),
		);

		new Setting(containerEl)
			.setName(tr("settings.tileUrl.name"))
			.setDesc(tr("settings.tileUrl.desc"))
			.addText((c) =>
				c.setValue(s.tileUrl).onChange(async (v) => {
					s.tileUrl = v.trim() || DEFAULT_SETTINGS.tileUrl;
					await p.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(tr("settings.tileAttribution.name"))
			.setDesc(tr("settings.tileAttribution.desc"))
			.addText((c) =>
				c.setValue(s.tileAttribution).onChange(async (v) => {
					s.tileAttribution = v;
					await p.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(tr("settings.cache.name"))
			.setDesc(tr("settings.cache.desc", { count: p.geocoder.cacheSize() }))
			.addButton((b) =>
				b.setButtonText(tr("settings.cache.clear")).onClick(async () => {
					await p.geocoder.clearCache();
					this.display();
				}),
			);
	}
}
