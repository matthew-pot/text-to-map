# Changelog

## Unreleased

- Trigger names are now listed in the settings and can be changed per service. Separate several names with commas (for example `kmap, kakao`). Invalid or duplicate names are rejected with a message; a reset button restores the built-in names.

## 0.1.1

Requires Obsidian 1.13.0 or later.

- Settings now use Obsidian's declarative settings API, so every setting appears in Obsidian's settings search.
- Map sizes are applied with CSS variables instead of inline styles, so themes and CSS snippets can adjust them.
- Better support for pop-out windows: DOM elements are created with Obsidian's helpers, and the interface language comes from `getLanguage()`.
- Live Preview maps are refreshed after a settings change through Obsidian's public editor API.
- Release files are built by GitHub Actions and carry a build-provenance attestation (`gh attestation verify main.js --repo matthew-pot/text-to-map`).
- The project is linted with Obsidian's official ESLint rules (`eslint-plugin-obsidianmd`) on every push.

## 0.1.0

First release.
