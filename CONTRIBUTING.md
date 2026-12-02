# Contributing to Text to Map

Thank you for helping. Bug reports, translations and code changes are all welcome.

## Reporting a problem

Open an [issue](https://github.com/matthew-pot/text-to-map/issues) and include:

- the line you wrote in your note (for example `@map Tokyo Station | large`),
- what you expected and what you saw (a screenshot helps),
- your Obsidian version, operating system, and whether it happens in Reading view, Live Preview or both.

Map embeds depend on each map service's public pages, which can change without notice. If a service stops working, please say which one and since when.

## Translations

Interface text lives in `src/i18n/`. `en.ts` lists every key; copy it to a new file named after Obsidian's language code (for example `de.ts`), translate the values, and add the file to `LOCALES` in `src/i18n/index.ts`. Missing keys fall back to English, so partial translations are fine.

Size words (such as "large" or "half width") are in `src/sizeVocab.ts`. Please list every common way people write each size in your language.

## Code changes

Requirements: Node.js 20 or later (see `.nvmrc`).

```sh
npm install
npm run dev     # watch build
npm run lint    # Obsidian's official ESLint rules
npm test        # unit tests
npm run build   # type check + production build
```

Before opening a pull request:

1. `npm run lint`, `npm test` and `npm run build` pass (CI runs the same checks).
2. New parsing or size behaviour has a test in `tests/`.
3. Anything that sends data to a new host is listed in the README's *Network use* section.
4. User-facing changes are noted in `CHANGELOG.md`.

Keep the plugin free of API keys and accounts: place names are passed to map services as text, and the plugin itself does not handle coordinates except in the optional coordinate rendering.

## Releases

Maintainers bump the version in `manifest.json`, `package.json` and `versions.json`, add a section to `CHANGELOG.md`, and push a tag equal to the version (for example `0.1.1`). GitHub Actions builds, attests and publishes the release.
