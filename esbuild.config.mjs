import esbuild from "esbuild";
import { builtinModules } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const prod = process.argv[2] === "production";

// styles.css = our styles + Leaflet's stylesheet (needed by the optional coordinate route)
function buildCss() {
	const own = readFileSync("src/styles.css", "utf8");
	const leaflet = readFileSync("node_modules/leaflet/dist/leaflet.css", "utf8");
	writeFileSync("styles.css", `${own}\n/* ---- Leaflet (BSD-2-Clause) ---- */\n${leaflet}`);
}

const ctx = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: [
		"obsidian",
		"electron",
		"@codemirror/*",
		"@lezer/*",
		...builtinModules,
	],
	format: "cjs",
	target: "es2020",
	logLevel: "info",
	sourcemap: prod ? false : "inline",
	treeShaking: true,
	minify: prod,
	outfile: "main.js",
	plugins: [{ name: "css", setup(b) { b.onEnd(() => buildCss()); } }],
});

if (prod) {
	await ctx.rebuild();
	process.exit(0);
} else {
	await ctx.watch();
}
