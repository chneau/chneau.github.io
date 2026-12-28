import { describe, expect, test } from "bun:test";
import { fingerHintsForSteps } from "./fingering";
import type { Hand, PracticeStep } from "./pieces";

const stepOf = (notes: readonly (readonly [number, Hand?])[]): PracticeStep => {
	const midis = notes.map(([midi]) => midi);
	return {
		beat: 0,
		duration: 1,
		midis,
		durations: midis.map(() => 1),
		hands: notes.map(([, hand]) => hand ?? "right"),
	};
};

const fingersFor = (
	steps: readonly PracticeStep[],
	hand: Hand = "right",
): number[][] =>
	fingerHintsForSteps(steps).map((hints) =>
		[...hints.values()]
			.filter((hint) => hint.hand === hand)
			.map((hint) => hint.finger),
	);

describe("fingerHintsForSteps", () => {
	test("counts right-hand ascending and descending from thumb 1 to pinky 5", () => {
		const ascending = [60, 62, 64, 65, 67].map((midi) =>
			stepOf([[midi, "right"]]),
		);
		expect(fingersFor(ascending)).toEqual([[1], [2], [3], [4], [5]]);
		const descending = [67, 65, 64, 62, 60].map((midi) =>
			stepOf([[midi, "right"]]),
		);
		expect(fingersFor(descending)).toEqual([[5], [4], [3], [2], [1]]);
	});

	test("counts left-hand ascending from pinky 5 to thumb 1", () => {
		const ascending = [48, 50, 52, 53, 55].map((midi) =>
			stepOf([[midi, "left"]]),
		);
		expect(fingersFor(ascending, "left")).toEqual([[5], [4], [3], [2], [1]]);
		const descending = [55, 53, 52, 50, 48].map((midi) =>
			stepOf([[midi, "left"]]),
		);
		expect(fingersFor(descending, "left")).toEqual([[1], [2], [3], [4], [5]]);
	});

	test("stays in the same five-finger position when notes remain in range", () => {
		const melody = [60, 62, 64, 65, 67, 65, 64, 62, 60].map((midi) =>
			stepOf([[midi, "right"]]),
		);
		expect(fingersFor(melody)).toEqual([
			[1],
			[2],
			[3],
			[4],
			[5],
			[4],
			[3],
			[2],
			[1],
		]);
	});

	test("assigns natural chord fingers for both hands", () => {
		const steps = [
			stepOf([
				[48, "left"],
				[52, "left"],
				[55, "left"],
				[60, "right"],
				[64, "right"],
				[67, "right"],
			]),
		];
		const hints = fingerHintsForSteps(steps)[0];
		expect(hints?.get(48)).toEqual({ finger: 5, hand: "left" });
		expect(hints?.get(52)).toEqual({ finger: 3, hand: "left" });
		expect(hints?.get(55)).toEqual({ finger: 1, hand: "left" });
		expect(hints?.get(60)).toEqual({ finger: 1, hand: "right" });
		expect(hints?.get(64)).toEqual({ finger: 3, hand: "right" });
		expect(hints?.get(67)).toEqual({ finger: 5, hand: "right" });
	});

	test("shifts the hand for notes outside the current window and spreads wide chords", () => {
		const melody = [60, 67, 69].map((midi) => stepOf([[midi, "right"]]));
		expect(fingersFor(melody)).toEqual([[1], [5], [5]]);

		const wide = [
			stepOf([
				[60, "right"],
				[67, "right"],
				[72, "right"],
			]),
		];
		const wideHints = fingerHintsForSteps(wide)[0];
		expect(wideHints?.get(60)).toEqual({ finger: 1, hand: "right" });
		expect(wideHints?.get(67)).toEqual({ finger: 3, hand: "right" });
		expect(wideHints?.get(72)).toEqual({ finger: 5, hand: "right" });
	});

	test("is deterministic for accidentals and empty steps", () => {
		const steps = [
			stepOf([]),
			stepOf([[66, "right"]]),
			stepOf([[73, "right"]]),
			stepOf([]),
		];
		const first = fingerHintsForSteps(steps);
		const second = fingerHintsForSteps(steps);
		expect(second).toEqual(first);
		expect(first[0]?.size).toBe(0);
		expect(first[3]?.size).toBe(0);
		const firstFinger = first[1]?.get(66);
		expect(firstFinger?.hand).toBe("right");
		expect(firstFinger?.finger).toBeGreaterThanOrEqual(1);
		expect(firstFinger?.finger).toBeLessThanOrEqual(5);
		const secondFinger = first[2]?.get(73);
		expect(secondFinger?.hand).toBe("right");
		expect(secondFinger?.finger).toBeGreaterThanOrEqual(1);
		expect(secondFinger?.finger).toBeLessThanOrEqual(5);
	});
});
