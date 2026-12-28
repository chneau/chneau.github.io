import { describe, expect, test } from "bun:test";
import {
	CHORD_OPTIONS,
	checkTheoryAnswer,
	EMPTY_THEORY_STATS,
	generateTheoryQuestion,
	INTERVAL_OPTIONS,
	recordTheoryAnswer,
	theoryOptionsFor,
} from "./ear-theory";

const sequence = (values: readonly number[]): (() => number) => {
	let index = 0;
	return () => {
		const value = values[index] ?? 0;
		index += 1;
		return value;
	};
};

describe("ear theory options and generation", () => {
	test("defines the core intervals and major/minor chords", () => {
		expect(
			INTERVAL_OPTIONS.map((option) => [option.id, option.semitones]),
		).toEqual([
			["third", 4],
			["fourth", 5],
			["fifth", 7],
			["octave", 12],
		]);
		expect(INTERVAL_OPTIONS.map((option) => option.label)).toEqual([
			"Major 3rd",
			"Perfect 4th",
			"Perfect 5th",
			"Octave",
		]);
		expect(
			CHORD_OPTIONS.map((option) => [option.id, option.intervals]),
		).toEqual([
			["major", [0, 4, 7]],
			["minor", [0, 3, 7]],
		]);
		expect(theoryOptionsFor("interval")).toEqual(INTERVAL_OPTIONS);
		expect(theoryOptionsFor("chord")).toEqual(CHORD_OPTIONS);
	});

	test("generates interval questions with root, interval notes and labels", () => {
		const third = generateTheoryQuestion("interval", sequence([0, 0]));
		expect(third).toEqual({
			mode: "interval",
			id: "third",
			label: "Major 3rd",
			rootMidi: 60,
			midis: [60, 64],
			intervals: [0, 4],
		});
		const fifth = generateTheoryQuestion("interval", sequence([0.5, 0.5]));
		expect(fifth.id).toBe("fifth");
		expect(fifth.rootMidi).toBe(66);
		expect(fifth.midis).toEqual([66, 73]);
		const octave = generateTheoryQuestion("interval", sequence([1, 1]));
		expect(octave.id).toBe("octave");
		expect(octave.rootMidi).toBe(71);
		expect(octave.midis).toEqual([71, 83]);
	});

	test("generates major and minor chords with clamped random values", () => {
		const major = generateTheoryQuestion("chord", sequence([0.2, 0.2]));
		expect(major.id).toBe("major");
		expect(major.label).toBe("Major");
		expect(major.rootMidi).toBe(62);
		expect(major.midis).toEqual([62, 66, 69]);
		const minor = generateTheoryQuestion("chord", sequence([0.99, 0.99]));
		expect(minor.id).toBe("minor");
		expect(minor.label).toBe("Minor");
		expect(minor.rootMidi).toBe(71);
		expect(minor.midis).toEqual([71, 74, 78]);
		const clampedLow = generateTheoryQuestion("interval", sequence([-2, -2]));
		expect(clampedLow.rootMidi).toBe(60);
		expect(clampedLow.id).toBe("third");
		const clampedHigh = generateTheoryQuestion("chord", sequence([5, 5]));
		expect(clampedHigh.rootMidi).toBe(71);
		expect(clampedHigh.id).toBe("minor");
	});
});

describe("ear theory answer checking and stats", () => {
	test("accepts only the matching option for the active question", () => {
		const interval = generateTheoryQuestion("interval", sequence([0.5, 0.25]));
		expect(checkTheoryAnswer(interval, "fourth")).toBe(true);
		expect(checkTheoryAnswer(interval, "third")).toBe(false);
		expect(checkTheoryAnswer(interval, "major")).toBe(false);

		const chord = generateTheoryQuestion("chord", sequence([0.5, 0.1]));
		expect(checkTheoryAnswer(chord, "major")).toBe(true);
		expect(checkTheoryAnswer(chord, "minor")).toBe(false);
		expect(checkTheoryAnswer(chord, "monkey")).toBe(false);
	});

	test("tracks score, streak and best streak across answers", () => {
		const one = recordTheoryAnswer(EMPTY_THEORY_STATS, true);
		expect(one).toEqual({ answered: 1, correct: 1, streak: 1, best: 1 });
		const two = recordTheoryAnswer(one, true);
		expect(two).toEqual({ answered: 2, correct: 2, streak: 2, best: 2 });
		const miss = recordTheoryAnswer(two, false);
		expect(miss).toEqual({ answered: 3, correct: 2, streak: 0, best: 2 });
		const again = recordTheoryAnswer(miss, true);
		expect(again).toEqual({ answered: 4, correct: 3, streak: 1, best: 2 });
		expect(EMPTY_THEORY_STATS).toEqual({
			answered: 0,
			correct: 0,
			streak: 0,
			best: 0,
		});
	});
});
