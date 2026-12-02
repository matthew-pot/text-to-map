/**
 * Vocabulary for the natural-language size spec (`@map 東京駅 | 大きく`).
 *
 * Every language's words are accepted regardless of Obsidian's UI language,
 * so that the same note renders at the same size on every device.
 *
 * Only en / ja / zh are filled in for v0.1. The remaining languages listed in
 * the spec need native-speaker review before entries are added (spec:
 * 「各言語の語彙表は未作成」). Add a new entry to SIZE_VOCAB to support one.
 * Entries are compared after NFKC normalization and lower-casing.
 */

export interface SizeVocab {
	small: string[];
	medium: string[];
	large: string[];
	xlarge: string[];
	/** Word that introduces a height value: 高さ400 */
	height: string[];
	/** Word that introduces a width value: 幅60% */
	width: string[];
	/** "half", combined with a width word: 幅半分 / half width */
	half: string[];
}

export const SIZE_VOCAB: Record<string, SizeVocab> = {
	en: {
		small: ["small", "smaller"],
		medium: ["medium", "normal", "default"],
		large: ["large", "larger", "big", "bigger"],
		xlarge: ["extra large", "extra-large", "x-large", "xl", "huge"],
		height: ["height"],
		width: ["width"],
		half: ["half"],
	},
	ja: {
		// 形容詞・漢字1字・連用形・「〜め」の4形を同じ扱いにする（仕様書）
		small: ["小さい", "小", "小さく", "小さめ"],
		medium: ["普通", "中"],
		large: ["大きい", "大", "大きく", "大きめ"],
		xlarge: ["特大"],
		height: ["高さ"],
		width: ["幅", "横幅"],
		half: ["半分"],
	},
	zh: {
		// 簡体字・繁体字を同じ表に入れる
		small: ["小", "小一点", "小一點"],
		medium: ["中", "普通", "默认", "默認"],
		large: ["大", "大一点", "大一點"],
		xlarge: ["特大", "超大"],
		height: ["高度"],
		width: ["宽度", "寬度"],
		half: ["一半"],
	},
};
