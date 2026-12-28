import { describe, expect, test } from "bun:test";
import {
	CUSTOM_SONG_KEY,
	type CustomSong,
	clearCustomSong,
	loadCustomSong,
	notesToText,
	parseMelody,
	saveCustomSong,
} from "./custom-song";
import type { PieceNote } from "./pieces";

const createStorage = (): Storage => {
	const data = new Map<string, string>();
	return {
		get length() {
			return data.size;
		},
		clear: () => {
			data.clear();
		},
		getItem: (key) => data.get(key) ?? null,
		key: (index) => [...data.keys()][index] ?? null,
		removeItem: (key) => {
			data.delete(key);
		},
		setItem: (key, value) => {
			data.set(key, String(value));
		},
	};
};

const throwingStorage = (): Storage => ({
	get length(): number {
		throw new Error("blocked");
	},
	clear: () => {
		throw new Error("blocked");
	},
	getItem: () => {
		throw new Error("blocked");
	},
	key: () => {
		throw new Error("blocked");
	},
	removeItem: () => {
		throw new Error("blocked");
	},
	setItem: () => {
		throw new Error("blocked");
	},
});

const withStorage = (storage: Storage | null, run: () => void) => {
	const existing = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
	if (storage) {
		Object.defineProperty(globalThis, "localStorage", {
			value: storage,
			configurable: true,
		});
	} else {
		Reflect.deleteProperty(globalThis, "localStorage");
	}
	try {
		run();
	} finally {
		if (existing) {
			Object.defineProperty(globalThis, "localStorage", existing);
		} else {
			Reflect.deleteProperty(globalThis, "localStorage");
		}
	}
};

const loadRaw = (raw: string): CustomSong | null => {
	const storage = createStorage();
	storage.setItem(CUSTOM_SONG_KEY, raw);
	let result: CustomSong | null = null;
	withStorage(storage, () => {
		result = loadCustomSong();
	});
	return result;
};

const basePayload = {
	title: "My song",
	bpm: 80,
	beatsPerBar: 4,
	meter: "4/4",
	revision: 2,
	notes: [
		[60, 0, 1, "right"],
		[48, 1, 2, "left"],
	],
};

const payloadWithNotes = (notes: unknown) =>
	JSON.stringify({ ...basePayload, notes });

const expectParseError = (text: string, fragment: string) => {
	const result = parseMelody(text);
	expect(result.ok).toBe(false);
	if (!result.ok) {
		expect(result.error).toContain(fragment);
	}
};

const roundTrip = (notes: readonly PieceNote[]): readonly PieceNote[] => {
	const result = parseMelody(notesToText(notes));
	expect(result.ok).toBe(true);
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result.notes;
};

const withoutHand = (notes: readonly PieceNote[]): readonly PieceNote[] =>
	notes
		.map(({ midi, start, duration }) => ({ midi, start, duration }))
		.sort((left, right) => left.start - right.start || left.midi - right.midi);

describe("parseMelody", () => {
	test("parses notes, holds, rests, durations and bar lines", () => {
		expect(parseMelody("C4 D4 - E4 | R:0.5 G4:1.5")).toEqual({
			ok: true,
			notes: [
				{ midi: 60, start: 0, duration: 1 },
				{ midi: 62, start: 1, duration: 2 },
				{ midi: 64, start: 3, duration: 1 },
				{ midi: 67, start: 4.5, duration: 1.5 },
			],
		});
	});

	test("supports rests with default and explicit durations", () => {
		expect(parseMelody("R C4 0:2 D4")).toEqual({
			ok: true,
			notes: [
				{ midi: 60, start: 1, duration: 1 },
				{ midi: 62, start: 4, duration: 1 },
			],
		});
	});

	test("rejects empty text and malformed tokens", () => {
		expectParseError("", "Paste some notes first");
		expectParseError("H4", 'I don\'t understand "H4"');
		expectParseError("C9", 'I don\'t understand "C9"');
	});

	test("rejects invalid note and rest durations", () => {
		expectParseError("C4:0", "Each note lasts between");
		expectParseError("C4:0.1", "Each note lasts between");
		expectParseError("C4:2000.25", "Each note lasts between");
		expectParseError("R:0.1", "A rest lasts between");
		expectParseError("R:2000.25", "A rest lasts between");
	});

	test("rejects holds without a preceding note or after a rest", () => {
		expectParseError("- C4", 'Hold "-" works right after a note.');
		expectParseError("C4 R - D4", 'Hold "-" works right after a note.');
	});

	test("enforces the note count limit", () => {
		const allowed = Array.from({ length: 400 }, () => "C4").join(" ");
		const rejected = Array.from({ length: 401 }, () => "C4").join(" ");
		expect(parseMelody(allowed).ok).toBe(true);
		expectParseError(rejected, "Keep it under 400 notes.");
	});

	test("enforces the 2000-beat total limit", () => {
		expect(parseMelody("C4:2000").ok).toBe(true);
		expect(parseMelody("R:1999 C4").ok).toBe(true);
		expectParseError("R:1999 C4:2", "Keep the song under 2000 beats.");
		expectParseError("R:1999 C4 -", "Keep the song under 2000 beats.");
		expectParseError("C4:2000 -", "A note can hold at most 2000 beats.");
	});
});

describe("notesToText round-trips", () => {
	test("preserves held notes, rests and multi-bar holds", () => {
		const cases: readonly {
			readonly name: string;
			readonly notes: readonly PieceNote[];
		}[] = [
			{
				name: "held notes",
				notes: [
					{ midi: 60, start: 0, duration: 2 },
					{ midi: 62, start: 2, duration: 3 },
				],
			},
			{
				name: "rests",
				notes: [
					{ midi: 60, start: 0, duration: 1 },
					{ midi: 64, start: 3, duration: 2 },
				],
			},
			{
				name: "multi-bar holds",
				notes: [
					{ midi: 60, start: 0, duration: 6 },
					{ midi: 67, start: 6.5, duration: 1.5 },
				],
			},
			{
				name: "long hold",
				notes: [
					{ midi: 60, start: 0, duration: 9 },
					{ midi: 64, start: 9, duration: 1 },
				],
			},
			{
				name: "long rest",
				notes: [
					{ midi: 60, start: 0, duration: 1 },
					{ midi: 64, start: 12, duration: 1 },
				],
			},
			{
				name: "unsorted notes",
				notes: [
					{ midi: 64, start: 2, duration: 1 },
					{ midi: 60, start: 0, duration: 2 },
				],
			},
		];
		for (const entry of cases) {
			expect(roundTrip(entry.notes), entry.name).toEqual(
				withoutHand(entry.notes),
			);
		}
	});

	test("round-trips left-hand sequences as a single melody line", () => {
		const notes: readonly PieceNote[] = [
			{ midi: 48, start: 0, duration: 1, hand: "left" },
			{ midi: 45, start: 1, duration: 2, hand: "left" },
		];
		expect(notesToText(notes)).toBe("C3 A2:2");
		expect(roundTrip(notes)).toEqual(withoutHand(notes));
	});

	test("extracts the top note of chords without shifting later notes", () => {
		const notes: readonly PieceNote[] = [
			{ midi: 60, start: 0, duration: 1 },
			{ midi: 64, start: 0, duration: 1 },
			{ midi: 67, start: 1, duration: 1 },
		];
		expect(notesToText(notes)).toBe("E4 G4");
		expect(roundTrip(notes)).toEqual([
			{ midi: 64, start: 0, duration: 1 },
			{ midi: 67, start: 1, duration: 1 },
		]);
	});

	test("extracts the top left-hand note from left-hand chords", () => {
		const notes: readonly PieceNote[] = [
			{ midi: 48, start: 0, duration: 1, hand: "left" },
			{ midi: 55, start: 0, duration: 1, hand: "left" },
			{ midi: 60, start: 1, duration: 2, hand: "left" },
		];
		expect(notesToText(notes)).toBe("G3 C4:2");
		expect(roundTrip(notes)).toEqual([
			{ midi: 55, start: 0, duration: 1 },
			{ midi: 60, start: 1, duration: 2 },
		]);
	});

	test("prefers the right hand over left-hand accompaniment", () => {
		const notes: readonly PieceNote[] = [
			{ midi: 72, start: 0, duration: 1, hand: "left" },
			{ midi: 48, start: 0, duration: 1, hand: "right" },
			{ midi: 64, start: 1, duration: 1, hand: "right" },
		];
		expect(notesToText(notes)).toBe("C3 E4");
		expect(roundTrip(notes)).toEqual([
			{ midi: 48, start: 0, duration: 1 },
			{ midi: 64, start: 1, duration: 1 },
		]);
	});

	test("truncates overlapping notes at the next onset", () => {
		const notes: readonly PieceNote[] = [
			{ midi: 60, start: 0, duration: 4 },
			{ midi: 64, start: 1, duration: 1 },
		];
		expect(notesToText(notes)).toBe("C4 E4");
		expect(roundTrip(notes)).toEqual([
			{ midi: 60, start: 0, duration: 1 },
			{ midi: 64, start: 1, duration: 1 },
		]);
	});

	test("returns empty text for no notes and rejects it on parse", () => {
		expect(notesToText([])).toBe("");
		expectParseError(notesToText([]), "Paste some notes first");
	});
});

describe("loadCustomSong", () => {
	test("returns null when localStorage is unavailable", () => {
		withStorage(null, () => {
			expect(loadCustomSong()).toBeNull();
		});
	});

	test("returns null when storage throws", () => {
		withStorage(throwingStorage(), () => {
			expect(loadCustomSong()).toBeNull();
			expect(() =>
				saveCustomSong({
					title: "My song",
					bpm: 80,
					beatsPerBar: 4,
					notes: [{ midi: 60, start: 0, duration: 1 }],
				}),
			).not.toThrow();
			expect(() => clearCustomSong()).not.toThrow();
		});
	});

	test("loads a valid payload and round-trips save and clear", () => {
		expect(loadRaw(JSON.stringify(basePayload))).toEqual({
			title: "My song",
			bpm: 80,
			beatsPerBar: 4,
			meter: "4/4",
			revision: 2,
			notes: [
				{ midi: 60, start: 0, duration: 1, hand: "right" },
				{ midi: 48, start: 1, duration: 2, hand: "left" },
			],
		});
		const storage = createStorage();
		const song: CustomSong = {
			title: "Saved song",
			bpm: 96,
			beatsPerBar: 3,
			meter: "3/4",
			revision: 4,
			notes: [
				{ midi: 60, start: 0, duration: 1 },
				{ midi: 48, start: 1, duration: 2, hand: "left" },
			],
		};
		withStorage(storage, () => {
			saveCustomSong(song);
			expect(loadCustomSong()).toEqual(song);
			clearCustomSong();
			expect(loadCustomSong()).toBeNull();
		});
	});

	test("accepts boundary values for valid fields and beats", () => {
		const valid = loadRaw(
			JSON.stringify({
				title: "x".repeat(200),
				bpm: 40,
				beatsPerBar: 16,
				notes: [
					[0, 0, 0.1],
					[127, 1999, 1],
				],
			}),
		);
		expect(valid).not.toBeNull();
		expect(valid?.title.length).toBe(200);
		const other = loadRaw(
			JSON.stringify({
				title: "Other",
				bpm: 160,
				beatsPerBar: 1,
				notes: [[60, 0, 1]],
			}),
		);
		expect(other).not.toBeNull();
	});

	const corruptPayloads: readonly (readonly [string, string])[] = [
		["invalid json", "{not json"],
		["null root", "null"],
		["array root", "[]"],
		["string root", '"song"'],
		["empty title", JSON.stringify({ ...basePayload, title: "   " })],
		["long title", JSON.stringify({ ...basePayload, title: "x".repeat(201) })],
		["non-string title", JSON.stringify({ ...basePayload, title: 42 })],
		["low bpm", JSON.stringify({ ...basePayload, bpm: 39 })],
		["high bpm", JSON.stringify({ ...basePayload, bpm: 161 })],
		["string bpm", JSON.stringify({ ...basePayload, bpm: "80" })],
		["zero beats per bar", JSON.stringify({ ...basePayload, beatsPerBar: 0 })],
		["high beats per bar", JSON.stringify({ ...basePayload, beatsPerBar: 17 })],
		["string meter", JSON.stringify({ ...basePayload, meter: 4 })],
		["string revision", JSON.stringify({ ...basePayload, revision: "2" })],
		["missing notes", JSON.stringify({ ...basePayload, notes: null })],
		["empty notes", payloadWithNotes([])],
		[
			"too many notes",
			payloadWithNotes(
				Array.from({ length: 1001 }, (_, index) => [60, index * 0.5, 0.5]),
			),
		],
		[
			"one bad note",
			payloadWithNotes([
				[60, 0, 1],
				[60, 0],
			]),
		],
	];

	for (const [name, raw] of corruptPayloads) {
		test(`rejects ${name}`, () => {
			expect(loadRaw(raw)).toBeNull();
		});
	}

	const corruptNotes: readonly (readonly [string, unknown])[] = [
		["negative midi", [-1, 0, 1]],
		["high midi", [128, 0, 1]],
		["fractional midi", [60.5, 0, 1]],
		["string midi", ["60", 0, 1]],
		["negative start", [60, -1, 1]],
		["start over limit", [60, 2001, 1]],
		["zero duration", [60, 0, 0]],
		["negative duration", [60, 0, -1]],
		["duration over limit", [60, 0, 2001]],
		["end beat over limit", [60, 1999.5, 1]],
		["invalid hand", [60, 0, 1, "up"]],
		["null hand", [60, 0, 1, null]],
		["non-array note", { midi: 60, start: 0, duration: 1 }],
	];

	for (const [name, note] of corruptNotes) {
		test(`rejects note with ${name}`, () => {
			expect(loadRaw(payloadWithNotes([note]))).toBeNull();
		});
	}
});
