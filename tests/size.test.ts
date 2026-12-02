import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSize, resolveSize } from "../src/size";

const r = (s: string | null) => resolveSize(parseSize(s), 300);

void test("default", () => {
	assert.deepEqual(r(null), { heightPx: 300, width: "100%", unrecognized: false });
});

void test("Japanese presets, all four forms", () => {
	for (const w of ["大きい", "大", "大きく", "大きめ", "大きめに"]) assert.equal(r(w).heightPx, 500, w);
	for (const w of ["小さい", "小", "小さく", "小さめ"]) assert.equal(r(w).heightPx, 200, w);
	assert.equal(r("特大").heightPx, 800);
	assert.equal(r("普通").heightPx, 300);
	assert.equal(r("中").heightPx, 300);
});

void test("English presets", () => {
	assert.equal(r("large").heightPx, 500);
	assert.equal(r("LARGE").heightPx, 500);
	assert.equal(r("extra large").heightPx, 800);
	assert.equal(r("small").heightPx, 200);
	assert.equal(r("medium").unrecognized, false);
});

void test("numeric height / width", () => {
	assert.equal(r("高さ400").heightPx, 400);
	assert.equal(r("400px").heightPx, 400);
	assert.equal(r("４００ｐｘ").heightPx, 400, "full-width");
	assert.equal(r("height 400").heightPx, 400);
	assert.equal(r("高度500").heightPx, 500);
	assert.equal(r("幅60%").width, "60%");
	assert.equal(r("width 60").width, "60%");
	assert.equal(r("width 600px").width, "600px");
	assert.deepEqual(r("高さ400 幅半分"), { heightPx: 400, width: "50%", unrecognized: false });
	assert.equal(r("half width").width, "50%");
});

void test("minimum 200px", () => {
	assert.equal(r("高さ100").heightPx, 200);
	assert.equal(r("width 50px").width, "200px");
});

void test("unrecognized", () => {
	assert.deepEqual(r("ぐにゃぐにゃ"), { heightPx: 300, width: "100%", unrecognized: true });
	const partial = r("large foo");
	assert.equal(partial.heightPx, 500);
	assert.equal(partial.unrecognized, true);
});

void test("medium follows the configured default height", () => {
	assert.equal(resolveSize(parseSize("中"), 450).heightPx, 450);
	assert.equal(resolveSize(parseSize("medium"), 450).heightPx, 450);
	assert.equal(resolveSize(parseSize("large"), 450).heightPx, 500);
});

void test("half-width with a hyphen", () => {
	assert.deepEqual(r("half-width"), { heightPx: 300, width: "50%", unrecognized: false });
});
