import type { Hand } from "./pieces";

export type AbcRawNote = {
	readonly midi: number;
	readonly start: number;
	readonly duration: number;
	readonly hand?: Hand;
};

export type ParsedAbc =
	| {
			readonly ok: true;
			readonly notes: readonly AbcRawNote[];
			readonly bpm: number | null;
			readonly beatsPerBar: number;
			readonly meter: string | null;
			readonly title: string | null;
	  }
	| { readonly ok: false; readonly error: string };

const LETTER_SEMITONES: Readonly<Record<string, number>> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
};
const SHARP_LETTERS = ["F", "C", "G", "D", "A", "E", "B"] as const;
const FLAT_LETTERS = ["B", "E", "A", "D", "G", "C", "F"] as const;
const MAJOR_FIFTHS: Readonly<Record<string, number>> = {
	C: 0,
	G: 1,
	D: 2,
	A: 3,
	E: 4,
	B: 5,
	"F#": 6,
	"C#": 7,
	F: -1,
	Bb: -2,
	Eb: -3,
	Ab: -4,
	Db: -5,
	Gb: -6,
	Cb: -7,
};
const MINOR_FIFTHS: Readonly<Record<string, number>> = {
	A: 0,
	E: 1,
	B: 2,
	"F#": 3,
	"C#": 4,
	"G#": 5,
	"D#": 6,
	"A#": 7,
	D: -1,
	G: -2,
	C: -3,
	F: -4,
	Bb: -5,
	Eb: -6,
	Ab: -7,
};

type AbcEvent = {
	readonly midi: number;
	readonly offset: number;
	duration: number;
};

type AbcBar = {
	readonly length: number;
	readonly notes: readonly AbcEvent[];
};

type AbcVoice = {
	readonly id: string;
	readonly bass: boolean;
	readonly lines: readonly string[];
};

const keyShiftsOf = (value: string): Map<string, number> => {
	const match = /^([A-Ga-g])([#b]?)(.*)$/.exec(value.trim());
	const letter = (match?.[1] ?? "C").toUpperCase();
	const accidental = match?.[2] ?? "";
	const rest = (match?.[3] ?? "").trim().toLowerCase();
	const minor = rest.startsWith("m") && !rest.startsWith("maj");
	const tonic = `${letter}${accidental}`;
	const fifths = (minor ? MINOR_FIFTHS[tonic] : MAJOR_FIFTHS[tonic]) ?? 0;
	const shifts = new Map<string, number>();
	if (fifths > 0) {
		for (const name of SHARP_LETTERS.slice(0, Math.min(7, fifths))) {
			shifts.set(name, 1);
		}
	} else if (fifths < 0) {
		for (const name of FLAT_LETTERS.slice(0, Math.min(7, -fifths))) {
			shifts.set(name, -1);
		}
	}
	return shifts;
};

const parseMeterOf = (
	value: string,
): { numerator: number; denominator: number } => {
	const trimmed = value.trim();
	if (trimmed.startsWith("C|")) return { numerator: 2, denominator: 4 };
	if (trimmed.startsWith("C")) return { numerator: 4, denominator: 4 };
	const match = /^(\d+)\s*\/\s*(\d+)/.exec(trimmed);
	const numerator = Number(match?.[1] ?? 4);
	const denominator = Number(match?.[2] ?? 4);
	return {
		numerator: numerator > 0 ? numerator : 4,
		denominator: denominator > 0 ? denominator : 4,
	};
};

const parseTempoOf = (value: string): number | null => {
	const fraction = /(\d+)\s*\/\s*(\d+)\s*=\s*(\d+(?:\.\d+)?)/.exec(value);
	if (fraction) {
		const unit = Number(fraction[1]);
		const denominator = Number(fraction[2]);
		const bpm = Number(fraction[3]);
		if (unit > 0 && denominator > 0 && bpm > 0) {
			return (bpm * (unit * 4)) / denominator;
		}
	}
	const plain = Number(value.trim());
	return Number.isFinite(plain) && plain > 0 ? plain : null;
};

const stripComment = (line: string): string => {
	const index = line.indexOf("%");
	return index < 0 ? line : line.slice(0, index);
};

export const parseAbc = (text: string): ParsedAbc => {
	if (!/^\s*X\s*:/m.test(text) && !/^\s*K\s*:/m.test(text)) {
		return {
			ok: false,
			error: "That doesn't look like an ABC tune (no X: or K: header).",
		};
	}
	let title: string | null = null;
	let keyShifts = new Map<string, number>();
	let meter = { numerator: 4, denominator: 4 };
	let unitDenominator: number | null = null;
	let bpm: number | null = null;
	const voices: AbcVoice[] = [];
	let current: { id: string; bass: boolean; lines: string[] } | null = null;
	for (const rawLine of text.replace(/\r/g, "").split("\n")) {
		const line = stripComment(rawLine).trim();
		if (line.length === 0) continue;
		if (line.startsWith("%%")) continue;
		if (/^V\s*:/.test(line)) {
			const match = /^V\s*:\s*(\S+)(.*)$/.exec(line);
			const rest = match?.[2] ?? "";
			const clef = /clef\s*=\s*([A-Za-z0-9+-]+)/i.exec(rest)?.[1] ?? "";
			current = {
				id: match?.[1] ?? String(voices.length + 1),
				bass: clef.toLowerCase().startsWith("bass"),
				lines: [],
			};
			voices.push(current);
			continue;
		}
		const fieldMatch = /^([A-Za-z])\s*:(.*)$/.exec(line);
		if (fieldMatch) {
			const field = (fieldMatch[1] ?? "").toUpperCase();
			const value = (fieldMatch[2] ?? "").trim();
			if (field === "T" && !title) title = value || null;
			if (field === "M") meter = parseMeterOf(value);
			if (field === "L") {
				const unit = /^1\s*\/\s*(\d+)/.exec(value);
				unitDenominator = unit ? Number(unit[1]) : null;
			}
			if (field === "Q") bpm = parseTempoOf(value);
			if (field === "K") keyShifts = keyShiftsOf(value);
			continue;
		}
		if (!current) {
			current = { id: "1", bass: false, lines: [] };
			voices.push(current);
		}
		current.lines.push(line);
	}
	const active = voices.filter(
		(voice) => voice.lines.join("").trim().length > 0,
	);
	if (active.length === 0) {
		return { ok: false, error: "No notes found in that ABC tune." };
	}
	const beatsPerBar = (meter.numerator * 4) / meter.denominator;
	const unit = unitDenominator ?? (meter.denominator === 8 ? 8 : 4);
	const unitBeats = 4 / unit;
	const parsedVoices = active.map((voice) => {
		const music = voice.lines.join(" ");
		const bars: AbcBar[] = [];
		let notes: AbcEvent[] = [];
		let cursor = 0;
		let tieNote: AbcEvent | null = null;
		let repeatStart = 0;
		let endingOneStart: number | null = null;
		const accidentalInBar = new Map<string, number>();
		const finishBar = () => {
			if (notes.length > 0 || cursor > 0.01) {
				bars.push({ length: cursor, notes });
			}
			notes = [];
			cursor = 0;
			accidentalInBar.clear();
		};
		let i = 0;
		const readLength = (): number => {
			let number = 0;
			let hasNumber = false;
			while (i < music.length && /\d/.test(music[i] ?? "")) {
				number = number * 10 + Number(music[i]);
				i++;
				hasNumber = true;
			}
			let multiplier = hasNumber ? number : 1;
			if (music[i] === "/") {
				i++;
				let denominatorDigits = "";
				while (i < music.length && /\d/.test(music[i] ?? "")) {
					denominatorDigits += music[i];
					i++;
				}
				if (denominatorDigits.length > 0) {
					multiplier /= Number(denominatorDigits);
				} else {
					let slashes = 1;
					while (music[i] === "/") {
						slashes++;
						i++;
					}
					multiplier /= 2 ** slashes;
				}
			}
			return multiplier * unitBeats;
		};
		const readPitch = (): number | null => {
			let accidental = "";
			while (i < music.length && "^_=".includes(music[i] ?? "")) {
				accidental += music[i];
				i++;
			}
			const letter = music[i] ?? "";
			if (!/[A-Ga-g]/.test(letter)) return null;
			i++;
			const upper = letter.toUpperCase();
			let octave = letter === upper ? 4 : 5;
			while (music[i] === ",") {
				octave -= 1;
				i++;
			}
			while (music[i] === "'") {
				octave += 1;
				i++;
			}
			let shift = 0;
			if (accidental.length > 0) {
				if (accidental[0] === "^") shift = accidental.length;
				else if (accidental[0] === "_") shift = -accidental.length;
				else shift = 0;
				accidentalInBar.set(`${upper}${octave}`, shift);
			} else {
				shift =
					accidentalInBar.get(`${upper}${octave}`) ?? keyShifts.get(upper) ?? 0;
			}
			return (octave + 1) * 12 + (LETTER_SEMITONES[upper] ?? 0) + shift;
		};
		const pushNote = (midi: number, duration: number, tied: boolean) => {
			if (tieNote && tieNote.midi === midi) {
				tieNote.duration += duration;
				if (!tied) tieNote = null;
				return;
			}
			tieNote = null;
			const event: AbcEvent = { midi, offset: cursor, duration };
			notes.push(event);
			if (tied) tieNote = event;
		};
		while (i < music.length) {
			const ch = music[i] ?? "";
			if (/\s/.test(ch)) {
				i++;
				continue;
			}
			if (ch === "!" || ch === "+") {
				const end = music.indexOf(ch, i + 1);
				i = end < 0 ? music.length : end + 1;
				continue;
			}
			if (ch === '"') {
				const end = music.indexOf('"', i + 1);
				i = end < 0 ? music.length : end + 1;
				continue;
			}
			if (ch === "{") {
				const end = music.indexOf("}", i + 1);
				i = end < 0 ? music.length : end + 1;
				continue;
			}
			if (ch === "|" || ch === ":" || ch === "]") {
				let sawRepeatEnd = false;
				let sawRepeatStart = false;
				const barStart = i;
				while (i < music.length) {
					const pair = music.slice(i, i + 2);
					if (pair === ":|") {
						sawRepeatEnd = true;
						i += 2;
						continue;
					}
					if (pair === "|:") {
						sawRepeatStart = true;
						i += 2;
						continue;
					}
					if (pair === "::") {
						sawRepeatEnd = true;
						sawRepeatStart = true;
						i += 2;
						continue;
					}
					if (/[|\]]/.test(music[i] ?? "")) {
						i++;
						continue;
					}
					break;
				}
				if (i > barStart && /[0-9]/.test(music[i] ?? "")) {
					const ending = /^[0-9,.-]+/.exec(music.slice(i));
					if (ending) {
						i += ending[0].length;
						finishBar();
						if (ending[0].split(",").includes("1")) {
							endingOneStart = bars.length;
						}
						if (sawRepeatEnd) {
							const from = repeatStart;
							const to = endingOneStart ?? bars.length;
							if (bars.length < 400) {
								for (let index = from; index < to; index++) {
									const bar = bars[index];
									if (!bar) continue;
									bars.push({
										length: bar.length,
										notes: bar.notes.map((note) => ({
											...note,
										})),
									});
								}
							}
							tieNote = null;
							endingOneStart = null;
							repeatStart = sawRepeatStart ? bars.length : 0;
						}
						if (sawRepeatStart) repeatStart = bars.length;
						continue;
					}
				}
				finishBar();
				if (sawRepeatEnd) {
					const from = repeatStart;
					const to = endingOneStart ?? bars.length;
					if (bars.length < 400) {
						for (let index = from; index < to; index++) {
							const bar = bars[index];
							if (!bar) continue;
							bars.push({
								length: bar.length,
								notes: bar.notes.map((note) => ({ ...note })),
							});
						}
					}
					tieNote = null;
					endingOneStart = null;
					repeatStart = sawRepeatStart ? bars.length : 0;
				}
				if (sawRepeatStart) repeatStart = bars.length;
				continue;
			}
			if (ch === "[") {
				const endingMatch = /^\[([0-9,.-]+)\]?/.exec(music.slice(i));
				if (endingMatch) {
					i += endingMatch[0].length;
					finishBar();
					if (endingMatch[1]?.split(",").includes("1")) {
						endingOneStart = bars.length;
					}
					continue;
				}
			}
			if (ch === "[") {
				if (/^\[[A-Za-z]\s*:/.test(music.slice(i, i + 5))) {
					const end = music.indexOf("]", i + 1);
					i = end < 0 ? music.length : end + 1;
					continue;
				}
				i++;
				const pitches: number[] = [];
				while (i < music.length && music[i] !== "]") {
					const inner = music[i] ?? "";
					if (/\s/.test(inner)) {
						i++;
						continue;
					}
					if (/[A-Ga-g^_=]/.test(inner)) {
						const pitch = readPitch();
						if (pitch !== null) pitches.push(pitch);
						continue;
					}
					i++;
				}
				if (music[i] === "]") i++;
				const duration = readLength();
				if (pitches.length > 0 && duration > 0) {
					tieNote = null;
					for (const midi of pitches) {
						notes.push({ midi, offset: cursor, duration });
					}
					cursor += duration;
				}
				continue;
			}
			if (/[A-Ga-g^_=]/.test(ch)) {
				const pitch = readPitch();
				const duration = readLength();
				let tied = false;
				if (music[i] === "-") {
					tied = true;
					i++;
				}
				if (pitch !== null && duration > 0) {
					pushNote(pitch, duration, tied);
					cursor += duration;
				}
				continue;
			}
			if (/[zxZX]/.test(ch)) {
				i++;
				const duration = readLength();
				if (duration > 0) cursor += duration;
				continue;
			}
			i++;
		}
		finishBar();
		return { voice, bars };
	});
	const firstLengths = parsedVoices
		.map((entry) => entry.bars[0]?.length ?? 0)
		.filter((length) => length > 0.01 && length < beatsPerBar - 0.01);
	const pickupPad =
		firstLengths.length > 0 ? beatsPerBar - Math.max(...firstLengths) : 0;
	const raw: AbcRawNote[] = [];
	const multiple = parsedVoices.length > 1;
	const anyBass = parsedVoices.some((entry) => entry.voice.bass);
	parsedVoices.forEach((entry, voiceIndex) => {
		const hand: Hand | undefined = multiple
			? anyBass
				? entry.voice.bass
					? "left"
					: "right"
				: voiceIndex === 0
					? "right"
					: "left"
			: undefined;
		entry.bars.forEach((bar, barIndex) => {
			const base = barIndex === 0 ? pickupPad : barIndex * beatsPerBar;
			for (const note of bar.notes) {
				raw.push(
					hand
						? {
								midi: note.midi,
								start: base + note.offset,
								duration: note.duration,
								hand,
							}
						: {
								midi: note.midi,
								start: base + note.offset,
								duration: note.duration,
							},
				);
			}
		});
	});
	if (raw.length === 0) {
		return { ok: false, error: "No notes found in that ABC tune." };
	}
	const meterLabel =
		meter.denominator === 4 && (meter.numerator === 3 || meter.numerator === 4)
			? null
			: `${meter.numerator}/${meter.denominator}`;
	return {
		ok: true,
		notes: raw,
		bpm,
		beatsPerBar,
		meter: meterLabel,
		title,
	};
};
