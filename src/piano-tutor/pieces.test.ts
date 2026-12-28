import { describe, expect, test } from "bun:test";
import {
	barRangeFor,
	barRangeForKey,
	barRangeKey,
	clampBarRange,
	handIntroHint,
	isBarRangeKey,
	PIECES,
	parseBarRangeKey,
	phrasesOf,
	rangeForKey,
	rangesOf,
} from "./pieces";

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

describe("custom A-B bar ranges", () => {
	test("clamps and orders bar bounds into a valid span", () => {
		expect(clampBarRange(16, 6, 9)).toEqual({ startBar: 6, endBar: 9 });
		expect(clampBarRange(16, 9, 6)).toEqual({ startBar: 6, endBar: 9 });
		expect(clampBarRange(16, 0, 99)).toEqual({ startBar: 1, endBar: 16 });
		expect(clampBarRange(16, -4, -1)).toEqual({ startBar: 1, endBar: 1 });
		expect(clampBarRange(16, 3.4, 5.6)).toEqual({ startBar: 3, endBar: 6 });
		expect(clampBarRange(16, Number.NaN, Number.POSITIVE_INFINITY)).toEqual({
			startBar: 1,
			endBar: 16,
		});
		expect(clampBarRange(0, 4, 2)).toEqual({ startBar: 1, endBar: 1 });
	});

	test("encodes and parses custom bar range keys", () => {
		expect(barRangeKey(3, 3)).toBe("bars-3-3");
		expect(barRangeKey(6, 9)).toBe("bars-6-9");
		expect(isBarRangeKey("bars-6-9")).toBe(true);
		expect(isBarRangeKey("phrase-0")).toBe(false);
		expect(isBarRangeKey("bars-x-9")).toBe(false);
		expect(parseBarRangeKey("bars-6-9")).toEqual({
			startBar: 6,
			endBar: 9,
		});
		expect(parseBarRangeKey("bars-9-6")).toEqual({ startBar: 9, endBar: 6 });
		expect(parseBarRangeKey("phrase-0")).toBeNull();
		expect(parseBarRangeKey("bars-3")).toBeNull();
		expect(parseBarRangeKey("bars-3-3-3")).toBeNull();
	});

	test("builds labelled custom ranges with beat bounds", () => {
		const piece = pieceById("twinkle-twinkle");
		const single = barRangeFor(piece, 3, 3);
		expect(single).toEqual({
			key: "bars-3-3",
			label: "Bar 3",
			shortLabel: "3–3",
			startBar: 3,
			endBar: 3,
			startBeat: 2 * piece.beatsPerBar,
			endBeat: 3 * piece.beatsPerBar,
		});
		const span = barRangeFor(piece, 6, 9);
		expect(span.key).toBe("bars-6-9");
		expect(span.label).toBe("Bars 6–9");
		expect(span.startBeat).toBe(5 * piece.beatsPerBar);
		expect(span.endBeat).toBe(9 * piece.beatsPerBar);
		expect(barRangeFor(piece, 99, 100).key).toBe(
			`bars-${piece.bars}-${piece.bars}`,
		);
	});

	test("resolves custom keys with clamping and standard keys unchanged", () => {
		const piece = pieceById("twinkle-twinkle");
		expect(barRangeForKey(piece, "bars-6-9")?.label).toBe("Bars 6–9");
		expect(barRangeForKey(piece, "bars-99-100")?.key).toBe(
			`bars-${piece.bars}-${piece.bars}`,
		);
		expect(barRangeForKey(piece, "bars-9-6")?.key).toBe("bars-6-9");
		expect(barRangeForKey(piece, "phrase-0")).toBeUndefined();
		expect(rangeForKey(piece, "phrase-0")?.label).toBe("Bars 1–4");
		expect(rangeForKey(piece, "bars-3-3")?.label).toBe("Bar 3");
		expect(rangeForKey(piece, "missing")).toBeUndefined();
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
