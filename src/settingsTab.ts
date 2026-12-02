/**
 * Settings screen, built with the declarative settings API (Obsidian 1.13+),
 * so every setting is indexed by Obsidian's settings search.
 */

import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import { I18nKey, LANG_NAMES, SUPPORTED_LANGS, t } from "./i18n";
import type TextToMapPlugin from "./main";
import { SERVICES } from "./services";
import {
	defaultTriggers,
	effectiveTriggers,
	formatTriggerList,
	parseTriggerList,
	TRIGGER_TARGETS,
	TriggerListError,
	TriggerTarget,
	withTriggers,
} from "./triggers";
import {
	DEFAULT_SERVICES,
	DEFAULT_SETTINGS,
	PUBLIC_GEOCODER_URL,
	TextToMapSettings,
	TILE_PRESETS,
} from "./settings";

/** Virtual key: picks tileUrl + tileAttribution together. Not stored. */
const TILE_PRESET_KEY = "tilePreset";
type TilePreset = keyof typeof TILE_PRESETS | "custom";

/** Control keys for trigger lists: `trigger:<target>`. Not stored under these names. */
const TRIGGER_PREFIX = "trigger:";

/** Keys whose change shows/hides other settings. */
const STRUCTURAL_KEYS = new Set<string>(["coordsEnabled", "geocoder", TILE_PRESET_KEY]);

export class TextToMapSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: TextToMapPlugin,
	) {
		super(app, plugin);
	}

	private tilePreset(): TilePreset {
		const url = this.plugin.settings.tileUrl;
		if (url === TILE_PRESETS.osm.url) return "osm";
		if (url === TILE_PRESETS.gsi.url) return "gsi";
		return "custom";
	}

	private targetOf(key: string): TriggerTarget | null {
		if (!key.startsWith(TRIGGER_PREFIX)) return null;
		const target = key.slice(TRIGGER_PREFIX.length) as TriggerTarget;
		return TRIGGER_TARGETS.includes(target) ? target : null;
	}

	private targetName(target: TriggerTarget): string {
		const lang = this.plugin.uiLang();
		return target === "auto" ? t(lang, "settings.trigger.auto.name") : t(lang, `service.${target}`);
	}

	private triggerError(e: TriggerListError): string {
		const lang = this.plugin.uiLang();
		switch (e.kind) {
			case "empty":
				return t(lang, "error.trigger.empty");
			case "invalid":
				return t(lang, "error.trigger.invalid", { name: e.name });
			case "duplicate":
				return t(lang, "error.trigger.duplicate", { name: e.name, service: this.targetName(e.other) });
		}
	}

	getControlValue(key: string): unknown {
		if (key === TILE_PRESET_KEY) return this.tilePreset();
		const target = this.targetOf(key);
		if (target) return formatTriggerList(effectiveTriggers(target, this.plugin.settings.triggers));
		return this.plugin.settings[key as keyof TextToMapSettings];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const s = this.plugin.settings;
		const target = this.targetOf(key);
		if (target) {
			const parsed = parseTriggerList(String(value), target, s.triggers);
			// Invalid input is shown by `validate` and never stored.
			if ("error" in parsed) return;
			s.triggers = withTriggers(s.triggers, target, parsed.names);
			await this.plugin.saveSettings();
			return;
		}
		switch (key) {
			case TILE_PRESET_KEY:
				if (value === "osm" || value === "gsi") {
					s.tileUrl = TILE_PRESETS[value].url;
					s.tileAttribution = TILE_PRESETS[value].attribution;
				}
				break;
			case "mapHeight":
				s.mapHeight = typeof value === "number" && Number.isFinite(value)
					? Math.max(200, Math.round(value))
					: DEFAULT_SETTINGS.mapHeight;
				break;
			case "baiduSrc":
				s.baiduSrc = String(value).trim() || DEFAULT_SETTINGS.baiduSrc;
				break;
			case "tileUrl":
				s.tileUrl = String(value).trim() || DEFAULT_SETTINGS.tileUrl;
				break;
			case "geocoderUrl":
			case "contactEmail":
				s[key] = String(value).trim();
				break;
			default:
				(s as unknown as Record<string, unknown>)[key] = value;
		}
		await this.plugin.saveSettings();
		if (STRUCTURAL_KEYS.has(key)) this.update();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const p = this.plugin;
		const s = p.settings;
		const lang = p.uiLang();
		const tr = (k: I18nKey, v?: Record<string, string | number>) => t(lang, k, v);
		const coords = () => s.coordsEnabled;

		const langOptions: Record<string, string> = { auto: tr("option.auto") };
		for (const l of SUPPORTED_LANGS) langOptions[l] = LANG_NAMES[l];

		const serviceNames: Record<(typeof DEFAULT_SERVICES)[number], string> = {
			auto: tr("option.auto"),
			google: tr("service.google"),
			baidu: tr("service.baidu"),
		};

		return [
			{
				type: "group",
				heading: tr("settings.heading.display"),
				items: [
					{ name: tr("settings.privacy.name"), desc: tr("settings.privacy") },
					{
						name: tr("settings.height.name"),
						desc: tr("settings.height.desc"),
						control: {
							type: "number",
							key: "mapHeight",
							min: 200,
							step: 10,
							placeholder: String(DEFAULT_SETTINGS.mapHeight),
							validate: (v) => (v >= 200 ? undefined : tr("settings.height.desc")),
						},
					},
					{
						name: tr("settings.showLink.name"),
						desc: tr("settings.showLink.desc"),
						control: { type: "toggle", key: "showLink" },
					},
					{
						name: tr("settings.inline.name"),
						desc: tr("settings.inline.desc"),
						control: { type: "toggle", key: "inlineEnabled" },
					},
					{
						name: tr("settings.linkLang.name"),
						desc: tr("settings.linkLang.desc"),
						control: { type: "dropdown", key: "linkLang", options: langOptions },
					},
					{
						name: tr("settings.defaultService.name"),
						desc: tr("settings.defaultService.desc"),
						control: { type: "dropdown", key: "defaultService", options: serviceNames },
					},
					{
						name: tr("settings.baiduSrc.name"),
						desc: tr("settings.baiduSrc.desc"),
						control: { type: "text", key: "baiduSrc", placeholder: DEFAULT_SETTINGS.baiduSrc },
					},
				],
			},
			{
				type: "group",
				heading: tr("settings.heading.triggers"),
				items: [
					{ name: tr("settings.triggers.about.name"), desc: tr("settings.triggers.about.desc") },
					...TRIGGER_TARGETS.map((target) => {
						const service = SERVICES.find((x) => x.id === target);
						const kind = !service || service.embedUrl ? "settings.trigger.kind.map" : "settings.trigger.kind.link";
						const defaults = formatTriggerList(defaultTriggers(target));
						return {
							name: this.targetName(target),
							desc: tr("settings.trigger.desc", { kind: tr(kind), value: defaults }),
							aliases: defaultTriggers(target),
							control: {
								type: "text" as const,
								key: `${TRIGGER_PREFIX}${target}`,
								placeholder: defaults,
								validate: (v: string) => {
									const parsed = parseTriggerList(v, target, this.plugin.settings.triggers);
									return "error" in parsed ? this.triggerError(parsed.error) : undefined;
								},
							},
						};
					}),
					{
						name: tr("settings.triggers.reset.name"),
						desc: tr("settings.triggers.reset.desc"),
						render: (setting) => {
							setting.addButton((b) =>
								b.setButtonText(tr("settings.triggers.reset.button")).onClick(() => {
									p.settings.triggers = {};
									void p.saveSettings().then(() => this.update());
								}),
							);
						},
					},
				],
			},
			{
				type: "group",
				heading: tr("settings.heading.coords"),
				items: [
					{
						name: tr("settings.coords.name"),
						desc: tr("settings.coords.desc"),
						control: { type: "toggle", key: "coordsEnabled" },
					},
					{
						name: tr("settings.geocoder.name"),
						visible: coords,
						control: {
							type: "dropdown",
							key: "geocoder",
							options: { nominatim: "Nominatim", photon: "Photon" },
						},
					},
					{
						name: tr("settings.geocoderUrl.name"),
						desc: tr("settings.geocoderUrl.desc"),
						visible: coords,
						control: { type: "text", key: "geocoderUrl", placeholder: PUBLIC_GEOCODER_URL[s.geocoder] },
					},
					{
						name: tr("settings.email.name"),
						desc: tr("settings.email.desc"),
						visible: coords,
						control: { type: "text", key: "contactEmail" },
					},
					{
						name: tr("settings.tilePreset.name"),
						visible: coords,
						control: {
							type: "dropdown",
							key: TILE_PRESET_KEY,
							options: {
								osm: tr("settings.tilePreset.osm"),
								gsi: tr("settings.tilePreset.gsi"),
								custom: tr("settings.tilePreset.custom"),
							},
						},
					},
					{
						name: tr("settings.tileUrl.name"),
						desc: tr("settings.tileUrl.desc"),
						visible: coords,
						control: { type: "text", key: "tileUrl", placeholder: DEFAULT_SETTINGS.tileUrl },
					},
					{
						name: tr("settings.tileAttribution.name"),
						desc: tr("settings.tileAttribution.desc"),
						visible: coords,
						control: { type: "text", key: "tileAttribution" },
					},
					{
						name: tr("settings.cache.name"),
						desc: tr("settings.cache.desc", { count: p.geocoder.cacheSize() }),
						visible: coords,
						render: (setting) => {
							setting.addButton((b) =>
								b.setButtonText(tr("settings.cache.clear")).onClick(() => {
									void p.geocoder.clearCache().then(() => this.update());
								}),
							);
						},
					},
				],
			},
		];
	}
}
