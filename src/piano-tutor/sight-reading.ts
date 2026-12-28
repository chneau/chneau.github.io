import type { Piece, PieceDifficulty, PieceNote, PracticeStep } from "./pieces";

export type SightDifficulty = "beginner" | "easy" | "intermediate";

export type SightExercise = {
	readonly seed: number;
	readonly difficulty: SightDifficulty;
	readonly piece: Piece;
};

export type SightStatus = "active" | "done";

export type SightRun = {
	readonly stepIndex: number;
	readonly matched: readonly number[];
	readonly hits: number;
	readonly wrong: number;
	readonly status: SightStatus;
};

export type SightPressResult = {
	readonly run: SightRun;
	readonly verdict: "hit" | "wrong" | "ignored";
	readonly finished: boolean;
};

export const SIGHT_DIFFICULTIES: {
	label: string;
	value: SightDifficulty;
}[] = [
	{ label: "Beginner", value: "beginner" },
	{ label: "Easy", value: "easy" },
	{ label: "Intermediate", value: "intermediate" },
];

export const isSightDifficulty = (value: string): value is SightDifficulty =>
	value === "beginner" || value === "easy" || value === "intermediate";

const BEATS_PER_BAR = 4;
const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]);
const BEGINNER_POOL = [60, 62, 64, 65, 67] as const;
const EASY_POOL = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77] as const;
const INTERMEDIATE_RIGHT_POOL = [
	60, 62, 64, 65, 66, 67, 69, 71, 72, 73, 74, 76, 77,
] as const;
const INTERMEDIATE_LEFT_POOL = [48, 50, 52, 53, 55, 57] as const;
const INTERMEDIATE_ACCIDENTALS = [66, 73] as const;

const BEGINNER_RHYTHMS = [
	[1, 1, 1, 1],
	[2, 1, 1],
	[1, 2, 1],
	[1, 1, 2],
	[2, 2],
] as const;

const EASY_RHYTHMS = [
	[0.5, 0.5, 1, 1, 1],
	[1, 0.5, 0.5, 1, 1],
	[1, 1, 0.5, 0.5, 1],
	[2, 0.5, 0.5, 1],
	[1, 0.5, 0.5, 2],
	[0.5, 0.5, 0.5, 0.5, 1, 1],
] as const;

const INTERMEDIATE_RHYTHMS = [
	[1, 0.5, 0.5, 1, 1],
	[0.5, 0.5, 1, 0.5, 0.5, 1],
	[1, 0.5, 0.5, 2],
	[2, 0.5, 0.5, 1],
	[1, 0.5, 0.5, 0.5, 0.5, 1],
] as const;

const SIGHT_META: Record<
	SightDifficulty,
	{
		readonly bars: number;
		readonly bpm: number;
		readonly difficulty: PieceDifficulty;
		readonly origin: string;
		readonly blurb: string;
	}
> = {
	beginner: {
		bars: 2,
		bpm: 72,
		difficulty: "First notes",
		origin: "C position",
		blurb: "Stepwise melody in C position with quarter and half notes.",
	},
	easy: {
		bars: 3,
		bpm: 84,
		difficulty: "Easy",
		origin: "Treble reading",
		blurb: "Wider treble melody with simple eighth-note rhythms.",
	},
	intermediate: {
		bars: 4,
		bpm: 96,
		difficulty: "Getting there",
		origin: "Grand staff",
		blurb: "Two-hand grand staff with leaps and accidentals.",
	},
};

export const normalizeSightSeed = (seed: number): number =>
	Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 0;

export const randomSightSeed = (): number =>
	Math.floor(Math.random() * 0x100000000) >>> 0;

const seededRandom = (seed: number): (() => number) => {
	let state = normalizeSightSeed(seed);
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 0x100000000;
	};
};

const pick = <T>(items: readonly T[], fallback: T, random: () => number): T => {
	const index = Math.min(
		items.length - 1,
		Math.max(0, Math.floor(random() * items.length)),
	);
	return items[index] ?? fallback;
};

const randInt = (random: () => number, min: number, max: number): number => {
	const span = max - min + 1;
	return min + Math.min(span - 1, Math.max(0, Math.floor(random() * span)));
};

const rhythmsForBar = (
	random: () => number,
	patterns: readonly (readonly number[])[],
): readonly number[] => pick(patterns, patterns[0] ?? [4], random);

const buildRightHandNotes = (
	rhythms: readonly (readonly number[])[],
	pitches: readonly number[],
): PieceNote[] => {
	const notes: PieceNote[] = [];
	let pitchIndex = 0;
	for (let bar = 0; bar < rhythms.length; bar += 1) {
		let beat = bar * BEATS_PER_BAR;
		for (const duration of rhythms[bar] ?? []) {
			notes.push({
				midi: pitches[pitchIndex] ?? 60,
				start: beat,
				duration,
				hand: "right",
			});
			pitchIndex += 1;
			beat += duration;
		}
	}
	return notes;
};

const beginnerPitches = (count: number, random: () => number): number[] => {
	const pitches: number[] = [];
	let index = 0;
	for (let step = 0; step < count; step += 1) {
		if (step > 0) {
			const delta = pick([-1, 1] as const, 1, random);
			let next = index + delta;
			if (next < 0) next = 1;
			if (next >= BEGINNER_POOL.length) next = BEGINNER_POOL.length - 2;
			index = next;
		}
		pitches.push(BEGINNER_POOL[index] ?? 60);
	}
	return pitches;
};

const easyPitches = (count: number, random: () => number): number[] => {
	const pitches: number[] = [];
	let index = randInt(random, 0, EASY_POOL.length - 1);
	for (let step = 0; step < count; step += 1) {
		if (step > 0) {
			const delta = pick([-2, -1, 1, 2] as const, 1, random);
			let next = index + delta;
			if (next < 0) next = Math.min(EASY_POOL.length - 1, -next + 1);
			if (next >= EASY_POOL.length) next = EASY_POOL.length - 2;
			index = next;
		}
		pitches.push(EASY_POOL[index] ?? 60);
	}
	return pitches;
};

const intermediatePitches = (count: number, random: () => number): number[] => {
	const pitches: number[] = [];
	let index = 0;
	for (let step = 0; step < count; step += 1) {
		if (step === 0) {
			pitches.push(INTERMEDIATE_RIGHT_POOL[0] ?? 60);
			continue;
		}
		if (step === 1) {
			const leap = pick(
				INTERMEDIATE_RIGHT_POOL.filter((midi) => midi >= 65),
				67,
				random,
			);
			const leapIndex = INTERMEDIATE_RIGHT_POOL.indexOf(leap);
			index = leapIndex >= 0 ? leapIndex : 1;
			pitches.push(leap);
			continue;
		}
		const delta = pick([-3, -2, -1, 1, 2, 3] as const, 1, random);
		index = Math.max(
			0,
			Math.min(INTERMEDIATE_RIGHT_POOL.length - 1, index + delta),
		);
		pitches.push(INTERMEDIATE_RIGHT_POOL[index] ?? 60);
	}
	if (
		!pitches.some((midi) => !WHITE_PITCH_CLASSES.has(midi % 12)) &&
		pitches.length > 2
	) {
		const accidentalIndex = randInt(random, 2, pitches.length - 1);
		pitches[accidentalIndex] = pick(INTERMEDIATE_ACCIDENTALS, 66, random);
	}
	return pitches;
};

const countRhythm = (rhythms: readonly (readonly number[])[]): number =>
	rhythms.reduce((total, rhythm) => total + rhythm.length, 0);

const buildNotes = (
	difficulty: SightDifficulty,
	random: () => number,
): readonly PieceNote[] => {
	if (difficulty === "beginner") {
		const rhythms = Array.from({ length: 2 }, () =>
			rhythmsForBar(random, BEGINNER_RHYTHMS),
		);
		const notes = buildRightHandNotes(
			rhythms,
			beginnerPitches(countRhythm(rhythms), random),
		);
		return notes.sort((left, right) => left.start - right.start);
	}
	if (difficulty === "easy") {
		const rhythms = Array.from({ length: 3 }, () =>
			rhythmsForBar(random, EASY_RHYTHMS),
		);
		const notes = buildRightHandNotes(
			rhythms,
			easyPitches(countRhythm(rhythms), random),
		);
		return notes.sort((left, right) => left.start - right.start);
	}
	const rhythms = Array.from({ length: 4 }, () =>
		rhythmsForBar(random, INTERMEDIATE_RHYTHMS),
	);
	const rightNotes = buildRightHandNotes(
		rhythms,
		intermediatePitches(countRhythm(rhythms), random),
	);
	const leftNotes: PieceNote[] = Array.from({ length: 4 }, (_, bar) => ({
		midi: pick(INTERMEDIATE_LEFT_POOL, 48, random),
		start: bar * BEATS_PER_BAR,
		duration: BEATS_PER_BAR,
		hand: "left" as const,
	}));
	return [...rightNotes, ...leftNotes].sort(
		(left, right) => left.start - right.start || left.midi - right.midi,
	);
};

export const generateSightExercise = (
	difficulty: SightDifficulty,
	seed: number = randomSightSeed(),
): SightExercise => {
	const normalizedSeed = normalizeSightSeed(seed);
	const random = seededRandom(normalizedSeed);
	const meta = SIGHT_META[difficulty];
	const notes = buildNotes(difficulty, random);
	const midis = notes.map((note) => note.midi);
	const range: readonly [number, number] =
		midis.length > 0 ? [Math.min(...midis), Math.max(...midis)] : [60, 60];
	const label =
		difficulty === "beginner"
			? "Beginner"
			: difficulty === "easy"
				? "Easy"
				: "Intermediate";
	const piece: Piece = {
		id: `sight-${difficulty}-${normalizedSeed}`,
		title: `Sight reading · ${label}`,
		composer: "Generated drill",
		origin: meta.origin,
		bpm: meta.bpm,
		beatsPerBar: BEATS_PER_BAR,
		meter: "4/4",
		bars: meta.bars,
		range,
		difficulty: meta.difficulty,
		blurb: meta.blurb,
		tip: "Read the next note before you play it. Aim for 95% for three stars.",
		notes,
	};
	return { seed: normalizedSeed, difficulty, piece };
};

export const initialSightRun = (): SightRun => ({
	stepIndex: 0,
	matched: [],
	hits: 0,
	wrong: 0,
	status: "active",
});

export const totalSightNotes = (steps: readonly PracticeStep[]): number =>
	steps.reduce((total, step) => total + step.midis.length, 0);

export const sightAccuracy = (run: SightRun): number => {
	const attempted = run.hits + run.wrong;
	return attempted === 0 ? 0 : Math.round((run.hits * 100) / attempted);
};

export const pressSightNote = (
	run: SightRun,
	steps: readonly PracticeStep[],
	midi: number,
): SightPressResult => {
	if (run.status !== "active") {
		return { run, verdict: "ignored", finished: false };
	}
	const step = steps[run.stepIndex];
	if (!step) return { run, verdict: "ignored", finished: false };
	if (!step.midis.includes(midi)) {
		return {
			run: { ...run, wrong: run.wrong + 1 },
			verdict: "wrong",
			finished: false,
		};
	}
	if (run.matched.includes(midi)) {
		return { run, verdict: "ignored", finished: false };
	}
	const matched = [...run.matched, midi];
	const matchedSet = new Set(matched);
	const stepComplete = step.midis.every((note) => matchedSet.has(note));
	const nextStep = stepComplete ? run.stepIndex + 1 : run.stepIndex;
	const finished = stepComplete && nextStep >= steps.length;
	return {
		run: {
			...run,
			stepIndex: nextStep,
			matched: stepComplete ? [] : matched,
			hits: run.hits + 1,
			status: finished ? "done" : "active",
		},
		verdict: "hit",
		finished,
	};
};
