import { test } from "node:test";
import assert from "node:assert/strict";
import { findInline, findInlineInDocument, lineContexts, maskNonText, findDirectives } from "../src/parser";

const places = (text: string) => findInline(maskNonText(text)).filter((d) => !d.escaped).map((d) => d.place);

void test("half- and full-width brackets", () => {
	assert.deepEqual(places("Meet at @gmap(Shibuya Station) at noon."), ["Shibuya Station"]);
	assert.deepEqual(places("12時に@map（渋谷駅）で待ち合わせ。"), ["渋谷駅"], "after a Japanese letter");
	assert.deepEqual(places("@kmap(서울역) 앞에서"), ["서울역"], "at the start of a line");
	assert.deepEqual(places("A @gmap(Paris), then @bmap（北京市天安门）."), ["Paris", "北京市天安门"]);
});

void test("offsets cover the whole command", () => {
	const text = "at @gmap(Shibuya) now";
	const [d] = findInline(text);
	assert.equal(text.slice(d.start, d.end), "@gmap(Shibuya)");
	assert.equal(d.service, "google");
	assert.equal(d.trigger, "gmap");
});

void test("nested brackets of the same kind", () => {
	assert.deepEqual(places("@gmap(Tokyo Station (Marunouchi)) is big"), ["Tokyo Station (Marunouchi)"]);
	assert.deepEqual(places("@map（東京駅（丸の内））"), ["東京駅（丸の内）"]);
});

void test("brackets must match", () => {
	assert.deepEqual(places("@map(渋谷駅）"), []);
	assert.deepEqual(places("@map（渋谷駅)"), []);
	assert.deepEqual(places("@gmap(unclosed"), []);
	assert.deepEqual(places("@gmap()"), [], "empty");
	assert.deepEqual(places("@gmap(   )"), [], "blank");
});

void test("spaces between command and bracket", () => {
	assert.deepEqual(places("Meet at @map (Kyoto Station) at noon."), ["Kyoto Station"]);
	assert.deepEqual(places("12時に@map （京都駅）で待ち合わせ。"), ["京都駅"], "half-width space, full-width bracket");
	assert.deepEqual(places("12時に@map　（京都駅）で待ち合わせ。"), ["京都駅"], "full-width space");
	assert.deepEqual(places("@gmap  (Paris)"), ["Paris"], "several spaces");
	const text = "at @gmap (Shibuya) now";
	const [d] = findInline(text);
	assert.equal(text.slice(d.start, d.end), "@gmap (Shibuya)");
	assert.deepEqual(places("@gmap\n(Paris)"), [], "not across lines");
	assert.deepEqual(places("@gmap Paris (France)"), [], "other text before the bracket");
});

void test("full-width brackets at the start of a line and in a document", () => {
	assert.deepEqual(places("@map（京都駅）"), ["京都駅"]);
	const doc = ["@map（京都駅）で待ち合わせ。", "@map (Kyoto Station) is big.", "今日は @map （京都駅） に行く。"];
	assert.deepEqual(findDirectives(doc), []);
	assert.deepEqual(
		findInlineInDocument(doc).map((d) => [d.line, d.place]),
		[
			[0, "京都駅"],
			[1, "Kyoto Station"],
			[2, "京都駅"],
		],
	);
});

void test("line form is kept when the bracket is not a complete command", () => {
	assert.deepEqual(findDirectives(["@map (Kyoto"]).map((d) => d.directive.place), ["(Kyoto"]);
	assert.deepEqual(findDirectives(["@map Kyoto (Station)"]).map((d) => d.directive.place), ["Kyoto (Station)"]);
});

void test("e-mail addresses, URLs and words are ignored", () => {
	assert.deepEqual(places("mail me@gmap(x).com"), []);
	assert.deepEqual(places("see example.com/@gmap(Paris)"), []);
	assert.deepEqual(places("https://example.com/@gmap(Paris)"), []);
	assert.deepEqual(places("a_@gmap(Paris)"), []);
	assert.deepEqual(places("2@gmap(Paris)"), []);
});

void test("unknown commands are ignored", () => {
	assert.deepEqual(places("@mapping(Paris) @someone(hi)"), []);
});

void test("escape", () => {
	const [d] = findInline("write \\@gmap(Paris) like this");
	assert.equal(d.escaped, true);
	assert.deepEqual(places("write \\@gmap(Paris) like this"), []);
});

void test("code, math, links and comments are masked", () => {
	assert.deepEqual(places("use `@gmap(Paris)` here"), []);
	assert.deepEqual(places("$@gmap(x)$ and @gmap(Rome)"), ["Rome"]);
	assert.deepEqual(places("[@gmap(Paris)](https://x.y) and [[@gmap(Oslo)]]"), []);
	assert.deepEqual(places("%% @gmap(Paris) %% <!-- @gmap(Oslo) -->"), []);
	const s = "x `code` @gmap(Rome)";
	assert.equal(maskNonText(s).length, s.length, "offsets are kept");
});

void test("document scan: contexts", () => {
	const doc = [
		"---",
		"title: @gmap(Front)",
		"---",
		"# Trip to @gmap(Paris)",
		"- visit @gmap(Rome)",
		"```",
		"@gmap(Code)",
		"```",
		"@map Tokyo Station @gmap(Inside)",
		"We met at @map(Shibuya).",
	];
	assert.deepEqual(
		findInlineInDocument(doc).map((d) => [d.line, d.place]),
		[
			[3, "Paris"],
			[4, "Rome"],
			[9, "Shibuya"],
		],
	);
	assert.deepEqual(findDirectives(doc).map((d) => d.line), [8]);
	assert.deepEqual(lineContexts(doc), ["skip", "skip", "skip", "inline", "inline", "skip", "skip", "skip", "line", "line"]);
});

void test("a line starting with @cmd( is an in-sentence command, not a map", () => {
	assert.deepEqual(findDirectives(["@gmap(Paris) is lovely"]), []);
	assert.deepEqual(findInlineInDocument(["@gmap(Paris) is lovely"]).map((d) => d.place), ["Paris"]);
});
