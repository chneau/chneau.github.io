import { describe, expect, test } from "bun:test";
import { groupSteps, pitchClass } from "./pieces";
import {
	generateSightExercise,
	initialSightRun,
	pressSightNote,
	SIGHT_DIFFICULTIES,
	sightAccuracy,
	totalSightNotes,
} from "./sight-reading";

const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]);
const SEEDS = [0, 1, 2, 7, 42, 1337, 99999, 4294967295] as const;
const EXPECTED_BARS = {
	beginner: 2,
	easy: 3,
	intermediate: 4,
} as const;

const notesForHand = (
	notes: readonly {
		readonly midi: number;
		readonly hand?: "left" | "right";
		readonly start: number;
		readonly duration: number;
	}[],
	hand: "left" | "right",
) => notes.filter((note) => note.hand === hand);

describe("sight-reading exercise generation", () => {
	test("offers three difficulty levels", () => {
		expect(SIGHT_DIFFICULTIES.map((entry) => entry.value)).toEqual([
			"beginner",
			"easy",
			"intermediate",
		]);
	});

	for (const difficulty of ["beginner", "easy", "intermediate"] as const) {
		test(`keeps ${difficulty} exercises valid across seeds`, () => {
			for (const seed of SEEDS) {
				const exercise = generateSightExercise(difficulty, seed);
				const { piece } = exercise;
				expect(exercise.difficulty).toBe(difficulty);
				expect(exercise.seed).toBe(seed >>> 0);
				expect(piece.id).toBe(`sight-${difficulty}-${seed >>> 0}`);
				expect(piece.bars).toBe(EXPECTED_BARS[difficulty]);
				expect(piece.bars).toBeGreaterThanOrEqual(2);
				expect(piece.bars).toBeLessThanOrEqual(4);
				expect(piece.beatsPerBar).toBe(4);
				expect(piece.meter).toBe("4/4");
				expect(piece.bpm).toBeGreaterThan(0);
				expect(piece.notes.length).toBeGreaterThan(0);

				const midis = piece.notes.map((note) => note.midi);
				expect(piece.range).toEqual([Math.min(...midis), Math.max(...midis)]);
				const totalBeats = piece.bars * piece.beatsPerBar;
				for (const note of piece.notes) {
					expect(Number.isInteger(note.midi)).toBe(true);
					expect(note.midi).toBeGreaterThanOrEqual(0);
					expect(note.midi).toBeLessThanOrEqual(127);
					expect(note.start).toBeGreaterThanOrEqual(0);
					expect(note.start).toBeLessThan(totalBeats);
					expect(note.duration).toBeGreaterThan(0);
					expect(note.start + note.duration).toBeLessThanOrEqual(
						totalBeats + 1e-6,
					);
				}

				for (const hand of ["left", "right"] as const) {
					const handNotes = notesForHand(piece.notes, hand);
					if (handNotes.length === 0) continue;
					const sorted = [...handNotes].sort(
						(left, right) => left.start - right.start,
					);
					for (let index = 1; index < sorted.length; index += 1) {
						const previous = sorted[index - 1];
						const current = sorted[index];
						if (!previous || !current) continue;
						expect(current.start).toBeGreaterThanOrEqual(
							previous.start + previous.duration - 1e-6,
						);
					}
					for (let bar = 0; bar < piece.bars; bar += 1) {
						const barStart = bar * piece.beatsPerBar;
						const barEnd = barStart + piece.beatsPerBar;
						const filled = handNotes
							.filter(
								(note) =>
									note.start >= barStart - 1e-6 && note.start < barEnd - 1e-6,
							)
							.reduce((total, note) => total + note.duration, 0);
						expect(filled).toBeCloseTo(piece.beatsPerBar, 6);
					}
				}
			}
		});
	}

	test("beginner exercises are stepwise C-position melodies", () => {
		for (const seed of SEEDS) {
			const { piece } = generateSightExercise("beginner", seed);
			expect(piece.notes.every((note) => note.hand === "right")).toBe(true);
			expect(
				piece.notes.every((note) => note.midi >= 60 && note.midi <= 67),
			).toBe(true);
			expect(
				piece.notes.every((note) =>
					WHITE_PITCH_CLASSES.has(pitchClass(note.midi)),
				),
			).toBe(true);
			expect(
				piece.notes.every((note) => note.duration === 1 || note.duration === 2),
			).toBe(true);
			const sorted = [...piece.notes].sort(
				(left, right) => left.start - right.start,
			);
			expect(sorted[0]?.midi).toBe(60);
			for (let index = 1; index < sorted.length; index += 1) {
				const previous = sorted[index - 1];
				const current = sorted[index];
				if (!previous || !current) continue;
				expect(Math.abs(current.midi - previous.midi)).toBeLessThanOrEqual(2);
			}
		}
	});

	test("easy exercises use a wider treble range with eighth notes", () => {
		for (const seed of SEEDS) {
			const { piece } = generateSightExercise("easy", seed);
			expect(piece.notes.every((note) => note.hand === "right")).toBe(true);
			expect(
				piece.notes.every((note) => note.midi >= 60 && note.midi <= 77),
			).toBe(true);
			expect(
				piece.notes.every((note) =>
					WHITE_PITCH_CLASSES.has(pitchClass(note.midi)),
				),
			).toBe(true);
			expect(
				piece.notes.every((note) => [0.5, 1, 2].includes(note.duration)),
			).toBe(true);
			expect(piece.notes.some((note) => note.duration === 0.5)).toBe(true);
		}
	});

	test("intermediate exercises split hands and include leaps and accidentals", () => {
		for (const seed of SEEDS) {
			const { piece } = generateSightExercise("intermediate", seed);
			const left = notesForHand(piece.notes, "left");
			const right = notesForHand(piece.notes, "right");
			expect(left.length).toBe(piece.bars);
			expect(right.length).toBeGreaterThan(left.length);
			expect(
				left.every(
					(note) =>
						note.hand === "left" &&
						note.midi >= 48 &&
						note.midi <= 57 &&
						note.duration === 4,
				),
			).toBe(true);
			expect(
				right.every(
					(note) => note.hand === "right" && note.midi >= 60 && note.midi <= 77,
				),
			).toBe(true);
			expect(
				right.some((note) => !WHITE_PITCH_CLASSES.has(pitchClass(note.midi))),
			).toBe(true);
			const sorted = [...right].sort(
				(leftNote, rightNote) => leftNote.start - rightNote.start,
			);
			expect(
				sorted.some((note, index) => {
					const previous = sorted[index - 1];
					return (
						previous !== undefined && Math.abs(note.midi - previous.midi) >= 5
					);
				}),
			).toBe(true);
		}
	});

	test("is reproducible from its seed", () => {
		for (const difficulty of ["beginner", "easy", "intermediate"] as const) {
			const first = generateSightExercise(difficulty, 2026);
			const second = generateSightExercise(difficulty, 2026);
			expect(second).toEqual(first);
			const other = generateSightExercise(difficulty, 2027);
			expect(other.piece.id).not.toBe(first.piece.id);
			expect(other.piece.notes).not.toEqual(first.piece.notes);
		}
	});
});

describe("sight-reading note grading", () => {
	test("counts hits, wrong notes and accuracy", () => {
		const { piece } = generateSightExercise("beginner", 1);
		const steps = groupSteps(piece.notes);
		const total = totalSightNotes(steps);
		expect(total).toBeGreaterThan(0);
		expect(sightAccuracy(initialSightRun())).toBe(0);

		let run = initialSightRun();
		const wrong = pressSightNote(run, steps, 127);
		expect(wrong.verdict).toBe("wrong");
		expect(wrong.run.wrong).toBe(1);
		expect(wrong.run.hits).toBe(0);
		run = wrong.run;

		const first = steps[0];
		expect(first).toBeDefined();
		if (!first) return;
		const hit = pressSightNote(run, steps, first.midis[0] ?? 60);
		expect(hit.verdict).toBe("hit");
		expect(hit.run.hits).toBe(1);
		expect(hit.run.stepIndex).toBe(1);
		expect(sightAccuracy(hit.run)).toBe(50);
	});

	test("requires every note of a chord step and completes at the end", () => {
		const { piece } = generateSightExercise("intermediate", 1);
		const steps = groupSteps(piece.notes);
		const firstStep = steps[0];
		expect(firstStep).toBeDefined();
		if (!firstStep) return;
		expect(firstStep.midis.length).toBeGreaterThan(1);

		const firstMidi = firstStep.midis[0] ?? 60;
		const secondMidi = firstStep.midis[1] ?? 61;
		const first = pressSightNote(initialSightRun(), steps, firstMidi);
		expect(first.verdict).toBe("hit");
		expect(first.run.stepIndex).toBe(0);
		expect(first.run.matched).toEqual([firstMidi]);

		const repeat = pressSightNote(first.run, steps, firstMidi);
		expect(repeat.verdict).toBe("ignored");
		expect(repeat.run.hits).toBe(1);

		const second = pressSightNote(first.run, steps, secondMidi);
		expect(second.verdict).toBe("hit");
		expect(second.run.stepIndex).toBe(1);
		expect(second.run.matched).toEqual([]);

		let run = second.run;
		for (let index = 1; index < steps.length; index += 1) {
			for (const midi of steps[index]?.midis ?? []) {
				const result = pressSightNote(run, steps, midi);
				expect(result.verdict).toBe("hit");
				run = result.run;
			}
		}
		expect(run.status).toBe("done");
		expect(run.hits).toBe(totalSightNotes(steps));
		const afterDone = pressSightNote(run, steps, 60);
		expect(afterDone.verdict).toBe("ignored");
		expect(afterDone.run).toBe(run);
	});
});
