export type EarTheoryMode = "interval" | "chord";

export type IntervalId = "third" | "fourth" | "fifth" | "octave";
export type ChordId = "major" | "minor";
export type EarTheoryAnswerId = IntervalId | ChordId;

export type IntervalOption = {
	readonly id: IntervalId;
	readonly label: string;
	readonly semitones: number;
};

export type ChordOption = {
	readonly id: ChordId;
	readonly label: string;
	readonly intervals: readonly number[];
};

export type EarTheoryOption = IntervalOption | ChordOption;

export type EarTheoryQuestion = {
	readonly mode: EarTheoryMode;
	readonly id: EarTheoryAnswerId;
	readonly label: string;
	readonly rootMidi: number;
	readonly midis: readonly number[];
	readonly intervals: readonly number[];
};

export type EarTheoryStats = {
	readonly answered: number;
	readonly correct: number;
	readonly streak: number;
	readonly best: number;
};

export const EMPTY_THEORY_STATS: EarTheoryStats = {
	answered: 0,
	correct: 0,
	streak: 0,
	best: 0,
};

export const THEORY_MODES: { label: string; value: EarTheoryMode }[] = [
	{ label: "Intervals", value: "interval" },
	{ label: "Chords", value: "chord" },
];

export const INTERVAL_OPTIONS = [
	{ id: "third", label: "Major 3rd", semitones: 4 },
	{ id: "fourth", label: "Perfect 4th", semitones: 5 },
	{ id: "fifth", label: "Perfect 5th", semitones: 7 },
	{ id: "octave", label: "Octave", semitones: 12 },
] as const;

export const CHORD_OPTIONS = [
	{ id: "major", label: "Major", intervals: [0, 4, 7] },
	{ id: "minor", label: "Minor", intervals: [0, 3, 7] },
] as const;

const ROOT_MIN_MIDI = 60;
const ROOT_COUNT = 12;

const pick = <T>(items: readonly T[], fallback: T, random: () => number): T => {
	const value = random();
	const index = Number.isFinite(value)
		? Math.min(items.length - 1, Math.max(0, Math.floor(value * items.length)))
		: 0;
	return items[index] ?? fallback;
};

export const theoryOptionsFor = (
	mode: EarTheoryMode,
): readonly EarTheoryOption[] =>
	mode === "interval" ? INTERVAL_OPTIONS : CHORD_OPTIONS;

export const generateTheoryQuestion = (
	mode: EarTheoryMode,
	random: () => number = Math.random,
): EarTheoryQuestion => {
	const rootValue = random();
	const rootOffset = Number.isFinite(rootValue)
		? Math.min(ROOT_COUNT - 1, Math.max(0, Math.floor(rootValue * ROOT_COUNT)))
		: 0;
	const rootMidi = ROOT_MIN_MIDI + rootOffset;
	if (mode === "interval") {
		const option = pick(INTERVAL_OPTIONS, INTERVAL_OPTIONS[0], random);
		const intervals = [0, option.semitones] as const;
		return {
			mode,
			id: option.id,
			label: option.label,
			rootMidi,
			midis: intervals.map((semitones) => rootMidi + semitones),
			intervals,
		};
	}
	const option = pick(CHORD_OPTIONS, CHORD_OPTIONS[0], random);
	return {
		mode,
		id: option.id,
		label: option.label,
		rootMidi,
		midis: option.intervals.map((semitones) => rootMidi + semitones),
		intervals: option.intervals,
	};
};

export const checkTheoryAnswer = (
	question: EarTheoryQuestion,
	answerId: EarTheoryAnswerId | string,
): boolean => answerId === question.id;

export const recordTheoryAnswer = (
	stats: EarTheoryStats,
	correct: boolean,
): EarTheoryStats => {
	const streak = correct ? stats.streak + 1 : 0;
	return {
		answered: stats.answered + 1,
		correct: stats.correct + (correct ? 1 : 0),
		streak,
		best: Math.max(stats.best, streak),
	};
};
