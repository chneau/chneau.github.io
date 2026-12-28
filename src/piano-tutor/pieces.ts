export type Hand = "left" | "right";

export type HandMode = "both" | Hand;

export type PieceNote = {
	readonly midi: number;
	readonly start: number;
	readonly duration: number;
	readonly hand?: Hand;
};

import { fullPieces } from "./openkeys-full";
import { openkeysPieces } from "./openkeys-pieces";
import { warmupPieces } from "./warmups";

export type PieceDifficulty = "First notes" | "Easy" | "Getting there";

export type Piece = {
	readonly id: string;
	readonly revision?: number;
	readonly title: string;
	readonly composer: string;
	readonly origin: string;
	readonly bpm: number;
	readonly beatsPerBar: number;
	readonly meter?: string;
	readonly bars: number;
	readonly range: readonly [number, number];
	readonly difficulty: PieceDifficulty;
	readonly blurb: string;
	readonly tip: string;
	readonly mergeLastBarIntoPhrase?: boolean;
	readonly notes: readonly PieceNote[];
};

export type PhraseRange = {
	readonly key: string;
	readonly label: string;
	readonly shortLabel: string;
	readonly startBar: number;
	readonly endBar: number;
	readonly startBeat: number;
	readonly endBeat: number;
};

export type PracticeStep = {
	readonly beat: number;
	readonly duration: number;
	readonly midis: readonly number[];
	readonly durations: readonly number[];
	readonly hands: readonly Hand[];
};

export type BarLine = {
	readonly beat: number;
	readonly bar: number;
};

export type PieceSlice = {
	readonly range: PhraseRange;
	readonly notes: readonly PieceNote[];
	readonly steps: readonly PracticeStep[];
	readonly lengthBeats: number;
	readonly barLines: readonly BarLine[];
	readonly originBeat: number;
};

export type KeyLane = {
	readonly x: number;
	readonly width: number;
};

export type KeySpec = {
	readonly midi: number;
	readonly x: number;
	readonly width: number;
	readonly black: boolean;
	readonly letter: string;
	readonly octave: number;
};

export type KeyboardLayout = {
	readonly white: readonly KeySpec[];
	readonly black: readonly KeySpec[];
	readonly lanes: ReadonlyMap<number, KeyLane>;
};

export const PHRASE_BARS = 4;

const LETTERS = [
	"C",
	"C♯",
	"D",
	"D♯",
	"E",
	"F",
	"F♯",
	"G",
	"G♯",
	"A",
	"A♯",
	"B",
] as const;

const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

const FRACTIONS: Record<number, string> = {
	0.25: "¼",
	0.5: "½",
	0.75: "¾",
};

const noteRows = (
	rows: readonly (readonly [midi: number, start: number, duration: number])[],
): readonly PieceNote[] =>
	rows.map(([midi, start, duration]) => ({ midi, start, duration }));

export const pitchClass = (midi: number): number => ((midi % 12) + 12) % 12;

export const pitchLetter = (midi: number): string =>
	LETTERS[pitchClass(midi)] ?? "C";

export const octaveOf = (midi: number): number => Math.floor(midi / 12) - 1;

export const noteName = (midi: number): string =>
	`${pitchLetter(midi)}${octaveOf(midi)}`;

export const isBlackKey = (midi: number): boolean =>
	BLACK_PITCH_CLASSES.has(pitchClass(midi));

export const midiToFrequency = (midi: number): number =>
	440 * 2 ** ((midi - 69) / 12);

export const frequencyToMidi = (frequency: number): number =>
	69 + 12 * Math.log2(frequency / 440);

export const beatCountLabel = (beats: number): string => {
	const whole = Math.floor(beats + 1e-6);
	const fraction = Math.round((beats - whole) * 100) / 100;
	const fractional = FRACTIONS[fraction] ?? "";
	if (whole === 0) return fractional || "0";
	return `${whole}${fractional}`;
};

const wetHands: Piece = {
	id: "wet-hands",
	title: "Wet Hands",
	composer: "C418",
	origin: "Minecraft",
	bpm: 74,
	beatsPerBar: 4,
	bars: 24,
	range: [64, 81],
	difficulty: "Getting there",
	blurb:
		"The calm piano piece from Minecraft. Right-hand melody only — the backing track is left out.",
	tip: "Start with the first four bars. The tune is mostly steps and small jumps, so let the highlighted key guide you.",
	notes: noteRows([
		[68, 0, 3],
		[69, 3, 1],
		[66, 4, 1.5],
		[64, 5.5, 1.5],
		[64, 7, 0.5],
		[66, 7.5, 0.5],
		[68, 8, 3],
		[71, 11, 0.5],
		[73, 11.5, 1],
		[66, 12.5, 1],
		[64, 13.5, 1],
		[73, 15, 0.5],
		[76, 15.5, 0.5],
		[79, 16, 1.5],
		[78, 17.5, 0.5],
		[74, 18, 0.5],
		[69, 19, 0.5],
		[71, 19.5, 4.5],
		[79, 24, 1],
		[78, 25, 1],
		[74, 26, 1],
		[69, 27, 0.5],
		[71, 27.5, 2.5],
		[69, 31, 1],
		[64, 32, 4.5],
		[64, 38.5, 0.5],
		[69, 39, 0.5],
		[73, 39.5, 0.5],
		[74, 40, 1.5],
		[73, 41.5, 0.5],
		[69, 42, 1],
		[76, 43, 0.5],
		[78, 43.5, 1],
		[74, 44.5, 2.5],
		[71, 47, 0.5],
		[73, 47.5, 0.5],
		[74, 48, 1],
		[73, 49, 0.5],
		[74, 49.5, 1],
		[78, 50.5, 1],
		[73, 51.5, 3.5],
		[71, 55, 0.5],
		[69, 55.5, 0.5],
		[71, 56, 5],
		[79, 64, 0.5],
		[78, 64.5, 0.5],
		[76, 65, 0.5],
		[74, 65.5, 0.5],
		[76, 66, 0.5],
		[74, 66.5, 0.5],
		[76, 67, 0.5],
		[78, 67.5, 1],
		[76, 68.5, 1.5],
		[81, 70, 2],
		[80, 72, 0.5],
		[76, 72.5, 0.5],
		[71, 73, 0.5],
		[68, 73.5, 0.5],
		[64, 74, 1],
		[71, 76, 0.5],
		[68, 76.5, 0.5],
		[64, 77, 3.5],
		[69, 87, 1],
		[64, 88, 0.5],
		[64, 88.5, 3.5],
		[69, 92, 4],
	]),
};

const happyBirthday: Piece = {
	id: "happy-birthday",
	title: "Happy Birthday",
	composer: "Traditional",
	origin: "Birthday song",
	bpm: 96,
	beatsPerBar: 3,
	bars: 8,
	range: [67, 79],
	difficulty: "Easy",
	blurb:
		"The birthday song in C major — eight bars in three-four time, all white keys.",
	tip: "Each pair of G notes at the start of a phrase is quick: two eighths inside one beat. Then the half notes give you time to move.",
	notes: noteRows([
		[67, 0, 0.5],
		[67, 0.5, 0.5],
		[69, 1, 1],
		[67, 2, 1],
		[72, 3, 1],
		[71, 4, 2],
		[67, 6, 0.5],
		[67, 6.5, 0.5],
		[69, 7, 1],
		[67, 8, 1],
		[74, 9, 1],
		[72, 10, 2],
		[67, 12, 0.5],
		[67, 12.5, 0.5],
		[79, 13, 1],
		[76, 14, 1],
		[72, 15, 1],
		[71, 16, 1],
		[69, 17, 1],
		[77, 18, 0.5],
		[77, 18.5, 0.5],
		[76, 19, 1],
		[72, 20, 1],
		[74, 21, 1],
		[72, 22, 2],
	]),
};

const swanLake: Piece = {
	id: "swan-lake",
	title: "Swan Lake",
	composer: "Pyotr Ilyich Tchaikovsky",
	origin: "Swan Lake, Act II",
	bpm: 84,
	beatsPerBar: 4,
	bars: 25,
	range: [66, 85],
	difficulty: "Getting there",
	blurb:
		"The oboe theme from Tchaikovsky's ballet, arranged as a single right-hand line.",
	tip: "The long–short pairs (dotted quarter then eighth) give the theme its sway: let each long note breathe before the quick one.",
	notes: noteRows([
		[78, 0, 2],
		[71, 2, 0.5],
		[73, 2.5, 0.5],
		[74, 3, 0.5],
		[76, 3.5, 0.5],
		[78, 4, 1.5],
		[74, 5.5, 0.5],
		[78, 6, 1.5],
		[74, 7.5, 0.5],
		[78, 8, 1.5],
		[71, 9.5, 0.5],
		[74, 10, 0.5],
		[71, 10.5, 0.5],
		[66, 11, 0.5],
		[74, 11.5, 0.5],
		[71, 12, 2],
		[76, 14.5, 0.5],
		[74, 15, 0.5],
		[73, 15.5, 0.5],
		[78, 16, 2],
		[71, 18, 0.5],
		[73, 18.5, 0.5],
		[74, 19, 0.5],
		[76, 19.5, 0.5],
		[78, 20, 1.5],
		[74, 21.5, 0.5],
		[78, 22, 1.5],
		[74, 23.5, 0.5],
		[78, 24, 1.5],
		[71, 25.5, 0.5],
		[74, 26, 0.5],
		[71, 26.5, 0.5],
		[66, 27, 0.5],
		[74, 27.5, 0.5],
		[71, 28, 1],
		[71, 31, 1],
		[73, 32, 1],
		[74, 33, 1],
		[76, 34, 1],
		[78, 35, 0.5],
		[79, 35.5, 0.5],
		[81, 36, 1.5],
		[79, 37.5, 0.5],
		[78, 38, 1],
		[79, 39, 0.5],
		[81, 39.5, 0.5],
		[83, 40, 1.5],
		[81, 41.5, 0.5],
		[79, 42, 1],
		[81, 43, 0.5],
		[83, 43.5, 0.5],
		[85, 44, 1.5],
		[83, 45.5, 0.5],
		[78, 46, 0.5],
		[74, 46.5, 0.5],
		[73, 47, 0.5],
		[71, 47.5, 0.5],
		[73, 48, 1],
		[74, 49, 1],
		[76, 50, 1],
		[78, 51, 0.5],
		[79, 51.5, 0.5],
		[81, 52, 1.5],
		[79, 53.5, 0.5],
		[78, 54, 1],
		[79, 55, 0.5],
		[81, 55.5, 0.5],
		[83, 56, 1.5],
		[81, 57.5, 0.5],
		[79, 58, 1],
		[81, 59, 0.5],
		[83, 59.5, 0.5],
		[84, 60, 1.5],
		[79, 61.5, 0.5],
		[76, 62, 1],
		[79, 63, 0.5],
		[84, 63.5, 0.5],
		[85, 64, 1.5],
		[80, 65.5, 0.5],
		[85, 66, 1.5],
		[78, 67.5, 0.5],
		[78, 68, 2],
		[71, 70, 0.5],
		[73, 70.5, 0.5],
		[74, 71, 0.5],
		[76, 71.5, 0.5],
		[78, 72, 1.5],
		[74, 73.5, 0.5],
		[78, 74, 1.5],
		[74, 75.5, 0.5],
		[78, 76, 1.5],
		[71, 77.5, 0.5],
		[74, 78, 0.5],
		[71, 78.5, 0.5],
		[66, 79, 0.5],
		[74, 79.5, 0.5],
		[71, 80, 2],
		[76, 82.5, 0.5],
		[74, 83, 0.5],
		[73, 83.5, 0.5],
		[78, 84, 2],
		[71, 86, 0.5],
		[73, 86.5, 0.5],
		[74, 87, 0.5],
		[76, 87.5, 0.5],
		[78, 88, 1.5],
		[74, 89.5, 0.5],
		[78, 90, 1.5],
		[74, 91.5, 0.5],
		[78, 92, 1.5],
		[71, 93.5, 0.5],
		[74, 94, 0.5],
		[71, 94.5, 0.5],
		[66, 95, 0.5],
		[74, 95.5, 0.5],
		[71, 96, 2],
	]),
};

const openkeysPiece = (id: string): Piece =>
	openkeysPieces.find((entry) => entry.id === id) ??
	(openkeysPieces[0] as Piece);

const UPDATED_OPENKEYS_IDS = new Set([
	"ode-to-joy",
	"twinkle-twinkle",
	"jingle-bells",
	"mary-had-a-little-lamb",
	"minuet-in-g",
	"fur-elise",
]);

export const PIECES: readonly Piece[] = [
	wetHands,
	openkeysPiece("ode-to-joy"),
	openkeysPiece("twinkle-twinkle"),
	openkeysPiece("jingle-bells"),
	openkeysPiece("mary-had-a-little-lamb"),
	openkeysPiece("minuet-in-g"),
	happyBirthday,
	openkeysPiece("fur-elise"),
	swanLake,
	...openkeysPieces.filter((entry) => !UPDATED_OPENKEYS_IDS.has(entry.id)),
	...fullPieces,
	...warmupPieces,
];

export const phrasesOf = (piece: Piece): readonly PhraseRange[] => {
	const starts: number[] = [];
	for (let startBar = 1; startBar <= piece.bars; startBar += PHRASE_BARS) {
		starts.push(startBar);
	}
	if (
		piece.mergeLastBarIntoPhrase &&
		starts.length > 1 &&
		starts[starts.length - 1] === piece.bars
	) {
		starts.pop();
	}
	return starts.map((startBar, index) => {
		const endBar =
			index === starts.length - 1
				? piece.bars
				: Math.min(piece.bars, startBar + PHRASE_BARS - 1);
		return {
			key: `phrase-${index}`,
			label:
				startBar === endBar ? `Bar ${startBar}` : `Bars ${startBar}–${endBar}`,
			shortLabel: `${startBar}–${endBar}`,
			startBar,
			endBar,
			startBeat: (startBar - 1) * piece.beatsPerBar,
			endBeat: endBar * piece.beatsPerBar,
		};
	});
};

export const wholeRange = (piece: Piece): PhraseRange => ({
	key: "all",
	label: "Whole piece",
	shortLabel: "All",
	startBar: 1,
	endBar: piece.bars,
	startBeat: 0,
	endBeat: piece.bars * piece.beatsPerBar,
});

export const rangesOf = (piece: Piece): readonly PhraseRange[] => [
	...phrasesOf(piece),
	wholeRange(piece),
];

export type BarSpan = {
	readonly startBar: number;
	readonly endBar: number;
};

const BAR_RANGE_PATTERN = /^bars-(\d+)-(\d+)$/;

export const clampBarRange = (
	bars: number,
	startBar: number,
	endBar: number,
): BarSpan => {
	const maxBar = Math.max(1, Math.floor(Number.isFinite(bars) ? bars : 1));
	const rawStart = Number.isFinite(startBar) ? Math.round(startBar) : 1;
	const rawEnd = Number.isFinite(endBar) ? Math.round(endBar) : maxBar;
	const start = Math.min(maxBar, Math.max(1, rawStart));
	const end = Math.min(maxBar, Math.max(1, rawEnd));
	return start <= end
		? { startBar: start, endBar: end }
		: { startBar: end, endBar: start };
};

export const barRangeKey = (startBar: number, endBar: number): string =>
	`bars-${startBar}-${endBar}`;

export const isBarRangeKey = (key: string): boolean =>
	BAR_RANGE_PATTERN.test(key);

export const parseBarRangeKey = (key: string): BarSpan | null => {
	const match = BAR_RANGE_PATTERN.exec(key);
	if (!match) return null;
	const startBar = Number(match[1]);
	const endBar = Number(match[2]);
	if (!Number.isInteger(startBar) || !Number.isInteger(endBar)) return null;
	return { startBar, endBar };
};

export const barRangeFor = (
	piece: Piece,
	startBar: number,
	endBar: number,
): PhraseRange => {
	const span = clampBarRange(piece.bars, startBar, endBar);
	return {
		key: barRangeKey(span.startBar, span.endBar),
		label:
			span.startBar === span.endBar
				? `Bar ${span.startBar}`
				: `Bars ${span.startBar}–${span.endBar}`,
		shortLabel: `${span.startBar}–${span.endBar}`,
		startBar: span.startBar,
		endBar: span.endBar,
		startBeat: (span.startBar - 1) * piece.beatsPerBar,
		endBeat: span.endBar * piece.beatsPerBar,
	};
};

export const barRangeForKey = (
	piece: Piece,
	key: string,
): PhraseRange | undefined => {
	const parsed = parseBarRangeKey(key);
	return parsed
		? barRangeFor(piece, parsed.startBar, parsed.endBar)
		: undefined;
};

export const rangeForKey = (
	piece: Piece,
	key: string,
): PhraseRange | undefined =>
	rangesOf(piece).find((entry) => entry.key === key) ??
	barRangeForKey(piece, key);

export const groupSteps = (
	notes: readonly PieceNote[],
): readonly PracticeStep[] => {
	const steps: Array<{
		beat: number;
		duration: number;
		entries: Map<number, number>;
		hands: Map<number, Hand>;
	}> = [];
	const sorted = [...notes].sort(
		(left, right) => left.start - right.start || left.midi - right.midi,
	);
	for (const note of sorted) {
		const last = steps[steps.length - 1];
		const hand = note.hand ?? "right";
		if (last && Math.abs(last.beat - note.start) < 0.001) {
			if (note.duration > last.duration) last.duration = note.duration;
			const known = last.entries.get(note.midi) ?? 0;
			if (note.duration > known) last.entries.set(note.midi, note.duration);
			last.hands.set(note.midi, hand);
			continue;
		}
		steps.push({
			beat: note.start,
			duration: note.duration,
			entries: new Map([[note.midi, note.duration]]),
			hands: new Map([[note.midi, hand]]),
		});
	}
	return steps.map((step) => {
		const midis = [...step.entries.keys()].sort((left, right) => left - right);
		return {
			beat: step.beat,
			duration: step.duration,
			midis,
			durations: midis.map((midi) => step.entries.get(midi) ?? step.duration),
			hands: midis.map((midi) => step.hands.get(midi) ?? "right"),
		};
	});
};

export const otherHandOf = (
	hand: HandMode,
): Exclude<HandMode, "both"> | null =>
	hand === "right" ? "left" : hand === "left" ? "right" : null;

export const noteInHand = (
	note: Pick<PieceNote, "hand">,
	hand: HandMode,
): boolean =>
	hand === "both" ||
	(hand === "left" ? note.hand === "left" : note.hand !== "left");

export const rangeHasHand = (
	piece: Piece,
	range: PhraseRange,
	hand: Exclude<HandMode, "both">,
): boolean =>
	piece.notes.some(
		(note) =>
			noteInHand(note, hand) &&
			note.start >= range.startBeat - 1e-6 &&
			note.start < range.endBeat - 1e-6,
	);

export const singleHandInRange = (
	piece: Piece,
	range: PhraseRange,
): Exclude<HandMode, "both"> | null => {
	const hasLeft = rangeHasHand(piece, range, "left");
	const hasRight = rangeHasHand(piece, range, "right");
	if (hasLeft === hasRight) return null;
	return hasLeft ? "left" : "right";
};

export const handIntroHint = (
	piece: Piece,
	ranges: readonly PhraseRange[],
	hand: HandMode,
): string | null => {
	if (hand === "both") return null;
	const firstVisible = ranges.find(
		(entry) => entry.key !== "all" && rangeHasHand(piece, entry, hand),
	);
	if (!firstVisible || firstVisible.startBar <= 1) return null;
	const intro = ranges.filter(
		(entry) => entry.key !== "all" && entry.endBar < firstVisible.startBar,
	);
	if (intro.length === 0) return null;
	const other: Exclude<HandMode, "both"> = hand === "right" ? "left" : "right";
	if (!intro.every((entry) => singleHandInRange(piece, entry) === other)) {
		return null;
	}
	const labels = intro.map((entry) => entry.label).join(", ");
	const enters =
		hand === "right" ? "the melody enters" : `the ${hand} hand enters`;
	return `${labels}: ${other} hand only — ${enters} at bar ${firstVisible.startBar}.`;
};

export const phraseWithHand = (
	piece: Piece,
	phrases: readonly PhraseRange[],
	hand: Exclude<HandMode, "both">,
): PhraseRange | undefined =>
	phrases.find((phrase) => rangeHasHand(piece, phrase, hand));

export const accompanimentStepsFor = (
	piece: Piece,
	range: PhraseRange,
	hand: Exclude<HandMode, "both">,
	originBeat: number,
): readonly PracticeStep[] =>
	groupSteps(
		piece.notes
			.filter(
				(note) =>
					noteInHand(note, hand) &&
					note.start >= range.startBeat - 1e-6 &&
					note.start < range.endBeat - 1e-6,
			)
			.map((note) => ({ ...note, start: note.start - originBeat })),
	);

export const pulseBeatsOf = (meter?: string): number => {
	if (!meter) return 1;
	const [numeratorText, denominatorText] = meter.split("/");
	const numerator = Number(numeratorText);
	const denominator = Number(denominatorText);
	if (denominator === 8 && numerator > 0 && numerator % 3 === 0) return 1.5;
	return 1;
};

export const hasBothHands = (piece: Piece): boolean =>
	piece.notes.some((note) => note.hand === "left") &&
	piece.notes.some((note) => note.hand !== "left");

export const pieceForHand = (
	piece: Piece,
	hand: Exclude<HandMode, "both">,
): Piece => {
	const notes = piece.notes.filter((note) => noteInHand(note, hand));
	const midis = notes.map((note) => note.midi);
	return {
		...piece,
		notes,
		range:
			midis.length > 0 ? [Math.min(...midis), Math.max(...midis)] : piece.range,
	};
};

export const sliceOf = (piece: Piece, range: PhraseRange): PieceSlice => {
	const inRange = piece.notes.filter(
		(note) =>
			note.start >= range.startBeat - 1e-6 && note.start < range.endBeat - 1e-6,
	);
	const first = inRange[0];
	const originBeat = first ? first.start : range.startBeat;
	const notes = inRange.map((note) => ({
		...note,
		start: note.start - originBeat,
	}));
	const lastEnd = notes.reduce(
		(most, note) => Math.max(most, note.start + note.duration),
		0,
	);
	const lengthBeats = Math.max(range.endBeat - originBeat, lastEnd);
	const barLines: BarLine[] = [];
	for (let bar = range.startBar; bar <= range.endBar; bar++) {
		const beat = (bar - 1) * piece.beatsPerBar - originBeat;
		if (beat > 1e-6 && beat < lengthBeats - 1e-6) {
			barLines.push({ beat, bar });
		}
	}
	return {
		range,
		notes,
		steps: groupSteps(notes),
		lengthBeats,
		barLines,
		originBeat,
	};
};

export const uniqueMidis = (notes: readonly PieceNote[]): readonly number[] =>
	[...new Set(notes.map((note) => note.midi))].sort(
		(left, right) => left - right,
	);

export const usedKeyLetters = (
	notes: readonly PieceNote[],
): readonly string[] => {
	const seen = new Set<string>();
	for (const midi of uniqueMidis(notes)) {
		seen.add(pitchLetter(midi));
	}
	return [...seen];
};

export const keyboardLayout = (
	lowMidi: number,
	highMidi: number,
): KeyboardLayout => {
	const low = isBlackKey(lowMidi) ? lowMidi - 1 : lowMidi;
	const high = isBlackKey(highMidi) ? highMidi + 1 : highMidi;
	const whiteMidis: number[] = [];
	for (let midi = low; midi <= high; midi++) {
		if (!isBlackKey(midi)) whiteMidis.push(midi);
	}
	const count = Math.max(1, whiteMidis.length);
	const whiteWidth = 1 / count;
	const blackWidth = whiteWidth * 0.62;
	const white: KeySpec[] = whiteMidis.map((midi, index) => ({
		midi,
		x: index * whiteWidth,
		width: whiteWidth,
		black: false,
		letter: pitchLetter(midi),
		octave: octaveOf(midi),
	}));
	const black: KeySpec[] = [];
	let whitesBefore = 0;
	for (let midi = low; midi <= high; midi++) {
		if (!isBlackKey(midi)) {
			whitesBefore++;
			continue;
		}
		if (whitesBefore === 0 || whitesBefore >= count) continue;
		black.push({
			midi,
			x: whitesBefore * whiteWidth - blackWidth / 2,
			width: blackWidth,
			black: true,
			letter: pitchLetter(midi),
			octave: octaveOf(midi),
		});
	}
	const lanes = new Map<number, KeyLane>();
	for (const key of white) {
		lanes.set(key.midi, { x: key.x, width: key.width });
	}
	for (const key of black) {
		lanes.set(key.midi, { x: key.x, width: key.width });
	}
	return { white, black, lanes };
};
