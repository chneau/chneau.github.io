export type PieceNote = {
	readonly midi: number;
	readonly start: number;
	readonly duration: number;
};

export type PieceDifficulty = "First notes" | "Easy" | "Getting there";

export type Piece = {
	readonly id: string;
	readonly title: string;
	readonly composer: string;
	readonly origin: string;
	readonly bpm: number;
	readonly beatsPerBar: number;
	readonly bars: number;
	readonly range: readonly [number, number];
	readonly difficulty: PieceDifficulty;
	readonly blurb: string;
	readonly tip: string;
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
	range: [60, 84],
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

const odeToJoy: Piece = {
	id: "ode-to-joy",
	title: "Ode to Joy",
	composer: "Ludwig van Beethoven",
	origin: "Symphony No. 9",
	bpm: 96,
	beatsPerBar: 4,
	bars: 8,
	range: [60, 72],
	difficulty: "Easy",
	blurb:
		"The famous tune in eight bars — every note is a white key, so nothing can go wrong by accident.",
	tip: "Bars 5–8 are the same melody as bars 1–4 with a different ending.",
	notes: noteRows([
		[64, 0, 1],
		[64, 1, 1],
		[65, 2, 1],
		[67, 3, 1],
		[67, 4, 1],
		[65, 5, 1],
		[64, 6, 1],
		[62, 7, 1],
		[60, 8, 1],
		[60, 9, 1],
		[62, 10, 1],
		[64, 11, 1],
		[64, 12, 1.5],
		[62, 13.5, 0.5],
		[62, 14, 2],
		[64, 16, 1],
		[64, 17, 1],
		[65, 18, 1],
		[67, 19, 1],
		[67, 20, 1],
		[65, 21, 1],
		[64, 22, 1],
		[62, 23, 1],
		[60, 24, 1],
		[60, 25, 1],
		[62, 26, 1],
		[64, 27, 1],
		[62, 28, 1.5],
		[60, 29.5, 0.5],
		[60, 30, 2],
	]),
};

const twinkleTwinkle: Piece = {
	id: "twinkle-twinkle",
	title: "Twinkle, Twinkle, Little Star",
	composer: "Traditional",
	origin: "Nursery rhyme",
	bpm: 92,
	beatsPerBar: 4,
	bars: 12,
	range: [60, 72],
	difficulty: "First notes",
	blurb:
		"Twelve bars of quarter notes and half notes, all white keys — a perfect first tune.",
	tip: "Bars 5–8 repeat the same two-bar pattern twice; once you know it, half the song is done.",
	notes: noteRows([
		[60, 0, 1],
		[60, 1, 1],
		[67, 2, 1],
		[67, 3, 1],
		[69, 4, 1],
		[69, 5, 1],
		[67, 6, 2],
		[65, 8, 1],
		[65, 9, 1],
		[64, 10, 1],
		[64, 11, 1],
		[62, 12, 1],
		[62, 13, 1],
		[60, 14, 2],
		[67, 16, 1],
		[67, 17, 1],
		[65, 18, 1],
		[65, 19, 1],
		[64, 20, 1],
		[64, 21, 1],
		[62, 22, 2],
		[67, 24, 1],
		[67, 25, 1],
		[65, 26, 1],
		[65, 27, 1],
		[64, 28, 1],
		[64, 29, 1],
		[62, 30, 2],
		[60, 32, 1],
		[60, 33, 1],
		[67, 34, 1],
		[67, 35, 1],
		[69, 36, 1],
		[69, 37, 1],
		[67, 38, 2],
		[65, 40, 1],
		[65, 41, 1],
		[64, 42, 1],
		[64, 43, 1],
		[62, 44, 1],
		[62, 45, 1],
		[60, 46, 2],
	]),
};

const jingleBells: Piece = {
	id: "jingle-bells",
	title: "Jingle Bells",
	composer: "James Lord Pierpont",
	origin: "Christmas song",
	bpm: 108,
	beatsPerBar: 4,
	bars: 8,
	range: [60, 72],
	difficulty: "Easy",
	blurb:
		"The chorus in C major. Watch the quick dotted pair in bar 3 and bar 5.",
	tip: "Bar 8 is the only real jump: D to G, a fourth up.",
	notes: noteRows([
		[64, 0, 1],
		[64, 1, 1],
		[64, 2, 2],
		[64, 4, 1],
		[64, 5, 1],
		[64, 6, 2],
		[64, 8, 1],
		[67, 9, 1],
		[60, 10, 1.5],
		[62, 11.5, 0.5],
		[64, 12, 4],
		[65, 16, 1],
		[65, 17, 1],
		[65, 18, 1.5],
		[65, 19.5, 0.5],
		[65, 20, 1],
		[64, 21, 1],
		[64, 22, 1],
		[64, 23, 1],
		[64, 24, 1],
		[62, 25, 1],
		[62, 26, 1],
		[64, 27, 1],
		[62, 28, 2],
		[67, 30, 2],
	]),
};

const maryHadALittleLamb: Piece = {
	id: "mary-had-a-little-lamb",
	title: "Mary Had a Little Lamb",
	composer: "Traditional",
	origin: "Nursery rhyme",
	bpm: 96,
	beatsPerBar: 4,
	bars: 8,
	range: [60, 72],
	difficulty: "First notes",
	blurb:
		"The easiest way in: five white keys, eight bars, mostly one note per beat.",
	tip: "Drop the speed to ¾× or ½× until the jumps feel comfortable.",
	notes: noteRows([
		[64, 0, 1],
		[62, 1, 1],
		[60, 2, 1],
		[62, 3, 1],
		[64, 4, 1],
		[64, 5, 1],
		[64, 6, 2],
		[62, 8, 1],
		[62, 9, 1],
		[62, 10, 2],
		[64, 12, 1],
		[67, 13, 1],
		[67, 14, 2],
		[64, 16, 1],
		[62, 17, 1],
		[60, 18, 1],
		[62, 19, 1],
		[64, 20, 1],
		[64, 21, 1],
		[64, 22, 1],
		[64, 23, 1],
		[62, 24, 1],
		[62, 25, 1],
		[64, 26, 1],
		[62, 27, 1],
		[60, 28, 4],
	]),
};

export const PIECES = [
	wetHands,
	odeToJoy,
	twinkleTwinkle,
	jingleBells,
	maryHadALittleLamb,
] as const;

export const pieceById = (id: string): Piece =>
	PIECES.find((piece) => piece.id === id) ?? (PIECES[0] as Piece);

export const phrasesOf = (piece: Piece): readonly PhraseRange[] => {
	const phrases: PhraseRange[] = [];
	for (let startBar = 1; startBar <= piece.bars; startBar += PHRASE_BARS) {
		const endBar = Math.min(piece.bars, startBar + PHRASE_BARS - 1);
		phrases.push({
			key: `phrase-${phrases.length}`,
			label:
				startBar === endBar ? `Bar ${startBar}` : `Bars ${startBar}–${endBar}`,
			shortLabel: `${startBar}–${endBar}`,
			startBar,
			endBar,
			startBeat: (startBar - 1) * piece.beatsPerBar,
			endBeat: endBar * piece.beatsPerBar,
		});
	}
	return phrases;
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

export const resolveRange = (piece: Piece, key: string): PhraseRange =>
	rangesOf(piece).find((range) => range.key === key) ??
	phrasesOf(piece)[0] ??
	wholeRange(piece);

export const groupSteps = (
	notes: readonly PieceNote[],
): readonly PracticeStep[] => {
	const steps: { beat: number; duration: number; midis: number[] }[] = [];
	const sorted = [...notes].sort(
		(left, right) => left.start - right.start || left.midi - right.midi,
	);
	for (const note of sorted) {
		const last = steps[steps.length - 1];
		if (last && Math.abs(last.beat - note.start) < 0.001) {
			last.midis.push(note.midi);
			if (note.duration > last.duration) last.duration = note.duration;
			continue;
		}
		steps.push({
			beat: note.start,
			duration: note.duration,
			midis: [note.midi],
		});
	}
	return steps;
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
	const seen: string[] = [];
	for (const midi of uniqueMidis(notes)) {
		const letter = pitchLetter(midi);
		if (!seen.includes(letter)) seen.push(letter);
	}
	return seen;
};

export const keyboardLayout = (
	lowMidi: number,
	highMidi: number,
): KeyboardLayout => {
	const whiteMidis: number[] = [];
	for (let midi = lowMidi; midi <= highMidi; midi++) {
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
	for (let midi = lowMidi; midi <= highMidi; midi++) {
		if (!isBlackKey(midi)) continue;
		const whitesBefore = whiteMidis.filter((entry) => entry < midi).length;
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
