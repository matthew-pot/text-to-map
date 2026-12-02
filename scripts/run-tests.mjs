// Bundles tests/*.test.ts (pure modules only, no Obsidian) and runs them with node:test.
import esbuild from "esbuild";
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const files = readdirSync("tests").filter((f) => f.endsWith(".test.ts"));
await esbuild.build({
	entryPoints: files.map((f) => `tests/${f}`),
	bundle: true,
	platform: "node",
	format: "esm",
	outdir: ".test-build",
	outExtension: { ".js": ".mjs" },
	logLevel: "warning",
});
const r = spawnSync(process.execPath, ["--test", ...files.map((f) => `.test-build/${f.replace(/\.ts$/, ".mjs")}`)], { stdio: "inherit" });
process.exit(r.status ?? 1);
