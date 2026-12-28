import { describe, expect, test } from "bun:test";
import { PIECES, phrasesOf } from "./pieces";
import type { PracticeResult } from "./practice-engine";
import {
	allRangesLearned,
	EMPTY_PROGRESS,
	handBestAccuracy,
	LEARNED_THRESHOLD,
	MAX_STARS,
	type PieceProgress,
	type ProgressMap,
	parseProgressMap,
	recordPractice,
	sectionBestFor,
	sectionBestForHand,
	sectionKeyFor,
	sectionLearned,
	sectionMastered,
	sectionStars,
	starRatingFor,
	starRatingLabel,
	suggestNextRange,
} from "./progress";

const progressWith = (
	sections: Readonly<Record<string, number>>,
): PieceProgress => ({
	bestAccuracy: 0,
	plays: 0,
	bestStreak: 0,
	sections,
});

const practiceResult = (
	overrides: Partial<PracticeResult> = {},
): PracticeResult => ({
	runKind: "practice",
	accuracy: 80,
	hits: 4,
	misses: 1,
	wrong: 0,
	total: 5,
	bestStreak: 3,
	tricky: [60],
	timing: { onTime: 2, early: 1, late: 0 },
	...overrides,
});

describe("parseProgressMap", () => {
	test("parses valid progress records and section scores", () => {
		const raw = JSON.stringify({
			"wet-hands": {
				bestAccuracy: 85,
				plays: 3,
				bestStreak: 5,
				sections: {
					"phrase-0": 80,
					"phrase-0:left": 70,
				},
			},
		});
		expect(parseProgressMap(raw)).toEqual({
			"wet-hands": {
				bestAccuracy: 85,
				plays: 3,
				bestStreak: 5,
				sections: {
					"phrase-0": 80,
					"phrase-0:left": 70,
				},
			},
		});
	});

	test("drops malformed persisted pieces and section entries", () => {
		const raw = JSON.stringify({
			valid: {
				bestAccuracy: 81,
				plays: 2,
				bestStreak: 5,
				sections: { "phrase-0": 70, bad: null, other: "70" },
			},
			badNumbers: { bestAccuracy: "81", plays: 2, bestStreak: 5 },
			missingStreak: { bestAccuracy: 81, plays: 2 },
			nullEntry: null,
			arrayEntry: [],
			stringEntry: "x",
			badSections: {
				bestAccuracy: 50,
				plays: 1,
				bestStreak: 2,
				sections: ["phrase-0"],
			},
			mixed: {
				bestAccuracy: 90,
				plays: 1,
				bestStreak: 3,
				sections: { "phrase-0:right": 90, "phrase-1": "invalid" },
			},
		});
		expect(parseProgressMap(raw)).toEqual({
			valid: {
				bestAccuracy: 81,
				plays: 2,
				bestStreak: 5,
				sections: { "phrase-0": 70 },
			},
			badSections: {
				bestAccuracy: 50,
				plays: 1,
				bestStreak: 2,
				sections: {},
			},
			mixed: {
				bestAccuracy: 90,
				plays: 1,
				bestStreak: 3,
				sections: { "phrase-0:right": 90 },
			},
		});
	});

	test("returns an empty map for invalid JSON and non-object roots", () => {
		expect(parseProgressMap("{bad")).toEqual({});
		expect(parseProgressMap("null")).toEqual({});
		expect(parseProgressMap("[]")).toEqual({});
		expect(parseProgressMap("42")).toEqual({});
	});
});

describe("section keys and 70% learned threshold", () => {
	test("uses hand-specific section keys for single-hand practice", () => {
		expect(sectionKeyFor("phrase-0", "both")).toBe("phrase-0");
		expect(sectionKeyFor("phrase-0", "right")).toBe("phrase-0:right");
		expect(sectionKeyFor("phrase-0", "left")).toBe("phrase-0:left");
	});

	test("treats 70% as learned and 69.99% as not learned", () => {
		expect(LEARNED_THRESHOLD).toBe(70);
		expect(
			sectionLearned(progressWith({ "phrase-0": 69.99 }), "phrase-0"),
		).toBe(false);
		expect(sectionLearned(progressWith({ "phrase-0": 70 }), "phrase-0")).toBe(
			true,
		);
	});

	test("requires both hands to be learned for both-hand sections", () => {
		expect(
			sectionMastered(
				progressWith({ "phrase-0:right": 70, "phrase-0:left": 69 }),
				"phrase-0",
			),
		).toBe(false);
		expect(
			sectionMastered(
				progressWith({ "phrase-0:right": 70, "phrase-0:left": 70 }),
				"phrase-0",
			),
		).toBe(true);
		expect(sectionMastered(progressWith({ "phrase-0": 70 }), "phrase-0")).toBe(
			true,
		);
	});

	test("honours single-hand sections when only one hand has notes", () => {
		const rightOnly = progressWith({ "phrase-0:right": 70 });
		expect(sectionMastered(rightOnly, "phrase-0", "right")).toBe(true);
		expect(sectionMastered(rightOnly, "phrase-0", "left")).toBe(false);
		expect(
			sectionMastered(progressWith({ "phrase-0": 70 }), "phrase-0", "right"),
		).toBe(true);
		expect(
			sectionMastered(
				progressWith({ "phrase-0:right": 80, "phrase-0:left": 0 }),
				"phrase-0",
				"left",
			),
		).toBe(false);
	});

	test("combines single-hand and both-hand best scores", () => {
		const rightOnly = progressWith({
			"phrase-0:right": 70,
			"phrase-0:left": 80,
			"phrase-0": 65,
		});
		expect(sectionBestFor(rightOnly, "phrase-0", "right")).toBe(70);
		expect(sectionBestFor(rightOnly, "phrase-0", "left")).toBe(80);
		expect(sectionBestFor(rightOnly, "phrase-0")).toBe(65);
		expect(sectionBestForHand(rightOnly, "phrase-0", "left", "left")).toBe(80);
		expect(
			sectionBestForHand(
				progressWith({ "phrase-0": 85, "phrase-0:right": 60 }),
				"phrase-0",
				"right",
				"right",
			),
		).toBe(85);
		expect(sectionBestForHand(rightOnly, "phrase-0", "right", null)).toBe(70);
		expect(sectionBestForHand(rightOnly, "phrase-0", "left", "right")).toBe(80);
	});

	test("suggests the next unlearned range and detects all learned", () => {
		const ranges = phrasesOf(PIECES[0] as (typeof PIECES)[number]);
		const [firstRange, secondRange] = ranges;
		if (!firstRange || !secondRange) {
			throw new Error("Expected at least two phrases");
		}
		const firstLearned = progressWith({ [firstRange.key]: 70 });
		expect(suggestNextRange(ranges, firstLearned)).toEqual(secondRange);
		expect(allRangesLearned(ranges, firstLearned)).toBe(false);

		const allLearned = progressWith({
			[firstRange.key]: 70,
			[secondRange.key]: 70,
			...Object.fromEntries(
				ranges.slice(2).map((range) => [range.key, 70] as const),
			),
		});
		expect(suggestNextRange(ranges, allLearned)).toBeUndefined();
		expect(allRangesLearned(ranges, allLearned)).toBe(true);
		expect(allRangesLearned([], allLearned)).toBe(false);
	});

	test("hand-specific suggestions use hand section keys", () => {
		const ranges = phrasesOf(PIECES[0] as (typeof PIECES)[number]);
		const [firstRange, secondRange] = ranges;
		if (!firstRange || !secondRange) {
			throw new Error("Expected at least two phrases");
		}
		const rightLearned = progressWith({
			[sectionKeyFor(firstRange.key, "right")]: 70,
		});
		expect(
			suggestNextRange(ranges, rightLearned, "right", () => "right"),
		).toEqual(secondRange);
	});
});

describe("handBestAccuracy", () => {
	test("returns both-hand best or best across the selected hand's ranges", () => {
		const rightOnlyPiece = PIECES[0] as (typeof PIECES)[number];
		const progress: PieceProgress = {
			bestAccuracy: 88,
			plays: 1,
			bestStreak: 2,
			sections: {
				all: 85,
				"phrase-0:right": 65,
			},
		};
		expect(handBestAccuracy(rightOnlyPiece, progress, "both")).toBe(88);
		expect(handBestAccuracy(rightOnlyPiece, progress, "right")).toBe(85);
		expect(handBestAccuracy(rightOnlyPiece, progress, "left")).toBe(0);
	});
});

describe("star ratings", () => {
	test("awards stars at 70, 85 and 95 accuracy thresholds", () => {
		expect(MAX_STARS).toBe(3);
		expect(starRatingFor(-1)).toBe(0);
		expect(starRatingFor(0)).toBe(0);
		expect(starRatingFor(69.99)).toBe(0);
		expect(starRatingFor(70)).toBe(1);
		expect(starRatingFor(84.99)).toBe(1);
		expect(starRatingFor(85)).toBe(2);
		expect(starRatingFor(94.99)).toBe(2);
		expect(starRatingFor(95)).toBe(3);
		expect(starRatingFor(100)).toBe(3);
		expect(starRatingFor(120)).toBe(3);
	});

	test("formats clear star labels and reads section bests per hand", () => {
		expect(starRatingLabel(0)).toBe("0 of 3 stars");
		expect(starRatingLabel(2)).toBe("2 of 3 stars");
		expect(starRatingLabel(9)).toBe("3 of 3 stars");
		const progress = progressWith({
			"phrase-0": 90,
			"phrase-0:left": 85,
			"phrase-0:right": 50,
		});
		expect(sectionStars(progress, "phrase-0")).toBe(2);
		expect(sectionStars(progress, "phrase-0", "left")).toBe(2);
		expect(sectionStars(progress, "phrase-0", "right")).toBe(0);
		expect(
			sectionStars(
				progressWith({ "phrase-0": 60, "phrase-0:right": 95 }),
				"phrase-0",
				"right",
				"right",
			),
		).toBe(3);
	});
});

describe("recordPractice", () => {
	test("ignores demo runs", () => {
		const map: ProgressMap = {
			"other-piece": {
				bestAccuracy: 50,
				plays: 1,
				bestStreak: 1,
				sections: {},
			},
		};
		const next = recordPractice(
			map,
			"wet-hands",
			"phrase-0",
			practiceResult({ runKind: "demo" }),
		);
		expect(next).toBe(map);
	});

	test("updates best scores, plays, streak and section bests", () => {
		const map: ProgressMap = {
			"other-piece": {
				bestAccuracy: 50,
				plays: 1,
				bestStreak: 1,
				sections: {},
			},
		};
		const once = recordPractice(map, "wet-hands", "phrase-0", practiceResult());
		expect(once["wet-hands"]).toEqual({
			bestAccuracy: 80,
			plays: 1,
			bestStreak: 3,
			sections: { "phrase-0": 80 },
		});
		expect(once["other-piece"]).toEqual(map["other-piece"]);

		const twice = recordPractice(
			once,
			"wet-hands",
			"phrase-0",
			practiceResult({ accuracy: 60, bestStreak: 2 }),
		);
		expect(twice["wet-hands"]).toEqual({
			bestAccuracy: 80,
			plays: 2,
			bestStreak: 3,
			sections: { "phrase-0": 80 },
		});

		const left = recordPractice(
			twice,
			"wet-hands",
			"phrase-0",
			practiceResult({ accuracy: 75, bestStreak: 5 }),
			"left",
		);
		expect(left["wet-hands"]).toEqual({
			bestAccuracy: 80,
			plays: 3,
			bestStreak: 5,
			sections: { "phrase-0": 80, "phrase-0:left": 75 },
		});
		expect(EMPTY_PROGRESS.sections).toEqual({});
	});
});
