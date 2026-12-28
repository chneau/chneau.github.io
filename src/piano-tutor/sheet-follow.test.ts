import { describe, expect, test } from "bun:test";
import type { PracticeStep } from "./pieces";
import {
	autoLoopLabel,
	autoLoopNotice,
	followAccuracy,
	followPrompt,
	initialSheetFollow,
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
