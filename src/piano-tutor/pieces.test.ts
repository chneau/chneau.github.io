import { describe, expect, test } from "bun:test";
import { handIntroHint, PIECES, phrasesOf, rangesOf } from "./pieces";

const pieceById = (id: string) => {
	const piece = PIECES.find((entry) => entry.id === id);
	if (!piece) {
		throw new Error(`Missing catalog piece: ${id}`);
	}
	return piece;
};

describe("pieces catalog", () => {
	test("has 26 songs with unique ids", () => {
		expect(PIECES).toHaveLength(26);
		const ids = PIECES.map((piece) => piece.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	for (const piece of PIECES) {
		test(`catalog invariants: ${piece.id}`, () => {
			expect(piece.notes.length).toBeGreaterThan(0);
			expect(Number.isFinite(piece.bpm)).toBe(true);
			expect(piece.bpm).toBeGreaterThan(0);
			expect(Number.isInteger(piece.bars)).toBe(true);
			expect(piece.bars).toBeGreaterThan(0);
			expect(Number.isFinite(piece.beatsPerBar)).toBe(true);
			expect(piece.beatsPerBar).toBeGreaterThan(0);
			const midis = piece.notes.map((note) => note.midi);
			expect(piece.range).toEqual([Math.min(...midis), Math.max(...midis)]);
		});
	}
});

describe("mergeLastBarIntoPhrase", () => {
	for (const id of ["amazing-grace", "greensleeves"]) {
		test(`merges the final 17th bar into the last phrase: ${id}`, () => {
			const piece = pieceById(id);
			expect(piece.mergeLastBarIntoPhrase).toBe(true);
			expect(phrasesOf(piece)).toHaveLength(4);
			expect(phrasesOf(piece).map((entry) => entry.label)).toEqual([
				"Bars 1–4",
				"Bars 5–8",
				"Bars 9–12",
				"Bars 13–17",
			]);
			expect(phrasesOf(piece)[3]?.endBar).toBe(piece.bars);
		});
	}

	test("keeps Canon in D's final bar as its own phrase", () => {
		const piece = pieceById("canon-in-d");
		expect(piece.mergeLastBarIntoPhrase).not.toBe(true);
		expect(phrasesOf(piece).map((entry) => entry.label)).toEqual([
			"Bars 1–4",
			"Bars 5–8",
			"Bars 9–12",
			"Bars 13–16",
			"Bar 17",
		]);
	});
});

describe("handIntroHint", () => {
	for (const id of ["gymnopedie-no-1", "canon-in-d"]) {
		test(`reports the left-hand intro for the right hand: ${id}`, () => {
			const piece = pieceById(id);
			const ranges = rangesOf(piece);
			expect(handIntroHint(piece, ranges, "right")).toBe(
				"Bars 1–4: left hand only — the melody enters at bar 5.",
			);
			expect(handIntroHint(piece, ranges, "left")).toBeNull();
			expect(handIntroHint(piece, ranges, "both")).toBeNull();
		});
	}
});
