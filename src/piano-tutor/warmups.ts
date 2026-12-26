import type { Hand, Piece, PieceNote } from "./pieces";

const sequence = (
	hand: Hand,
	midis: readonly number[],
	step: number,
	duration: number,
): readonly PieceNote[] =>
	midis.map((midi, index) => ({
		midi,
		start: index * step,
		duration,
		hand,
	}));

const repeats = (
	pattern: readonly number[],
	times: number,
): readonly number[] => Array.from({ length: times }, () => pattern).flat();

const rangeOf = (notes: readonly PieceNote[]): readonly [number, number] => {
	const midis = notes.map((note) => note.midi);
	return [Math.min(...midis), Math.max(...midis)];
};

const barsOf = (notes: readonly PieceNote[], beatsPerBar: number): number =>
	Math.max(
		1,
		Math.ceil(
			notes.reduce(
				(most, note) => Math.max(most, note.start + note.duration),
				0,
			) / beatsPerBar,
		),
	);

const SCALE_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0];

const makeScale = (
	id: string,
	title: string,
	rightTonic: number,
	leftTonic: number,
	bpm: number,
	blurb: string,
): Piece => {
	const right = sequence(
		"right",
		SCALE_OFFSETS.map((offset) => rightTonic + offset),
		1,
		1,
	);
	const left = sequence(
		"left",
		SCALE_OFFSETS.map((offset) => leftTonic + offset),
		1,
		1,
	);
	const notes = [...right, ...left];
	return {
		id,
		title,
		composer: "Daily warm-up",
		origin: "Major scale · both hands",
		bpm,
		beatsPerBar: 4,
		bars: barsOf(notes, 4),
		range: rangeOf(notes),
		difficulty: "Easy",
		blurb,
		tip: "Play both hands together at the same speed, one note per beat. Keep the left hand as light as the right.",
		notes,
	};
};

const makeArpeggio = (): Piece => {
	const offsets = [0, 4, 7, 12, 7, 4, 0];
	const right = sequence(
		"right",
		repeats(offsets, 2).map((offset) => 60 + offset),
		0.5,
		0.5,
	);
	const left = sequence(
		"left",
		repeats(offsets, 2).map((offset) => 48 + offset),
		0.5,
		0.5,
	);
	const notes = [...right, ...left];
	return {
		id: "warmup-c-arpeggio",
		title: "C Major Arpeggio",
		composer: "Daily warm-up",
		origin: "Arpeggio · both hands",
		bpm: 90,
		beatsPerBar: 4,
		bars: barsOf(notes, 4),
		range: rangeOf(notes),
		difficulty: "Easy",
		blurb: "Broken C major chords climbing and falling in eighth notes.",
		tip: "The hand rocks from C to E to G to the octave. Keep every eighth note even and let the thumb pass under quietly.",
		notes,
	};
};

const makeFiveFinger = (): Piece => {
	const pattern = [0, 2, 4, 5, 7, 5, 4, 2, 0];
	const right = sequence(
		"right",
		pattern.map((offset) => 60 + offset),
		0.5,
		0.5,
	);
	const left = sequence(
		"left",
		pattern.map((offset) => 48 + offset),
		0.5,
		0.5,
	);
	const notes = [...right, ...left];
	return {
		id: "warmup-five-finger",
		title: "Five-Finger Warm-Up in C",
		composer: "Daily warm-up",
		origin: "Position warm-up · both hands",
		bpm: 72,
		beatsPerBar: 4,
		bars: barsOf(notes, 4),
		range: rangeOf(notes),
		difficulty: "First notes",
		blurb: "A gentle C–D–E–F–G walk up and down for each hand.",
		tip: "One finger per key: thumb on C, index on D, middle on E, ring on F, little finger on G. Keep the wrists relaxed.",
		notes,
	};
};

const makeProgression = (): Piece => {
	const rightChords: readonly (readonly number[])[] = [
		[60, 64, 67],
		[60, 65, 69],
		[59, 62, 67],
		[60, 64, 67],
	];
	const leftChords: readonly (readonly number[])[] = [
		[48, 52, 55],
		[41, 45, 48],
		[43, 47, 50],
		[48, 52, 55],
	];
	const chordNotes = (
		hand: Hand,
		chords: readonly (readonly number[])[],
	): readonly PieceNote[] =>
		chords.flatMap((midis, index) =>
			midis.map((midi) => ({
				midi,
				start: index * 4,
				duration: 4,
				hand,
			})),
		);
	const notes = [
		...chordNotes("right", rightChords),
		...chordNotes("left", leftChords),
	];
	return {
		id: "warmup-chord-progression",
		title: "Chord Progression in C",
		composer: "Daily warm-up",
		origin: "I–IV–V–I · both hands",
		bpm: 80,
		beatsPerBar: 4,
		bars: barsOf(notes, 4),
		range: rangeOf(notes),
		difficulty: "Easy",
		blurb: "The four chords behind countless songs: C, F, G and back to C.",
		tip: "Hold each chord for a whole bar. Listen for how G pulls back home to C.",
		notes,
	};
};

export const warmupPieces: readonly Piece[] = [
	makeFiveFinger(),
	makeScale(
		"warmup-c-scale",
		"C Major Scale",
		60,
		48,
		80,
		"One octave up and down in C with both hands.",
	),
	makeScale(
		"warmup-g-scale",
		"G Major Scale",
		67,
		55,
		84,
		"One octave up and down in G — remember F♯ in both hands.",
	),
	makeScale(
		"warmup-d-scale",
		"D Major Scale",
		62,
		50,
		84,
		"One octave up and down in D — remember F♯ and C♯ in both hands.",
	),
	makeArpeggio(),
	makeProgression(),
];
