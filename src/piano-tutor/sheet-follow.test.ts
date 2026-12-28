import { describe, expect, test } from "bun:test";
import type { PracticeStep } from "./pieces";
import {
	autoLoopLabel,
	autoLoopNotice,
	bestFollowScore,
	clampFollowScore,
	clearBestFollowScore,
	clearBestFollowScoresForPiece,
	followAccuracy,
	followPrompt,
	followResumeMessage,
	followSectionOptionLabel,
	hasAnyFollowBest,
	initialSheetFollow,
	parseBestFollowScores,
	recordBestFollowScore,
	updateLoopScore,
} from "./sheet-follow";

const step: PracticeStep = {
	beat: 0,
	duration: 1,
	midis: [60],
	durations: [1],
	hands: ["right"],
};

const doneState = { ...initialSheetFollow(), cursor: 1 };

describe("followPrompt", () => {
	test("keeps whole-sheet completion wording", () => {
		expect(followPrompt(doneState, [step])).toBe(
			"Whole sheet done — you played every note!",
		);
		expect(followPrompt(doneState, [step], "right")).toBe(
			"Right hand done — you played every note in it!",
		);
		expect(followPrompt(doneState, [step], "left")).toBe(
			"Left hand done — you played every note in it!",
		);
	});

	test("uses section completion wording for section scope", () => {
		expect(followPrompt(doneState, [step], "both", "section")).toBe(
			"Section done — you played every note in it!",
		);
		expect(followPrompt(doneState, [step], "right", "section")).toBe(
			"Right hand section done — you played every note in it!",
		);
		expect(followPrompt(doneState, [step], "left", "section")).toBe(
			"Left hand section done — you played every note in it!",
		);
	});

	test("builds a brief resume announcement for restored follow state", () => {
		const step0 = step;
		const step1: PracticeStep = { ...step, beat: 1, midis: [62] };
		const steps = [step0, step1];
		expect(
			followResumeMessage(false, { ...initialSheetFollow(), cursor: 1 }, steps),
		).toBeNull();
		expect(followResumeMessage(true, initialSheetFollow(), steps)).toBeNull();
		expect(
			followResumeMessage(true, { ...initialSheetFollow(), cursor: 1 }, steps),
		).toBe("Resumed at note 2 of 2.");
		expect(
			followResumeMessage(
				true,
				{ ...initialSheetFollow(), partial: [60] },
				steps,
			),
		).toBe("Resumed at note 1 of 2.");
		expect(
			followResumeMessage(
				true,
				{ ...initialSheetFollow(), cursor: 2 },
				steps,
				"section",
			),
		).toBe("Resumed at the end of this section.");
		expect(
			followResumeMessage(true, { ...initialSheetFollow(), cursor: 2 }, steps),
		).toBe("Resumed at the end of the whole sheet.");
		expect(
			followResumeMessage(true, { ...initialSheetFollow(), cursor: 1 }, []),
		).toBeNull();
	});

	test("announces the completed loop and next loop number", () => {
		expect(autoLoopNotice(1)).toBe("Loop 1 done — starting loop 2…");
		expect(autoLoopNotice(4)).toBe("Loop 4 done — starting loop 5…");
	});

	test("rounds loop accuracy from completed steps and wrong presses", () => {
		expect(followAccuracy(10, 0)).toBe(100);
		expect(followAccuracy(10, 1)).toBe(91);
		expect(followAccuracy(10, 2)).toBe(83);
		expect(followAccuracy(10, 5)).toBe(67);
		expect(followAccuracy(1, 1)).toBe(50);
		expect(followAccuracy(0, 0)).toBe(100);
		expect(followAccuracy(0, 3)).toBe(0);
		expect(followAccuracy(-2, 1)).toBe(0);
	});

	test("tracks the last and best scores across loops", () => {
		const first = updateLoopScore(null, 10, 2);
		expect(first).toEqual({ last: 83, best: 83 });
		const improved = updateLoopScore(first, 10, 0);
		expect(improved).toEqual({ last: 100, best: 100 });
		const dropped = updateLoopScore(improved, 10, 2);
		expect(dropped).toEqual({ last: 83, best: 100 });
	});

	test("formats a compact auto-loop label with accuracy", () => {
		expect(autoLoopLabel(1, null)).toBe("Loop 1");
		expect(autoLoopLabel(1, { last: 100, best: 100 })).toBe(
			"Loop 1 · Best 100%",
		);
		expect(autoLoopLabel(2, { last: 92, best: 96 })).toBe(
			"Loop 2 · Last 92% · Best 96%",
		);
		expect(autoLoopLabel(1, null, 96)).toBe("Loop 1 · Best 96%");
		expect(autoLoopLabel(2, { last: 92, best: 96 }, 96, true)).toBe(
			"Loop 2 · New best 96%",
		);
	});

	test("adds persisted bests to section picker labels", () => {
		expect(followSectionOptionLabel("Bars 1–4", null)).toBe("Bars 1–4");
		expect(followSectionOptionLabel("Bars 1–4", 96)).toBe(
			"Bars 1–4 · Best 96%",
		);
		expect(followSectionOptionLabel("Bars 5–8", 150)).toBe(
			"Bars 5–8 · Best 100%",
		);
		expect(followSectionOptionLabel("Bars 5–8", 92.6)).toBe(
			"Bars 5–8 · Best 93%",
		);
		expect(followSectionOptionLabel("Bars 1–4 · 88%", 96)).toBe(
			"Bars 1–4 · 88% · Best 96%",
		);
		expect(followSectionOptionLabel("✓ Bars 1–4", 96)).toBe(
			"✓ Bars 1–4 · Best 96%",
		);
	});
	test("detects stored auto-loop bests for visible ranges and current hand", () => {
		const scores = {
			"wet-hands:phrase-0:both": 90,
			"wet-hands:phrase-1:right": 80,
		};
		const ranges = [{ key: "phrase-0" }, { key: "phrase-1" }, { key: "all" }];
		expect(hasAnyFollowBest(scores, "wet-hands", ranges, "both")).toBe(true);
		expect(
			hasAnyFollowBest(scores, "wet-hands", [{ key: "phrase-1" }], "both"),
		).toBe(false);
		expect(hasAnyFollowBest(scores, "wet-hands", ranges, "right")).toBe(true);
		expect(
			hasAnyFollowBest(scores, "wet-hands", [{ key: "phrase-0" }], "right"),
		).toBe(false);
		expect(hasAnyFollowBest(scores, "canon-in-d", ranges, "both")).toBe(false);
		expect(hasAnyFollowBest({}, "wet-hands", ranges, "both")).toBe(false);
		expect(hasAnyFollowBest(scores, "wet-hands", [], "both")).toBe(false);
	});

	test("parses persisted best scores safely and clamps values", () => {
		expect(parseBestFollowScores("not json")).toEqual({});
		expect(parseBestFollowScores("null")).toEqual({});
		expect(parseBestFollowScores("[]")).toEqual({});
		expect(parseBestFollowScores("42")).toEqual({});
		const parsed = parseBestFollowScores(
			JSON.stringify({
				"wet-hands:phrase-0:both": 150,
				"wet-hands:phrase-1:right": -12,
				"wet-hands:phrase-1:left": 92.6,
				"wet-hands:phrase-2:both": "88",
				"wet-hands:phrase-2:right": null,
				bad: 80,
				"wet-hands::both": 80,
				"wet-hands:phrase-2:sideways": 80,
				"wet-hands:phrase-2:both:extra": 80,
			}),
		);
		expect(parsed).toEqual({
			"wet-hands:phrase-0:both": 100,
			"wet-hands:phrase-1:right": 0,
			"wet-hands:phrase-1:left": 93,
		});
		expect(clampFollowScore(150)).toBe(100);
		expect(clampFollowScore(-5)).toBe(0);
		expect(clampFollowScore(92.5)).toBe(93);
		expect(clampFollowScore(Number.NaN)).toBe(0);
		expect(clampFollowScore(Number.POSITIVE_INFINITY)).toBe(0);
	});

	test("updates best scores only when a loop beats the stored best", () => {
		const first = recordBestFollowScore(
			{},
			"wet-hands",
			"phrase-0",
			"both",
			92,
		);
		expect(first).toEqual({
			scores: { "wet-hands:phrase-0:both": 92 },
			best: 92,
			previous: null,
			improved: true,
		});
		const lower = recordBestFollowScore(
			first.scores,
			"wet-hands",
			"phrase-0",
			"both",
			80,
		);
		expect(lower).toEqual({
			scores: first.scores,
			best: 92,
			previous: 92,
			improved: false,
		});
		expect(lower.scores).toBe(first.scores);
		const tied = recordBestFollowScore(
			first.scores,
			"wet-hands",
			"phrase-0",
			"both",
			92,
		);
		expect(tied.improved).toBe(false);
		const higher = recordBestFollowScore(
			first.scores,
			"wet-hands",
			"phrase-0",
			"both",
			100,
		);
		expect(higher.improved).toBe(true);
		expect(higher.best).toBe(100);
		expect(higher.previous).toBe(92);
		expect(higher.scores["wet-hands:phrase-0:both"]).toBe(100);
		const clamped = recordBestFollowScore(
			{},
			"wet-hands",
			"phrase-1",
			"left",
			150,
		);
		expect(clamped.best).toBe(100);
		expect(bestFollowScore(first.scores, "wet-hands", "phrase-0", "both")).toBe(
			92,
		);
		expect(
			bestFollowScore(first.scores, "wet-hands", "phrase-0", "right"),
		).toBeNull();
		expect(
			recordBestFollowScore(first.scores, "wet-hands", "phrase-0", "right", 60)
				.scores,
		).toEqual({
			"wet-hands:phrase-0:both": 92,
			"wet-hands:phrase-0:right": 60,
		});
	});

	test("clears one piece/section/hand best only", () => {
		const scores = {
			"wet-hands:phrase-0:both": 90,
			"wet-hands:phrase-0:right": 80,
			"wet-hands:phrase-1:both": 75,
			"canon-in-d:phrase-0:both": 70,
		};
		const cleared = clearBestFollowScore(
			scores,
			"wet-hands",
			"phrase-0",
			"both",
		);
		expect(cleared).toEqual({
			"wet-hands:phrase-0:right": 80,
			"wet-hands:phrase-1:both": 75,
			"canon-in-d:phrase-0:both": 70,
		});
		expect(scores["wet-hands:phrase-0:both"]).toBe(90);
		expect(clearBestFollowScore(scores, "wet-hands", "phrase-2", "both")).toBe(
			scores,
		);
		expect(clearBestFollowScore(scores, "wet-hands", "phrase-0", "left")).toBe(
			scores,
		);
	});

	test("clears best scores for one piece only", () => {
		const scores = {
			"wet-hands:phrase-0:both": 92,
			"wet-hands:phrase-1:right": 80,
			"canon-in-d:phrase-0:both": 70,
		};
		expect(clearBestFollowScoresForPiece(scores, "wet-hands")).toEqual({
			"canon-in-d:phrase-0:both": 70,
		});
		expect(clearBestFollowScoresForPiece(scores, "other")).toBe(scores);
	});

	test("prompts the next note with section step counts", () => {
		const steps = [
			step,
			{ ...step, beat: 1, midis: [62], durations: [1] },
			{ ...step, beat: 2, midis: [64], durations: [1] },
		];
		expect(followPrompt(initialSheetFollow(), steps, "both", "section")).toBe(
			"Play C4 — note 1 of 3.",
		);
		expect(
			followPrompt(
				{ ...initialSheetFollow(), cursor: 1 },
				steps,
				"both",
				"section",
			),
		).toBe("Play D4 — note 2 of 3.");
	});
});
