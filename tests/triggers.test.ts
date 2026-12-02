import { test } from "node:test";
import assert from "node:assert/strict";
import { configureTriggers, parseLine, findDirectives } from "../src/parser";
import {
	buildTriggerTable,
	effectiveTriggers,
	formatTriggerList,
	parseTriggerList,
	sanitizeOverrides,
	withTriggers,
} from "../src/triggers";

void test("defaults", () => {
	assert.deepEqual(effectiveTriggers("kakao", {}), ["kmap"]);
	assert.deepEqual(effectiveTriggers("yandex", {}), ["yxmap", "yamap", "ЯКарты"]);
	assert.deepEqual(effectiveTriggers("auto", {}), ["map"]);
	assert.equal(formatTriggerList(effectiveTriggers("yandex", {})), "yxmap, yamap, ЯКарты");
});

void test("comma-separated input", () => {
	assert.deepEqual(parseTriggerList("kmap, kakao", "kakao", {}), { names: ["kmap", "kakao"] });
	assert.deepEqual(parseTriggerList("kmap，카카오", "kakao", {}), { names: ["kmap", "카카오"] }, "full-width comma");
	assert.deepEqual(parseTriggerList(" @kmap ,, KMAP, ", "kakao", {}), { names: ["kmap"] }, "@, blanks, repeats");
});

void test("rejects bad input", () => {
	assert.deepEqual(parseTriggerList(" , ", "kakao", {}), { error: { kind: "empty" } });
	assert.deepEqual(parseTriggerList("k map", "kakao", {}), { error: { kind: "invalid", name: "k map" } });
	assert.deepEqual(parseTriggerList("k.map", "kakao", {}), { error: { kind: "invalid", name: "k.map" } });
	assert.deepEqual(parseTriggerList("kakao, GMAP", "kakao", {}), {
		error: { kind: "duplicate", name: "GMAP", other: "google" },
	});
	assert.deepEqual(parseTriggerList("map", "google", {}), { error: { kind: "duplicate", name: "map", other: "auto" } });
});

void test("a freed name can be reused", () => {
	const o = withTriggers({}, "google", ["g"]);
	assert.deepEqual(parseTriggerList("gmap", "kakao", o), { names: ["gmap"] });
});

void test("override equal to defaults is not stored", () => {
	assert.deepEqual(withTriggers({ kakao: ["x"] }, "kakao", ["KMAP"]), {});
	assert.deepEqual(withTriggers({}, "kakao", ["kakao"]), { kakao: ["kakao"] });
});

void test("parser follows configured triggers", () => {
	try {
		configureTriggers({ kakao: ["kakao", "카카오"], auto: ["地図"] });
		assert.equal(parseLine("@kakao 서울역")?.service, "kakao");
		assert.equal(parseLine("@카카오 서울역")?.service, "kakao");
		assert.equal(parseLine("@kmap 서울역"), null, "old name no longer works");
		assert.equal(parseLine("@地図 東京駅")?.service, "auto");
		assert.equal(parseLine("@map 東京駅"), null);
		assert.deepEqual(findDirectives(["@kakao A", "@gmap B"]).map((d) => d.directive.service), ["kakao", "google"]);
	} finally {
		configureTriggers({});
	}
	assert.equal(parseLine("@kmap 서울역")?.service, "kakao", "restored");
});

void test("sanitize saved data", () => {
	assert.deepEqual(sanitizeOverrides(undefined), {});
	assert.deepEqual(sanitizeOverrides({ kakao: ["bad name"], naver: [42, "nv"] }), { naver: ["nv"] });
	assert.deepEqual(sanitizeOverrides({ kakao: ["gmap"] }), {}, "clashes with google's default");
	// A swap saved as a whole is kept, whatever order the services are checked in.
	const swap = { kakao: ["nmap"], naver: ["kmap"] };
	assert.deepEqual(sanitizeOverrides(swap), swap);
	assert.equal(buildTriggerTable(swap).get("nmap"), "kakao");
});
