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

const minuetInG: Piece = {
	id: "minuet-in-g",
	title: "Minuet in G",
	composer: "Christian Petzold",
	origin: "Notebook for Anna Magdalena Bach",
	bpm: 108,
	beatsPerBar: 3,
	bars: 32,
	range: [62, 83],
	difficulty: "Getting there",
	blurb:
		"The famous minuet attributed to Christian Petzold, once credited to Bach — right-hand melody only, in three-four time.",
	tip: "Count one-two-three in every bar. Bars 9–14 repeat the opening; bars 15–16 and 31–32 are the two endings to watch.",
	notes: noteRows([
		[74, 0, 1],
		[67, 1, 0.5],
		[69, 1.5, 0.5],
		[71, 2, 0.5],
		[72, 2.5, 0.5],
		[74, 3, 1],
		[67, 4, 1],
		[67, 5, 1],
		[76, 6, 1],
		[72, 7, 0.5],
		[74, 7.5, 0.5],
		[76, 8, 0.5],
		[78, 8.5, 0.5],
		[79, 9, 1],
		[67, 10, 1],
		[67, 11, 1],
		[72, 12, 1],
		[74, 13, 0.5],
		[72, 13.5, 0.5],
		[71, 14, 0.5],
		[69, 14.5, 0.5],
		[71, 15, 1],
		[72, 16, 0.5],
		[71, 16.5, 0.5],
		[69, 17, 0.5],
		[67, 17.5, 0.5],
		[66, 18, 1],
		[67, 19, 0.5],
		[69, 19.5, 0.5],
		[71, 20, 0.5],
		[67, 20.5, 0.5],
		[71, 21, 1],
		[69, 22, 2],
		[74, 24, 1],
		[67, 25, 0.5],
		[69, 25.5, 0.5],
		[71, 26, 0.5],
		[72, 26.5, 0.5],
		[74, 27, 1],
		[67, 28, 1],
		[67, 29, 1],
		[76, 30, 1],
		[72, 31, 0.5],
		[74, 31.5, 0.5],
		[76, 32, 0.5],
		[78, 32.5, 0.5],
		[79, 33, 1],
		[67, 34, 1],
		[67, 35, 1],
		[72, 36, 1],
		[74, 37, 0.5],
		[72, 37.5, 0.5],
		[71, 38, 0.5],
		[69, 38.5, 0.5],
		[71, 39, 1],
		[72, 40, 0.5],
		[71, 40.5, 0.5],
		[69, 41, 0.5],
		[67, 41.5, 0.5],
		[69, 42, 1],
		[71, 43, 0.5],
		[69, 43.5, 0.5],
		[67, 44, 0.5],
		[66, 44.5, 0.5],
		[67, 45, 3],
		[83, 48, 1],
		[79, 49, 0.5],
		[81, 49.5, 0.5],
		[83, 50, 0.5],
		[79, 50.5, 0.5],
		[81, 51, 1],
		[74, 52, 0.5],
		[76, 52.5, 0.5],
		[78, 53, 0.5],
		[74, 53.5, 0.5],
		[79, 54, 1],
		[76, 55, 0.5],
		[78, 55.5, 0.5],
		[79, 56, 0.5],
		[74, 56.5, 0.5],
		[73, 57, 1],
		[71, 58, 0.5],
		[73, 58.5, 0.5],
		[69, 59, 1],
		[69, 60, 0.5],
		[71, 60.5, 0.5],
		[73, 61, 0.5],
		[74, 61.5, 0.5],
		[76, 62, 0.5],
		[78, 62.5, 0.5],
		[79, 63, 1],
		[78, 64, 1],
		[76, 65, 1],
		[78, 66, 1],
		[69, 67, 1],
		[73, 68, 1],
		[74, 69, 3],
		[74, 72, 1],
		[67, 73, 0.5],
		[66, 73.5, 0.5],
		[67, 74, 1],
		[76, 75, 1],
		[67, 76, 0.5],
		[66, 76.5, 0.5],
		[67, 77, 1],
		[74, 78, 1],
		[72, 79, 1],
		[71, 80, 1],
		[69, 81, 0.5],
		[67, 81.5, 0.5],
		[66, 82, 0.5],
		[67, 82.5, 0.5],
		[69, 83, 1],
		[62, 84, 0.5],
		[64, 84.5, 0.5],
		[66, 85, 0.5],
		[67, 85.5, 0.5],
		[69, 86, 0.5],
		[71, 86.5, 0.5],
		[72, 87, 1],
		[71, 88, 1],
		[69, 89, 1],
		[71, 90, 0.5],
		[74, 90.5, 0.5],
		[67, 91, 1],
		[66, 92, 1],
		[67, 93, 3],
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

const furElise: Piece = {
	id: "fur-elise",
	title: "Für Elise",
	composer: "Ludwig van Beethoven",
	origin: "Bagatelle No. 25",
	bpm: 96,
	beatsPerBar: 3,
	bars: 22,
	range: [60, 77],
	difficulty: "Getting there",
	blurb:
		"Beethoven's bagatelle, simplified to the famous opening melody in three-four time — right-hand line only.",
	tip: "The opening trick is the quick E–D♯ alternation on two neighbouring keys. The second half brings the tune back with a new ending.",
	notes: noteRows([
		[76, 2, 0.5],
		[75, 2.5, 0.5],
		[76, 3, 0.5],
		[75, 3.5, 0.5],
		[76, 4, 0.5],
		[71, 4.5, 0.5],
		[74, 5, 0.5],
		[72, 5.5, 0.5],
		[69, 6, 1],
		[60, 7.5, 0.5],
		[64, 8, 0.5],
		[69, 8.5, 0.5],
		[71, 9, 1],
		[64, 10.5, 0.5],
		[68, 11, 0.5],
		[71, 11.5, 0.5],
		[72, 12, 1],
		[64, 13.5, 0.5],
		[76, 14, 0.5],
		[75, 14.5, 0.5],
		[76, 15, 0.5],
		[75, 15.5, 0.5],
		[76, 16, 0.5],
		[71, 16.5, 0.5],
		[74, 17, 0.5],
		[72, 17.5, 0.5],
		[69, 18, 1],
		[60, 19.5, 0.5],
		[64, 20, 0.5],
		[69, 20.5, 0.5],
		[71, 21, 1],
		[64, 22.5, 0.5],
		[72, 23, 0.5],
		[71, 23.5, 0.5],
		[69, 24, 1],
		[71, 25.5, 0.5],
		[72, 26, 0.5],
		[74, 26.5, 0.5],
		[76, 27, 1],
		[67, 28.5, 0.5],
		[77, 29, 0.5],
		[76, 29.5, 0.5],
		[74, 30, 1],
		[65, 31.5, 0.5],
		[76, 32, 0.5],
		[74, 32.5, 0.5],
		[72, 33, 1],
		[64, 34.5, 0.5],
		[74, 35, 0.5],
		[72, 35.5, 0.5],
		[71, 36, 3],
		[76, 41, 0.5],
		[75, 41.5, 0.5],
		[76, 42, 0.5],
		[75, 42.5, 0.5],
		[76, 43, 0.5],
		[71, 43.5, 0.5],
		[74, 44, 0.5],
		[72, 44.5, 0.5],
		[69, 45, 1],
		[60, 46.5, 0.5],
		[64, 47, 0.5],
		[69, 47.5, 0.5],
		[71, 48, 1],
		[64, 49.5, 0.5],
		[68, 50, 0.5],
		[71, 50.5, 0.5],
		[72, 51, 1],
		[64, 52.5, 0.5],
		[76, 53, 0.5],
		[75, 53.5, 0.5],
		[76, 54, 0.5],
		[75, 54.5, 0.5],
		[76, 55, 0.5],
		[71, 55.5, 0.5],
		[74, 56, 0.5],
		[72, 56.5, 0.5],
		[69, 57, 1],
		[60, 58.5, 0.5],
		[64, 59, 0.5],
		[69, 59.5, 0.5],
		[71, 60, 1],
		[64, 61.5, 0.5],
		[72, 62, 0.5],
		[71, 62.5, 0.5],
		[69, 63, 3],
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

export const PIECES = [
	wetHands,
	odeToJoy,
	twinkleTwinkle,
	jingleBells,
	maryHadALittleLamb,
	minuetInG,
	happyBirthday,
	furElise,
	swanLake,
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
	let whitesBefore = 0;
	for (let midi = lowMidi; midi <= highMidi; midi++) {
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
