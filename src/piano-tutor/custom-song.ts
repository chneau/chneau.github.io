import { octaveOf, type Piece, type PieceNote, pitchLetter } from "./pieces";

export type CustomSong = {
	readonly title: string;
	readonly bpm: number;
	readonly beatsPerBar: number;
	readonly meter?: string;
	readonly revision?: number;
	readonly notes: readonly PieceNote[];
};

export type MelodyParseResult =
	| { readonly ok: true; readonly notes: readonly PieceNote[] }
	| { readonly ok: false; readonly error: string };

export const CUSTOM_SONG_KEY = "piano-tutor:custom-song";
export const CUSTOM_PIECE_ID = "custom";
export const MELODY_EXAMPLE =
	"E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2";

const LETTER_SEMITONES: Record<string, number> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
};

const MAX_NOTES = 400;
const MAX_TOTAL_BEATS = 2000;
const MAX_DURATION = MAX_TOTAL_BEATS;
const MIN_DURATION = 0.25;
const TOKEN_PATTERN = /^([A-Ga-g])([#b♯♭]?)([0-9]?)(?::([0-9.]+))?$/;
const REST_PATTERN = /^(?:R|r|rest|0)(?::([0-9.]+))?$/;
const QUANTUM = 0.25;

const parseDuration = (raw: string | undefined): number | null => {
	if (raw === undefined) return 1;
	const value = Number(raw);
	if (!Number.isFinite(value) || value < MIN_DURATION || value > MAX_DURATION) {
		return null;
	}
	return Math.round(value * 4) / 4;
};

const parsePitch = (token: string): number | null => {
	const match = TOKEN_PATTERN.exec(token);
	if (!match) return null;
	const letter = (match[1] ?? "").toUpperCase();
	const accidental = match[2] ?? "";
	const octave =
		match[3] === undefined || match[3] === "" ? 4 : Number(match[3]);
	const semitone = LETTER_SEMITONES[letter];
	if (semitone === undefined) return null;
	const shift =
		accidental === "#" || accidental === "♯"
			? 1
			: accidental === "b" || accidental === "♭"
				? -1
				: 0;
	const midi = (octave + 1) * 12 + semitone + shift;
	if (midi < 21 || midi > 108) return null;
	return midi;
};

const normalizeTokens = (text: string): string[] =>
	text
		.replace(/[,;]/g, " ")
		.replace(/\|/g, " | ")
		.trim()
		.split(/\s+/)
		.filter((token) => token.length > 0);

const tokenError = (token: string): MelodyParseResult => ({
	ok: false,
	error: `I don't understand "${token}". Use notes like C4, F#4 or Bb3, R for a rest, - to hold the note before, and | for a bar line.`,
});

type Draft = {
	readonly midi: number;
	start: number;
	duration: number;
};

const applyHold = (
	draft: Draft[],
	cursor: { beat: number },
): MelodyParseResult | null => {
	const last = draft[draft.length - 1];
	if (!last) {
		return { ok: false, error: 'Hold "-" works right after a note.' };
	}
	if (last.duration + 1 > MAX_DURATION) {
		return {
			ok: false,
			error: `A note can hold at most ${MAX_DURATION} beats.`,
		};
	}
	last.duration += 1;
	cursor.beat += 1;
	if (cursor.beat > MAX_TOTAL_BEATS) {
		return {
			ok: false,
			error: `Keep the song under ${MAX_TOTAL_BEATS} beats.`,
		};
	}
	return null;
};

const applyPitch = (
	token: string,
	draft: Draft[],
	cursor: { beat: number },
): MelodyParseResult | null => {
	const midi = parsePitch(token);
	if (midi === null) return tokenError(token);
	const match = TOKEN_PATTERN.exec(token);
	const duration = parseDuration(match?.[4]);
	if (duration === null) {
		return {
			ok: false,
			error: `Each note lasts between ${MIN_DURATION} and ${MAX_DURATION} beats (e.g. C4:2).`,
		};
	}
	draft.push({ midi, start: cursor.beat, duration });
	cursor.beat += duration;
	return null;
};

export const parseMelody = (text: string): MelodyParseResult => {
	const tokens = normalizeTokens(text);
	if (tokens.length === 0) {
		return {
			ok: false,
			error: "Paste some notes first, for example: E4 E4 F4 G4.",
		};
	}
	const draft: Draft[] = [];
	const cursor = { beat: 0 };
	let canHold = false;
	for (const token of tokens) {
		if (token === "|") continue;
		if (token === "-") {
			if (!canHold) {
				return { ok: false, error: 'Hold "-" works right after a note.' };
			}
			const error = applyHold(draft, cursor);
			if (error) return error;
			continue;
		}
		const rest = REST_PATTERN.exec(token);
		if (rest) {
			const duration = parseDuration(rest[1] ?? undefined);
			if (duration === null) {
				return {
					ok: false,
					error: `A rest lasts between ${MIN_DURATION} and ${MAX_DURATION} beats (e.g. R:2).`,
				};
			}
			cursor.beat += duration;
			canHold = false;
			if (cursor.beat > MAX_TOTAL_BEATS) {
				return {
					ok: false,
					error: `Keep the song under ${MAX_TOTAL_BEATS} beats.`,
				};
			}
			continue;
		}
		const error = applyPitch(token, draft, cursor);
		if (error) return error;
		canHold = true;
		if (cursor.beat > MAX_TOTAL_BEATS) {
			return {
				ok: false,
				error: `Keep the song under ${MAX_TOTAL_BEATS} beats.`,
			};
		}
		if (draft.length > MAX_NOTES) {
			return { ok: false, error: `Keep it under ${MAX_NOTES} notes.` };
		}
	}
	if (draft.length === 0) {
		return { ok: false, error: "No notes found — add notes like C4, D4, E4." };
	}
	return {
		ok: true,
		notes: draft.map(({ midi, start, duration }) => ({
			midi,
			start,
			duration,
		})),
	};
};

type TextOnset = {
	readonly start: number;
	readonly midi: number;
	readonly duration: number;
	readonly lead: boolean;
};

export const notesToText = (notes: readonly PieceNote[]): string => {
	const onsets = new Map<number, TextOnset>();
	for (const note of notes) {
		const start = Math.max(0, Math.round(note.start / QUANTUM) * QUANTUM);
		const duration = Math.max(
			QUANTUM,
			Math.round(note.duration / QUANTUM) * QUANTUM,
		);
		const key = Math.round(start / QUANTUM);
		const lead = note.hand !== "left";
		const existing = onsets.get(key);
		if (
			!existing ||
			(lead && !existing.lead) ||
			(lead === existing.lead && note.midi > existing.midi)
		) {
			onsets.set(key, { start, midi: note.midi, duration, lead });
		}
	}
	const selected = [...onsets.values()].sort(
		(left, right) => left.start - right.start,
	);
	const parts: string[] = [];
	let cursor = 0;
	selected.forEach((note, index) => {
		const next = selected[index + 1];
		const duration = next
			? Math.min(note.duration, Math.max(QUANTUM, next.start - note.start))
			: note.duration;
		const gap = Math.round((note.start - cursor) / QUANTUM) * QUANTUM;
		if (gap >= QUANTUM) {
			parts.push(gap === 1 ? "R" : `R:${gap}`);
		}
		const name = `${pitchLetter(note.midi)}${octaveOf(note.midi)}`;
		parts.push(duration === 1 ? name : `${name}:${duration}`);
		cursor = note.start + duration;
	});
	return parts.join(" ");
};

export const buildCustomPiece = (song: CustomSong): Piece => {
	const sorted = [...song.notes].sort(
		(left, right) => left.start - right.start || left.midi - right.midi,
	);
	const totalBeats = sorted.reduce(
		(most, note) => Math.max(most, note.start + note.duration),
		0,
	);
	const midis = sorted.map((note) => note.midi);
	const hasLeft = sorted.some((note) => note.hand === "left");
	const hasNonLeft = sorted.some((note) => note.hand !== "left");
	const twoHands = hasLeft && hasNonLeft;
	const singleHand =
		!twoHands && sorted.some((note) => note.hand !== undefined);
	return {
		id: CUSTOM_PIECE_ID,
		title: song.title,
		composer: "Your song",
		origin: twoHands
			? "Imported · both hands"
			: singleHand
				? `Imported · ${hasLeft ? "left" : "right"} hand`
				: "Custom melody",
		bpm: song.bpm,
		beatsPerBar: song.beatsPerBar,
		...(song.meter ? { meter: song.meter } : {}),
		...(song.revision !== undefined ? { revision: song.revision } : {}),
		bars: Math.max(1, Math.ceil(totalBeats / song.beatsPerBar)),
		range: [Math.min(...midis), Math.max(...midis)],
		difficulty: "Easy",
		blurb: twoHands
			? "Your imported song with both hands — edit or replace it any time."
			: singleHand
				? "Your imported song — edit or replace it any time."
				: "Your own melody — edit it any time.",
		tip: "Press Listen to hear it, then play it in Follow me mode.",
		notes: sorted,
	};
};

type StoredSong = {
	title?: unknown;
	bpm?: unknown;
	beatsPerBar?: unknown;
	meter?: unknown;
	revision?: unknown;
	notes?: unknown;
};

type StoredNote = readonly [number, number, number, "left" | "right" | null];

const toStoredNote = (value: unknown): StoredNote | null => {
	if (!Array.isArray(value)) return null;
	if (value.length !== 3 && value.length !== 4) return null;
	const [midi, start, duration, hand] = value;
	if (
		typeof midi !== "number" ||
		!Number.isInteger(midi) ||
		midi < 0 ||
		midi > 127 ||
		typeof start !== "number" ||
		!Number.isFinite(start) ||
		start < 0 ||
		start > MAX_TOTAL_BEATS ||
		typeof duration !== "number" ||
		!Number.isFinite(duration) ||
		duration <= 0 ||
		duration > MAX_TOTAL_BEATS
	) {
		return null;
	}
	if (value.length === 4 && hand !== "left" && hand !== "right") return null;
	return [
		midi,
		start,
		duration,
		(hand as "left" | "right" | undefined) ?? null,
	];
};

export const loadCustomSong = (): CustomSong | null => {
	if (typeof localStorage === "undefined") return null;
	try {
		const raw = localStorage.getItem(CUSTOM_SONG_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as StoredSong;
		if (
			typeof parsed.title !== "string" ||
			parsed.title.trim().length === 0 ||
			parsed.title.length > 200 ||
			typeof parsed.bpm !== "number" ||
			!Number.isFinite(parsed.bpm) ||
			parsed.bpm < 40 ||
			parsed.bpm > 160 ||
			typeof parsed.beatsPerBar !== "number" ||
			!Number.isFinite(parsed.beatsPerBar) ||
			parsed.beatsPerBar <= 0 ||
			parsed.beatsPerBar > 16 ||
			(parsed.meter !== undefined && typeof parsed.meter !== "string") ||
			(parsed.revision !== undefined &&
				(typeof parsed.revision !== "number" ||
					!Number.isFinite(parsed.revision))) ||
			!Array.isArray(parsed.notes) ||
			parsed.notes.length === 0 ||
			parsed.notes.length > 1000
		) {
			return null;
		}
		const notes: PieceNote[] = [];
		let endBeat = 0;
		for (const raw of parsed.notes) {
			const note = toStoredNote(raw);
			if (!note) return null;
			const [midi, start, duration, hand] = note;
			endBeat = Math.max(endBeat, start + duration);
			if (endBeat > MAX_TOTAL_BEATS) return null;
			notes.push(
				hand ? { midi, start, duration, hand } : { midi, start, duration },
			);
		}
		return {
			title: parsed.title,
			bpm: parsed.bpm,
			beatsPerBar: parsed.beatsPerBar,
			...(typeof parsed.meter === "string" ? { meter: parsed.meter } : {}),
			...(typeof parsed.revision === "number"
				? { revision: parsed.revision }
				: {}),
			notes,
		};
	} catch {
		return null;
	}
};

export const saveCustomSong = (song: CustomSong): void => {
	try {
		localStorage.setItem(
			CUSTOM_SONG_KEY,
			JSON.stringify({
				title: song.title,
				bpm: song.bpm,
				beatsPerBar: song.beatsPerBar,
				...(song.meter ? { meter: song.meter } : {}),
				...(song.revision !== undefined ? { revision: song.revision } : {}),
				notes: song.notes.map((note) =>
					note.hand
						? [note.midi, note.start, note.duration, note.hand]
						: [note.midi, note.start, note.duration],
				),
			}),
		);
	} catch {
		// storage can be unavailable; the song still lives for this session
	}
};

export const clearCustomSong = (): void => {
	try {
		localStorage.removeItem(CUSTOM_SONG_KEY);
	} catch {
		// ignore unavailable storage
	}
};
