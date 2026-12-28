import { describe, expect, test } from "bun:test";
import type { PracticeStep } from "./pieces";
import {
	autoLoopNotice,
	followPrompt,
	initialSheetFollow,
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
