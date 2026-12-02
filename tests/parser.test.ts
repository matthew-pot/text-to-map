import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLine, parseCodeBlock, findDirectives, splitPlaceAndSize } from "../src/parser";
import { buildEmbedUrl, buildLinkUrl, getService } from "../src/services";

void test("basic triggers", () => {
	assert.deepEqual(parseLine("@map 東京駅"), { trigger: "map", service: "auto", place: "東京駅", sizeText: null });
	assert.equal(parseLine("@kmap 서울역")?.service, "kakao");
	assert.equal(parseLine("@bmap 北京市天安门")?.service, "baidu");
	assert.equal(parseLine("@2gis Москва")?.service, "2gis");
});

void test("aliases and case-insensitivity", () => {
	assert.equal(parseLine("@ЯКарты Москва")?.service, "yandex");
	assert.equal(parseLine("@якарты Москва")?.service, "yandex");
	assert.equal(parseLine("@yxmap Москва")?.service, "yandex");
	assert.equal(parseLine("@YXMAP Москва")?.service, "yandex");
	assert.equal(parseLine("@yamap Москва")?.service, "yandex");
	assert.equal(parseLine("@YaMap Москва")?.service, "yandex");
	assert.equal(parseLine("@ymap 渋谷")?.service, "yahoo");
	assert.equal(parseLine("@YahooMap 渋谷")?.service, "yahoo");
	assert.equal(parseLine("@GMAP Eiffel Tower")?.service, "google");
});

void test("not directives", () => {
	assert.equal(parseLine(" @map 東京駅"), null, "indented");
	assert.equal(parseLine("\\@map 東京駅"), null, "escaped");
	assert.equal(parseLine("mail me at a@map.com"), null, "mid-line");
	assert.equal(parseLine("@mapping foo"), null, "unknown trigger");
	assert.equal(parseLine("@map　東京駅"), null, "full-width space is not the separator");
	assert.equal(parseLine("- @map 東京駅"), null, "list item");
});

void test("empty place", () => {
	assert.equal(parseLine("@map")?.place, "");
	assert.equal(parseLine("@map   ")?.place, "");
});

void test("size separator and escaped pipe", () => {
	assert.deepEqual(splitPlaceAndSize("東京駅 | 大きく"), { place: "東京駅", sizeText: "大きく" });
	assert.deepEqual(splitPlaceAndSize("A\\|B | large"), { place: "A|B", sizeText: "large" });
	assert.deepEqual(splitPlaceAndSize("大池公園"), { place: "大池公園", sizeText: null });
});

void test("code block", () => {
	assert.deepEqual(parseCodeBlock("map", "東京駅\n大きく\n"), { trigger: "map", service: "auto", place: "東京駅", sizeText: "大きく" });
	assert.deepEqual(parseCodeBlock("gmap", "Eiffel Tower | large"), { trigger: "gmap", service: "google", place: "Eiffel Tower", sizeText: "large" });
	assert.equal(parseCodeBlock("gmap", "Paris\n")?.sizeText, null);
});

void test("findDirectives skips front matter and code fences", () => {
	const doc = ["---", "title: @map x", "---", "@map A", "```", "@map B", "```", "~~~~md", "@map C", "~~~", "~~~~", "@gmap D"];
	assert.deepEqual(findDirectives(doc).map((x) => [x.line, x.directive.place]), [[3, "A"], [11, "D"]]);
});

void test("URL building encodes the place", () => {
	assert.equal(
		buildLinkUrl(getService("kakao"), "서울역", "x"),
		"https://map.kakao.com/link/search/%EC%84%9C%EC%9A%B8%EC%97%AD",
	);
	assert.equal(
		buildEmbedUrl(getService("google"), "A&B", "x"),
		"https://maps.google.com/maps?q=A%26B&output=embed",
	);
	assert.equal(buildEmbedUrl(getService("kakao"), "x", "x"), null);
	assert.match(buildEmbedUrl(getService("baidu"), "天安门", "text-to-map")!, /src=text-to-map$/);
});

void test("findDirectives agrees with reading mode on non-paragraph contexts", () => {
	const places = (doc: string[]) => findDirectives(doc).map((x) => x.directive.place);
	assert.deepEqual(places(["- item", "@map lazy", "", "@map ok"]), ["ok"], "lazy list continuation");
	assert.deepEqual(places(["> quote", "@map lazy", "", "@map ok"]), ["ok"], "lazy quote continuation");
	assert.deepEqual(places(["- item", "# Heading", "@map ok"]), ["ok"], "heading ends the list");
	assert.deepEqual(places(["$$", "@map math", "$$", "@map ok"]), ["ok"], "math block");
	assert.deepEqual(places(["%%", "@map hidden", "%%", "@map ok"]), ["ok"], "comment block");
	assert.deepEqual(places(["$$x$$ and %%c%% inline", "@map ok"]), ["ok"], "inline math/comment do not open a block");
	assert.deepEqual(places(["text", "@map mid", "more"]), ["mid"], "middle of a paragraph");
	assert.deepEqual(places(["---", "a: 1", "---"]), [], "front matter only");
	assert.deepEqual(places([]), []);
});

void test("@map never resolves to Yandex", async () => {
	const { triggerTable } = await import("../src/services");
	const yandexTriggers = [...triggerTable()].filter(([, id]) => id === "yandex").map(([k]) => k);
	assert.deepEqual(yandexTriggers.sort(), ["yamap", "yxmap", "якарты"]);
});
