# Text to Map

**English** | [日本語](README.ja.md)

An [Obsidian](https://obsidian.md) plugin that takes a place name, address or landmark written in your note and shows it on a map inside the note, or gives you a link that opens it in a map service. No API key and no account required.

![Text to Map demo: typing @map Eiffel Tower to embed a Google map, turning a place inside a sentence into a link with @gmap(Café de Flore), a small map with @gmap Montmartre | small, and link-only results for Apple Maps and Bing Maps](https://raw.githubusercontent.com/matthew-pot/text-to-map/main/docs/demo.gif)

```markdown
@map Tokyo Station
@gmap Eiffel Tower | large
@kmap 서울역
@bmap 北京市天安门 | 高度500
```

## Installation

Requires Obsidian 1.13.0 or later.

Download `main.js`, `manifest.json` and `styles.css` from [Releases](https://github.com/matthew-pot/text-to-map/releases), put them in `.obsidian/plugins/text-to-map/` inside your vault, and enable **Text to Map** under *Settings → Community plugins*.

## Usage

Write `@<trigger>`, a half-width space and the place name **at the start of a line**.

```markdown
@map Tokyo Station
@map 東京駅 | 高さ400 幅半分
\@map This line is not turned into a map
```

- `@` is only recognised at the very start of a line, so e-mail addresses and the like are left alone. Write `\@map` to keep a line as plain text.
- Works in Reading view and Live Preview. In Live Preview, put the cursor on the line to edit the source.
- The same thing can be written as a code block: line 1 is the place name, line 2 (optional) the size.

````markdown
```map
Tokyo Station
large
```
````

### Inside a sentence

Put the place name in brackets right after the trigger to use it in the middle of a sentence. The place name becomes a link; no map is embedded, so the sentence stays readable.

```markdown
Let's meet at @gmap(Shibuya Station) at noon.
12時に@map（渋谷駅）で待ち合わせ。
```

- Half-width `( )` and full-width `（ ）` brackets both work; the opening and closing bracket must be the same kind. Brackets of the same kind may be nested: `@gmap(Tokyo Station (Marunouchi))`.
- Spaces between the trigger and the bracket are allowed: `@map (Kyoto Station)` and `@map （京都駅）` work the same as `@map(Kyoto Station)`, also at the start of a line.
- The command is ignored right after letters, digits or `.` `/` `@` and similar (so e-mail addresses and URLs are left alone), inside code, math and links, and when written as `\@gmap(…)`. It works right after Japanese or Chinese text.
- Turn it off with *Settings → Text to Map → Commands inside sentences* (on by default).

### Map size

Add `|` after the place name and describe the size in plain words. Words from any supported language are accepted, whatever language Obsidian is set to, so a note looks the same on every device.

| Size | Examples | Height | Width |
| --- | --- | --- | --- |
| Small | `small`, `小さく` | 200px | 100% |
| Medium (default) | `medium`, `普通` | Setting *Map height* (300px) | 100% |
| Large | `large`, `大きく` | 500px | 100% |
| Extra large | `extra large`, `特大` | 800px | 100% |
| Height | `height 400`, `400px`, `高さ400` | as given | — |
| Width | `width 60%`, `half width`, `幅半分` | — | as given |

- Numbers without a unit mean px for height and % for width. Height and width are at least 200px.
- Words that cannot be read are ignored; the map is shown at the default size with a short note below it.
- To use `|` inside a place name, write `\|`.
- Size words are currently available in English, Japanese and Chinese.

### Triggers

| Trigger (aliases) | Service | Shows |
| --- | --- | --- |
| `@map` | Setting *Default service* (Auto: Baidu if Obsidian is in Simplified Chinese, otherwise Google) | Map + link |
| `@gmap` | Google Maps | Map + link |
| `@yxmap` (`@yamap`, `@ЯКарты`) | Yandex Maps (only when written explicitly; `@map` never uses it) | Map + link |
| `@bmap` | Baidu Maps | Map + link |
| `@kmap` | Kakao Map | Link |
| `@applemap` | Apple Maps | Link |
| `@nmap` | NAVER Map | Link |
| `@amap` | Amap | Link |
| `@yahoomap` (`@ymap`) | Yahoo! Map (Japan) | Link |
| `@2gis` | 2GIS | Link |
| `@bingmap` | Bing Maps | Link |

Trigger names are case-insensitive. You can change them under *Settings → Text to Map → Triggers*: give each service one or more names separated by commas (for example `kmap, kakao`). A name can be used by only one service.

Embedded maps rely on unofficial URLs that may stop working, so a link is always shown below each map.

## Network use

**Every time a map is rendered, the place-name text from your note is sent to an external service.**

- Embedded maps: Google (maps.google.com), Yandex (yandex.com), Baidu (api.map.baidu.com → map.baidu.com).
- Links: the place name is sent to the service only when you click the link, in your browser.
- Optional coordinate rendering (off by default): the place name is sent to the geocoder (Nominatim at nominatim.openstreetmap.org by default, or Photon at photon.komoot.io), and map tiles are requested from the tile server (tile.openstreetmap.org by default). Geocoding results are cached in the plugin's `data.json`, so each place name is looked up only once.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Map height | 300px | Default height of embedded maps |
| Show link under maps | On | Also show a link for services that display a map |
| Commands inside sentences | On | Turn `@gmap(place)` inside sentences into links |
| Link text language | Auto | Language of the "Map of …" link text |
| Default service for `@map` | Auto | Auto / Google / Baidu |
| Triggers | See the table above | Names for each service, separated by commas |
| Baidu source identifier | `text-to-map` | `src` parameter passed to Baidu |
| Coordinate rendering | Off | Geocode the place name and draw it with Leaflet instead of an embedded page |
| Geocoder, geocoder URL, contact e-mail | Nominatim | Used only with coordinate rendering |
| Tile URL and attribution | OpenStreetMap | Used only with coordinate rendering; GSI Japan tiles are available as a preset |

The interface is available in English and Japanese; other languages fall back to English for now.

## Development

```sh
npm install
npm run dev        # watch build (writes main.js / styles.css)
npm run build      # type check + production build
npm run lint       # Obsidian's official ESLint rules
npm test           # unit tests for the notation and size parsing
npm run sync-vault # copy the build into test-vault/
```

`test-vault/` is a vault for manual testing; open it in Obsidian after `npm run build && npm run sync-vault`.

| File | Role |
| --- | --- |
| `src/services.ts` | Service definitions (triggers, aliases, embed and link URLs) in one place |
| `src/parser.ts` | Notation parsing (line start, escapes, `\|` separator, code blocks, fences) |
| `src/size.ts`, `src/sizeVocab.ts` | Size parsing and per-language vocabulary |
| `src/render.ts` | Builds the map (iframe or Leaflet) and the link |
| `src/readingMode.ts` | Reading view (Markdown post-processor) |
| `src/livePreview.ts` | Live Preview (CodeMirror 6 block decorations) |
| `src/geocode.ts`, `src/leafletMap.ts` | Optional coordinate rendering (Nominatim / Photon + Leaflet) |
| `src/i18n/` | Interface translations |
| `src/settingsTab.ts` | Settings screen |

## Status

Version 0.1.0 is the first release and has had limited testing inside Obsidian. Known gaps:

- Translations: English and Japanese only. Contributions for other languages are welcome.
- Size vocabulary: English, Japanese and Chinese only (`src/sizeVocab.ts`).
- Open verification items are tracked in `docs/検証メモ.md` (Japanese).

Please report problems in [Issues](https://github.com/matthew-pot/text-to-map/issues). See [CONTRIBUTING.md](CONTRIBUTING.md) for translations and code changes.

Release files are built by GitHub Actions and carry a build-provenance attestation. To check a downloaded `main.js`:

```sh
gh attestation verify main.js --repo matthew-pot/text-to-map
```

## License

MIT. Bundles [Leaflet](https://leafletjs.com) (BSD-2-Clause) for the optional coordinate rendering.
