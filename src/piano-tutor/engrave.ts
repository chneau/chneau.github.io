import {
	Accidental,
	BarlineType,
	Beam,
	Dot,
	Flow,
	Formatter,
	Renderer,
	Stave,
	StaveConnector,
	StaveNote,
	StaveTie,
	Voice,
} from "vexflow";
import {
	groupSteps,
	octaveOf,
	type Piece,
	type PieceNote,
	pitchClass,
	pitchLetter,
} from "./pieces";

export type EngraveSpot = {
	readonly x: number;
	readonly y: number;
	readonly top: number;
	readonly bottom: number;
};

export type EngraveSection = {
	readonly firstBar: number;
	readonly lastBar: number;
};

export type EngraveResult = {
	readonly width: number;
	readonly height: number;
	readonly systemHeight: number;
	readonly grand: boolean;
	readonly spots: readonly EngraveSpot[];
	readonly labels: readonly (Element | null)[];
};

type PickTarget = {
	readonly group: SVGElement;
	readonly beat: number;
	readonly bar: number;
	readonly midi: number;
};

type Clef = "treble" | "bass";

const STANDARD_VALUES = [
	4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125,
] as const;
const DOTTED_VALUES = new Set<number>([3, 1.5, 0.75, 0.375]);
const BEAMABLE = new Set<number>([0.75, 0.5, 0.375, 0.25, 0.125]);
const SHARP_ORDER = [6, 1, 8, 3, 10, 5, 11] as const;
const SHARP_CLASSES = new Set([1, 3, 6, 8, 10]);
const KEY_SIGNATURES = ["C", "G", "D", "A", "E", "B", "F#", "C#"] as const;
const LETTER_OF_PC: readonly string[] = [
	"c",
	"c",
	"d",
	"d",
	"e",
	"f",
	"f",
	"g",
	"g",
	"a",
	"a",
	"b",
];
const SHARP_OF_NATURAL: Readonly<Record<number, number>> = {
	0: 1,
	2: 3,
	5: 6,
	7: 8,
	9: 10,
};
const VALUE_CODES: Readonly<Record<string, string>> = {
	"4": "w",
	"3": "hd",
	"2": "h",
	"1.5": "qd",
	"1": "q",
	"0.75": "8d",
	"0.5": "8",
	"0.375": "16d",
	"0.25": "16",
	"0.125": "32",
};
const SVG_NS = "http://www.w3.org/2000/svg";
const LINE_DISTANCE = 14;
const NOTE_SCALE = Flow.NOTATION_FONT_SCALE * (LINE_DISTANCE / 12);
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const GRAND_STAVE_OFFSET = 110;
const DIATONIC_STEP: readonly number[] = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

Flow.STAVE_LINE_DISTANCE = LINE_DISTANCE;

type EngraveEvent =
	| {
			readonly kind: "note";
			readonly pos: number;
			readonly value: number;
			readonly midis: readonly number[];
			readonly stepBeat: number;
			readonly continuation: boolean;
			readonly chain: number;
	  }
	| {
			readonly kind: "rest";
			readonly pos: number;
			readonly value: number;
	  };

type VoiceChord = {
	readonly start: number;
	readonly duration: number;
	readonly midis: number[];
};

type StaffPlan = {
	readonly clef: Clef;
	readonly voices: readonly VoiceChord[][];
	readonly events: readonly EngraveEvent[][][];
};

const decompose = (value: number): number[] => {
	const parts: number[] = [];
	let rest = value;
	for (const step of STANDARD_VALUES) {
		while (rest >= step - 1e-6) {
			parts.push(step);
			rest -= step;
		}
	}
	return parts;
};

const chordsOf = (notes: readonly PieceNote[]): VoiceChord[] => {
	const sorted = [...notes].sort(
		(left, right) =>
			left.start - right.start ||
			left.duration - right.duration ||
			left.midi - right.midi,
	);
	const chords: VoiceChord[] = [];
	for (const note of sorted) {
		const last = chords[chords.length - 1];
		if (
			last &&
			Math.abs(last.start - note.start) < 1e-3 &&
			Math.abs(last.duration - note.duration) < 1e-3
		) {
			if (!last.midis.includes(note.midi)) {
				last.midis.push(note.midi);
			}
			continue;
		}
		chords.push({
			start: note.start,
			duration: note.duration,
			midis: [note.midi],
		});
	}
	chords.sort(
		(left, right) =>
			left.start - right.start ||
			left.duration - right.duration ||
			(left.midis[0] ?? 0) - (right.midis[0] ?? 0),
	);
	for (const chord of chords) {
		chord.midis.sort((left, right) => left - right);
	}
	return chords;
};

const splitVoices = (chords: readonly VoiceChord[]): VoiceChord[][] => {
	const lanes: { end: number; chords: VoiceChord[] }[] = [];
	for (const chord of chords) {
		const lane = lanes.find((entry) => chord.start >= entry.end - 1e-3);
		if (lane) {
			lane.chords.push(chord);
			lane.end = Math.max(lane.end, chord.start + chord.duration);
		} else {
			lanes.push({ end: chord.start + chord.duration, chords: [chord] });
		}
	}
	return lanes.map((lane) => lane.chords);
};

const buildVoiceEvents = (
	chords: readonly VoiceChord[],
	barCount: number,
	bpb: number,
): EngraveEvent[][] => {
	const bars: EngraveEvent[][] = Array.from({ length: barCount }, () => []);
	const coverage: Array<Array<{ start: number; end: number }>> = Array.from(
		{ length: barCount },
		() => [],
	);
	chords.forEach((chord, chain) => {
		let t = chord.start;
		let remaining = chord.duration;
		let first = true;
		while (remaining > 1e-6) {
			const barIndex = Math.min(barCount - 1, Math.floor(t / bpb + 1e-6));
			const barEnd = (barIndex + 1) * bpb;
			const length = Math.min(remaining, barEnd - t);
			const offset = t - barIndex * bpb;
			coverage[barIndex]?.push({ start: offset, end: offset + length });
			let pos = offset;
			for (const value of decompose(length)) {
				bars[barIndex]?.push({
					kind: "note",
					pos,
					value,
					midis: chord.midis,
					stepBeat: chord.start,
					continuation: !(first && pos === offset),
					chain,
				});
				pos += value;
				first = false;
			}
			first = false;
			t += length;
			remaining -= length;
		}
	});
	for (let bar = 0; bar < barCount; bar++) {
		const spans = (coverage[bar] ?? []).sort(
			(left, right) => left.start - right.start,
		);
		let cursor = 0;
		const pushGap = (gap: number) => {
			for (const value of decompose(gap)) {
				bars[bar]?.push({ kind: "rest", pos: cursor, value });
				cursor += value;
			}
		};
		for (const span of spans) {
			if (span.start - cursor > 0.02) pushGap(span.start - cursor);
			cursor = Math.max(cursor, span.end);
		}
		if (bpb - cursor > 0.02) pushGap(bpb - cursor);
	}
	return bars.map((events) =>
		events.sort((left, right) => left.pos - right.pos),
	);
};

const planStaff = (
	notes: readonly PieceNote[],
	clef: Clef,
	barCount: number,
	bpb: number,
): StaffPlan => {
	const voiceChords = splitVoices(chordsOf(notes));
	if (voiceChords.length === 0) voiceChords.push([]);
	return {
		clef,
		voices: voiceChords,
		events: voiceChords.map((voice) => buildVoiceEvents(voice, barCount, bpb)),
	};
};

const keySetFor = (piece: Piece): { name: string; classes: Set<number> } => {
	const counts = new Map<number, number>();
	for (const note of piece.notes) {
		const pc = pitchClass(note.midi);
		counts.set(pc, (counts.get(pc) ?? 0) + 1);
	}
	let bestCount = 0;
	let bestCost = Number.POSITIVE_INFINITY;
	for (let count = 0; count <= SHARP_ORDER.length; count++) {
		const classes = new Set<number>(SHARP_ORDER.slice(0, count));
		let cost = 0;
		for (const [pc, uses] of counts) {
			if (SHARP_CLASSES.has(pc)) {
				if (!classes.has(pc)) cost += uses;
			} else {
				const sharpPc = SHARP_OF_NATURAL[pc];
				if (sharpPc !== undefined && classes.has(sharpPc)) cost += uses;
			}
		}
		if (cost < bestCost) {
			bestCost = cost;
			bestCount = count;
		}
	}
	return {
		name: KEY_SIGNATURES[Math.min(7, bestCount)] ?? "C",
		classes: new Set(SHARP_ORDER.slice(0, bestCount)),
	};
};

const vexKeyOf = (midi: number): string =>
	`${LETTER_OF_PC[pitchClass(midi)] ?? "c"}${SHARP_CLASSES.has(pitchClass(midi)) ? "#" : ""}/${octaveOf(midi)}`;

const accidentalOf = (
	midi: number,
	keyClasses: ReadonlySet<number>,
): string | null => {
	const pc = pitchClass(midi);
	if (SHARP_CLASSES.has(pc)) return keyClasses.has(pc) ? null : "#";
	const sharpPc = SHARP_OF_NATURAL[pc];
	return sharpPc !== undefined && keyClasses.has(sharpPc) ? "n" : null;
};

const WHITE_KEY_LABEL = "#2563eb";
const BLACK_KEY_LABEL = "#e08600";

const appendLabel = (
	svg: Element,
	text: string,
	x: number,
	y: number,
	tricky: boolean,
): Element => {
	const fill = text.includes("♯") ? BLACK_KEY_LABEL : WHITE_KEY_LABEL;
	const group = document.createElementNS(SVG_NS, "g");
	const pill = document.createElementNS(SVG_NS, "rect");
	pill.setAttribute("x", (x - 12).toFixed(1));
	pill.setAttribute("y", (y - 12).toFixed(1));
	pill.setAttribute("width", "24");
	pill.setAttribute("height", "24");
	pill.setAttribute("rx", "12");
	pill.setAttribute("fill", fill);
	pill.setAttribute("data-base", fill);
	if (tricky) {
		pill.setAttribute("data-tricky", "1");
		pill.setAttribute("stroke", "#e5484d");
		pill.setAttribute("stroke-width", "1.8");
	}
	const label = document.createElementNS(SVG_NS, "text");
	label.setAttribute("x", x.toFixed(1));
	label.setAttribute("y", (y + 0.5).toFixed(1));
	label.setAttribute("text-anchor", "middle");
	label.setAttribute("dominant-baseline", "central");
	label.setAttribute("font-family", FONT);
	label.setAttribute("font-weight", "700");
	label.setAttribute("font-size", "11.5");
	label.setAttribute("fill", "#ffffff");
	label.textContent = text;
	group.appendChild(pill);
	group.appendChild(label);
	svg.appendChild(group);
	return pill;
};

const appendHeader = (svg: Element, piece: Piece, tempoBpm?: number): void => {
	const node = document.createElementNS(SVG_NS, "text");
	node.setAttribute("x", "18");
	node.setAttribute("y", "26");
	node.setAttribute("font-family", FONT);
	node.setAttribute("font-weight", "700");
	node.setAttribute("font-size", "19");
	node.setAttribute("fill", "#f5f6f8");
	node.textContent = `♩ = ${tempoBpm ?? piece.bpm}`;
	svg.appendChild(node);
};

const SHEET_SCALE = 1.45;
const PRINT_WIDTH = 814;
const PRINT_MAX_HEIGHT = 1040;

const diatonicOf = (midi: number): number =>
	Math.floor(midi / 12) * 7 + (DIATONIC_STEP[pitchClass(midi)] ?? 0);

const hasLeftAndRight = (piece: Piece): boolean =>
	piece.notes.some((note) => note.hand === "left") &&
	piece.notes.some((note) => note.hand !== "left");

const singleClefOf = (piece: Piece): Clef =>
	piece.notes.some((note) => note.hand === "left") &&
	!piece.notes.some((note) => note.hand !== "left")
		? "bass"
		: "treble";

const lowestBassSteps = (piece: Piece): number => {
	const lowestBass = piece.notes
		.filter((note) => note.hand === "left")
		.reduce((low, note) => Math.min(low, note.midi), Number.POSITIVE_INFINITY);
	return Number.isFinite(lowestBass)
		? Math.max(0, diatonicOf(43) - diatonicOf(lowestBass))
		: 0;
};

const lowestTrebleSteps = (piece: Piece): number => {
	const lowest = piece.notes.reduce(
		(low, note) => Math.min(low, note.midi),
		Number.POSITIVE_INFINITY,
	);
	return Number.isFinite(lowest)
		? Math.max(0, diatonicOf(64) - diatonicOf(lowest))
		: 0;
};

const highestTrebleStepsAbove = (piece: Piece, grand: boolean): number => {
	const highest = piece.notes
		.filter((note) => !grand || note.hand !== "left")
		.reduce(
			(high, note) => Math.max(high, note.midi),
			Number.NEGATIVE_INFINITY,
		);
	return Number.isFinite(highest)
		? Math.max(0, diatonicOf(highest) - diatonicOf(77))
		: 0;
};

const highestBassStepsAbove = (piece: Piece): number => {
	const highestBass = piece.notes
		.filter((note) => note.hand === "left")
		.reduce(
			(high, note) => Math.max(high, note.midi),
			Number.NEGATIVE_INFINITY,
		);
	return Number.isFinite(highestBass)
		? Math.max(0, diatonicOf(highestBass) - diatonicOf(57))
		: 0;
};

const topPadFor = (defaultPad: number, highSteps: number): number =>
	Math.max(
		defaultPad,
		18 + highSteps * (LINE_DISTANCE / 2) - 4 * LINE_DISTANCE,
	);

const geometryOf = (
	piece: Piece,
): {
	readonly grand: boolean;
	readonly bassOffset: number;
	readonly topPad: number;
	readonly systemPitch: number;
	readonly bottomExtent: number;
	readonly contentTop: number;
	readonly notationBottom: number;
} => {
	const grand = hasLeftAndRight(piece);
	if (!grand) {
		if (singleClefOf(piece) !== "bass") {
			const lowSteps = lowestTrebleSteps(piece);
			const highSteps = highestTrebleStepsAbove(piece, false);
			const lowestRel = 8 * LINE_DISTANCE + lowSteps * (LINE_DISTANCE / 2);
			const basePitch = lowSteps > 0 ? lowestRel + 4 : LINE_DISTANCE * 8;
			return {
				grand,
				bassOffset: GRAND_STAVE_OFFSET,
				topPad: topPadFor(12, highSteps),
				systemPitch: Math.max(
					basePitch,
					4 * LINE_DISTANCE + 48 + (lowSteps + highSteps) * (LINE_DISTANCE / 2),
				),
				bottomExtent: lowestRel + 42,
				contentTop: 4 * LINE_DISTANCE - highSteps * (LINE_DISTANCE / 2) - 8,
				notationBottom: lowestRel,
			};
		}
		const lowSteps = lowestBassSteps(piece);
		const highSteps = highestBassStepsAbove(piece);
		const lowestRel = 8 * LINE_DISTANCE + lowSteps * (LINE_DISTANCE / 2);
		return {
			grand,
			bassOffset: GRAND_STAVE_OFFSET,
			topPad: topPadFor(28, highSteps),
			systemPitch: Math.max(
				lowestRel + 4,
				4 * LINE_DISTANCE + 48 + (lowSteps + highSteps) * (LINE_DISTANCE / 2),
			),
			bottomExtent: lowestRel + 56,
			contentTop: 4 * LINE_DISTANCE - highSteps * (LINE_DISTANCE / 2) - 8,
			notationBottom: lowestRel,
		};
	}
	const highSteps = highestTrebleStepsAbove(piece, true);
	const bassOffset = Math.max(
		GRAND_STAVE_OFFSET,
		4 * LINE_DISTANCE + 12 + highestBassStepsAbove(piece) * (LINE_DISTANCE / 2),
	);
	const grandLowestRel =
		bassOffset +
		8 * LINE_DISTANCE +
		lowestBassSteps(piece) * (LINE_DISTANCE / 2);
	return {
		grand,
		bassOffset,
		topPad: topPadFor(12, highSteps),
		systemPitch: grandLowestRel + 4 + highSteps * (LINE_DISTANCE / 2),
		bottomExtent: grandLowestRel + 56,
		contentTop: 4 * LINE_DISTANCE - highSteps * (LINE_DISTANCE / 2) - 8,
		notationBottom: grandLowestRel,
	};
};

export const printPagesFor = (
	piece: Piece,
	range?: { readonly startBar: number; readonly endBar: number },
): EngraveSection[] => {
	const { topPad, systemPitch, bottomExtent } = geometryOf(piece);
	const barsPerSystem = PRINT_WIDTH < 520 ? 1 : 2;
	const maxSystems = Math.max(
		1,
		Math.floor((PRINT_MAX_HEIGHT - topPad - bottomExtent) / systemPitch) + 1,
	);
	const barsPerPage = Math.max(1, maxSystems * barsPerSystem);
	const startBar = Math.max(1, Math.min(range?.startBar ?? 1, piece.bars));
	const endBar = Math.max(
		startBar,
		Math.min(range?.endBar ?? piece.bars, piece.bars),
	);
	const totalBars = Math.max(1, endBar - startBar + 1);
	const pageCount = Math.max(1, Math.ceil(totalBars / barsPerPage));
	const barsOnPage = Math.ceil(totalBars / pageCount);
	const pages: EngraveSection[] = [];
	for (let page = 0; page < pageCount; page++) {
		const firstBar = startBar + page * barsOnPage;
		if (firstBar > endBar) break;
		pages.push({
			firstBar,
			lastBar: Math.min(endBar, firstBar + barsOnPage - 1),
		});
	}
	return pages.length > 0 ? pages : [{ firstBar: startBar, lastBar: endBar }];
};

export const renderEngravedSheet = (
	container: HTMLDivElement,
	piece: Piece,
	width: number,
	section?: EngraveSection,
	tricky?: ReadonlySet<number>,
	onPickStep?: (stepBeat: number, bar: number) => void,
	showLetters = true,
	pickAction = "practise from here",
	tempoBpm?: number,
	pickRange?: EngraveSection,
	stage = false,
): EngraveResult => {
	container.innerHTML = "";
	const steps = groupSteps(piece.notes);
	const barStepCounts = new Map<number, number>();
	for (const step of steps) {
		const barIndex = Math.floor(step.beat / piece.beatsPerBar);
		barStepCounts.set(barIndex, (barStepCounts.get(barIndex) ?? 0) + 1);
	}
	const maxBarSteps = Math.max(0, ...barStepCounts.values());
	const logicalWidth =
		width < 520
			? Math.max(400, Math.round(width / 0.85))
			: Math.max(320, Math.round(width / (stage ? 1 : SHEET_SCALE)));
	const barsPerSystem =
		width < 520 || (logicalWidth < 720 && maxBarSteps >= 11) ? 1 : 2;
	const marginX = 14;
	const firstBarIndex = Math.min(
		Math.max(1, section?.firstBar ?? 1),
		Math.max(1, piece.bars),
	);
	const lastBarIndex = Math.min(
		piece.bars,
		Math.max(firstBarIndex, section?.lastBar ?? piece.bars),
	);
	const barCount = Math.max(1, lastBarIndex - firstBarIndex + 1);
	const systemCount = Math.ceil(barCount / barsPerSystem);
	const bassNotes = piece.notes.filter((note) => note.hand === "left");
	const {
		grand,
		bassOffset,
		topPad,
		systemPitch,
		bottomExtent,
		contentTop,
		notationBottom,
	} = geometryOf(piece);
	const primaryClef: Clef = grand ? "treble" : singleClefOf(piece);
	const height = topPad + (systemCount - 1) * systemPitch + bottomExtent;
	const systemHeight = notationBottom + (showLetters ? 44 : 14) - contentTop;
	const renderer = new Renderer(container, Renderer.Backends.SVG);
	renderer.resize(logicalWidth, height);
	const ctx = renderer.getContext();
	const svg = container.querySelector("svg");
	if (svg) {
		svg.setAttribute("viewBox", `0 0 ${logicalWidth} ${height}`);
		svg.setAttribute("width", "100%");
		svg.removeAttribute("height");
		svg.removeAttribute("style");
		svg.setAttribute("fill", "#f2f3f5");
		svg.setAttribute("stroke", "#f2f3f5");
	}
	const keySignature = keySetFor(piece);
	const bpb = piece.beatsPerBar;
	const allBars = Math.max(1, piece.bars);
	const trebleNotes = grand
		? piece.notes.filter((note) => note.hand !== "left")
		: piece.notes;
	const treblePlan = planStaff(trebleNotes, primaryClef, allBars, bpb);
	const bassPlan = grand ? planStaff(bassNotes, "bass", allBars, bpb) : null;
	const stepByBeat = new Map(steps.map((step) => [step.beat.toFixed(3), step]));
	const spotMap = new Map<string, EngraveSpot>();
	const labelMap = new Map<string, Element | null>();
	const pickTargets: PickTarget[] = [];
	const chains = new Map<number, { note: StaveNote; system: number }>();
	const meterLabel = piece.meter ?? `${bpb}/4`;

	if (svg) appendHeader(svg, piece, tempoBpm);

	for (let systemIndex = 0; systemIndex < systemCount; systemIndex++) {
		const firstBar = firstBarIndex + systemIndex * barsPerSystem;
		const barsInSystem = Math.min(
			barsPerSystem,
			barCount - systemIndex * barsPerSystem,
		);
		const showTime = systemIndex === 0;
		const extra = 38 + keySignature.classes.size * 11 + (showTime ? 26 : 0);
		const usableTotal = logicalWidth - marginX * 2;
		const barWidth = Math.max(120, (usableTotal - extra) / barsInSystem);
		const y = topPad + systemIndex * systemPitch;
		const bassY = y + bassOffset;
		const ties: StaveTie[] = [];
		const drawn: Array<{
			readonly note: StaveNote;
			readonly event: EngraveEvent;
		}> = [];
		const trebleStaves: Stave[] = [];
		const bassStaves: Stave[] = [];
		for (let index = 0; index < barsInSystem; index++) {
			const bar = firstBar + index;
			const staveWidth = index === 0 ? barWidth + extra : barWidth;
			const x = index === 0 ? marginX : marginX + extra + index * barWidth;
			const makeStave = (clef: Clef, staveY: number): Stave => {
				const stave = new Stave(x, staveY, staveWidth);
				stave.setStyle({ fillStyle: "#f2f3f5", strokeStyle: "#f2f3f5" });
				if (index === 0) {
					stave.addClef(clef);
					if (keySignature.classes.size > 0) {
						stave.addKeySignature(keySignature.name);
					}
					if (showTime) stave.addTimeSignature(meterLabel);
				}
				if (bar === lastBarIndex) stave.setEndBarType(BarlineType.END);
				stave.setContext(ctx).draw();
				return stave;
			};
			const trebleStave = makeStave(primaryClef, y);
			trebleStaves.push(trebleStave);
			const bassStave = bassPlan ? makeStave("bass", bassY) : null;
			if (bassStave) bassStaves.push(bassStave);
			const staffSpecs: Array<{
				readonly clef: Clef;
				readonly voice: Voice;
				readonly beams: Beam[];
				readonly entries: Array<{
					readonly note: StaveNote;
					readonly event: EngraveEvent;
				}>;
			}> = [];
			const buildStaff = (plan: StaffPlan, clef: Clef, chainOffset: number) => {
				plan.events.forEach((voiceBars) => {
					const barEvents = voiceBars[bar - 1] ?? [];
					const entries: Array<{
						readonly note: StaveNote;
						readonly event: EngraveEvent;
					}> = [];
					for (const event of barEvents) {
						const code = VALUE_CODES[String(event.value)] ?? "q";
						if (event.kind === "rest") {
							const rest = new StaveNote({
								keys: [clef === "bass" ? "d/3" : "b/4"],
								duration: `${code}r`,
								clef,
								glyph_font_scale: NOTE_SCALE,
							});
							if (DOTTED_VALUES.has(event.value)) {
								Dot.buildAndAttach([rest], { all: true });
							}
							entries.push({ note: rest, event });
							continue;
						}
						const note = new StaveNote({
							keys: event.midis.map(vexKeyOf),
							duration: code,
							clef,
							auto_stem: true,
							glyph_font_scale: NOTE_SCALE,
						});
						if (!event.continuation) {
							event.midis.forEach((midi, noteIndex) => {
								const accidental = accidentalOf(midi, keySignature.classes);
								if (accidental) {
									note.addModifier(new Accidental(accidental), noteIndex);
								}
							});
						}
						if (DOTTED_VALUES.has(event.value)) {
							Dot.buildAndAttach([note], { all: true });
						}
						const chainKey = chainOffset + event.chain;
						const previous = chains.get(chainKey);
						if (
							event.continuation &&
							previous &&
							previous.system === systemIndex
						) {
							ties.push(
								new StaveTie({
									first_note: previous.note,
									last_note: note,
									first_indices: event.midis.map((_, noteIndex) => noteIndex),
									last_indices: event.midis.map((_, noteIndex) => noteIndex),
								}),
							);
						}
						chains.set(chainKey, { note, system: systemIndex });
						entries.push({ note, event });
					}
					const voice = new Voice({
						num_beats: bpb,
						beat_value: 4,
					}).setMode(Voice.Mode.SOFT);
					voice.addTickables(entries.map((entry) => entry.note));
					const beamRuns: StaveNote[][] = [];
					let beamRun: StaveNote[] = [];
					for (const entry of entries) {
						if (
							entry.event.kind === "note" &&
							BEAMABLE.has(entry.event.value)
						) {
							beamRun.push(entry.note);
						} else {
							if (beamRun.length > 1) beamRuns.push(beamRun);
							beamRun = [];
						}
					}
					if (beamRun.length > 1) beamRuns.push(beamRun);
					const beams = beamRuns.flatMap((run) => Beam.generateBeams(run));
					staffSpecs.push({ clef, voice, beams, entries });
				});
			};
			buildStaff(treblePlan, primaryClef, 0);
			if (bassPlan && bassStave) buildStaff(bassPlan, "bass", 100000);
			let noteStartX = trebleStave.getNoteStartX();
			if (bassStave) {
				noteStartX = Math.max(noteStartX, bassStave.getNoteStartX());
				trebleStave.setNoteStartX(noteStartX);
				bassStave.setNoteStartX(noteStartX);
			}
			for (const spec of staffSpecs) {
				const stave =
					spec.clef === "bass" ? (bassStave ?? trebleStave) : trebleStave;
				for (const entry of spec.entries) entry.note.setStave(stave);
			}
			const formatWidth = Math.max(30, staveWidth - (noteStartX - x) - 14);
			const formatter = new Formatter();
			formatter.joinVoices(staffSpecs.map((spec) => spec.voice));
			formatter.format(
				staffSpecs.map((spec) => spec.voice),
				formatWidth,
			);
			for (const spec of staffSpecs) {
				const stave =
					spec.clef === "bass" ? (bassStave ?? trebleStave) : trebleStave;
				spec.voice.draw(ctx, stave);
				for (const beam of spec.beams) beam.setContext(ctx).draw();
				drawn.push(...spec.entries);
			}
		}
		if (grand && trebleStaves[0] && bassStaves[0]) {
			const brace = new StaveConnector(trebleStaves[0], bassStaves[0]);
			brace.setType("brace");
			brace.setStyle({ fillStyle: "#f2f3f5", strokeStyle: "#f2f3f5" });
			brace.setContext(ctx).draw();
			trebleStaves.forEach((stave, index) => {
				const bassStave = bassStaves[index];
				if (!bassStave) return;
				const connector = new StaveConnector(stave, bassStave);
				connector.setType("singleLeft");
				connector.setStyle({ fillStyle: "#f2f3f5", strokeStyle: "#f2f3f5" });
				connector.setContext(ctx).draw();
			});
			const lastTreble = trebleStaves[trebleStaves.length - 1];
			const lastBass = bassStaves[bassStaves.length - 1];
			if (lastTreble && lastBass) {
				const endConnector = new StaveConnector(lastTreble, lastBass);
				endConnector.setType("singleRight");
				endConnector.setStyle({
					fillStyle: "#f2f3f5",
					strokeStyle: "#f2f3f5",
				});
				endConnector.setContext(ctx).draw();
			}
		}
		for (const tie of ties) tie.setContext(ctx).draw();
		const svgElement = svg;
		if (!svgElement) continue;
		let lowestNoteY = grand ? bassY + 8 * LINE_DISTANCE : y + 8 * LINE_DISTANCE;
		for (const { note, event } of drawn) {
			if (event.kind !== "note" || note.isRest()) continue;
			for (const noteY of note.getYs()) {
				if (noteY > lowestNoteY) lowestNoteY = noteY;
			}
		}
		const labelRow = lowestNoteY + 22;
		for (const { note, event } of drawn) {
			if (event.kind !== "note" || note.isRest() || event.continuation) {
				continue;
			}
			const key = event.stepBeat.toFixed(3);
			if (spotMap.has(key)) continue;
			const step = stepByBeat.get(key);
			if (!step) continue;
			const leadMidi = step.midis.reduce((top, midi) => Math.max(top, midi), 0);
			const noteIndex = event.midis.indexOf(leadMidi);
			if (noteIndex < 0) continue;
			const begin = note.getNoteHeadBeginX();
			const end = note.getNoteHeadEndX();
			const centerX = (begin + end) / 2;
			const centerY = note.getYs()[noteIndex];
			if (centerY === undefined) continue;
			let label: Element | null = null;
			const bar = Math.floor(event.stepBeat / bpb) + 1;
			const canPick =
				onPickStep !== undefined &&
				(pickRange === undefined ||
					(bar >= pickRange.firstBar && bar <= pickRange.lastBar));
			if (showLetters) {
				const pill = appendLabel(
					svgElement,
					pitchLetter(leadMidi),
					centerX,
					labelRow,
					step.midis.some((midi) => tricky?.has(midi) ?? false),
				);
				label = pill;
				if (canPick) {
					const group = pill.parentElement;
					if (group instanceof SVGElement) {
						group.setAttribute("data-pick", "1");
						const tip = document.createElementNS(SVG_NS, "title");
						tip.textContent = `Bar ${bar} — ${pickAction}`;
						group.insertBefore(tip, pill);
						pickTargets.push({
							group,
							beat: event.stepBeat,
							bar,
							midi: leadMidi,
						});
					}
				}
			} else if (canPick) {
				const hit = document.createElementNS(SVG_NS, "rect");
				hit.setAttribute("x", (centerX - 14).toFixed(1));
				hit.setAttribute("y", (centerY - 14).toFixed(1));
				hit.setAttribute("width", "28");
				hit.setAttribute("height", "28");
				hit.setAttribute("fill", "transparent");
				hit.setAttribute("stroke", "none");
				const group = document.createElementNS(SVG_NS, "g");
				if (group instanceof SVGElement) {
					group.setAttribute("data-pick", "1");
					const tip = document.createElementNS(SVG_NS, "title");
					tip.textContent = `Bar ${bar} — ${pickAction}`;
					group.appendChild(tip);
					group.appendChild(hit);
					pickTargets.push({
						group,
						beat: event.stepBeat,
						bar,
						midi: leadMidi,
					});
					svgElement.appendChild(group);
				}
			}
			spotMap.set(key, {
				x: centerX,
				y: centerY,
				top: y + 4 * LINE_DISTANCE - 16,
				bottom: showLetters ? labelRow + 22 : lowestNoteY + 14,
			});
			labelMap.set(key, label);
		}
	}

	if (onPickStep && pickTargets.length > 0) {
		const targets = [...pickTargets].sort(
			(left, right) => left.beat - right.beat || left.midi - right.midi,
		);
		const bars: number[] = [];
		const barFirst = new Map<number, number>();
		targets.forEach((target, index) => {
			if (barFirst.has(target.bar)) return;
			barFirst.set(target.bar, index);
			bars.push(target.bar);
		});
		const focusTarget = (index: number) => {
			const target = targets[index];
			if (!target) return;
			targets.forEach((entry, entryIndex) => {
				entry.group.setAttribute("tabindex", entryIndex === index ? "0" : "-1");
			});
			target.group.focus();
			target.group.scrollIntoView({ block: "nearest", inline: "nearest" });
		};
		targets.forEach((target, index) => {
			const note = `${pitchLetter(target.midi)}${octaveOf(target.midi)}`;
			target.group.setAttribute("tabindex", index === 0 ? "0" : "-1");
			target.group.setAttribute("role", "button");
			target.group.setAttribute(
				"aria-label",
				`Bar ${target.bar}, ${note} — ${pickAction}`,
			);
			target.group.addEventListener("click", () =>
				onPickStep(target.beat, target.bar),
			);
			target.group.addEventListener("keydown", (keyboardEvent) => {
				if (!(keyboardEvent instanceof KeyboardEvent)) return;
				if (
					keyboardEvent.metaKey ||
					keyboardEvent.ctrlKey ||
					keyboardEvent.altKey
				) {
					return;
				}
				if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
					keyboardEvent.preventDefault();
					onPickStep(target.beat, target.bar);
					return;
				}
				if (keyboardEvent.key === "Home" || keyboardEvent.key === "End") {
					keyboardEvent.preventDefault();
					focusTarget(keyboardEvent.key === "Home" ? 0 : targets.length - 1);
					return;
				}
				if (
					keyboardEvent.key === "ArrowLeft" ||
					keyboardEvent.key === "ArrowRight"
				) {
					keyboardEvent.preventDefault();
					const next =
						keyboardEvent.key === "ArrowRight"
							? Math.min(targets.length - 1, index + 1)
							: Math.max(0, index - 1);
					if (next !== index) focusTarget(next);
					return;
				}
				if (
					keyboardEvent.key === "ArrowUp" ||
					keyboardEvent.key === "ArrowDown"
				) {
					keyboardEvent.preventDefault();
					const barIndex = bars.indexOf(target.bar);
					if (barIndex < 0) return;
					const nextBarIndex =
						keyboardEvent.key === "ArrowDown"
							? Math.min(bars.length - 1, barIndex + 1)
							: Math.max(0, barIndex - 1);
					const nextBar = bars[nextBarIndex];
					const nextTarget =
						nextBar === undefined ? undefined : barFirst.get(nextBar);
					if (nextTarget !== undefined) focusTarget(nextTarget);
				}
			});
		});
	}

	const spots = steps.map(
		(step) =>
			spotMap.get(step.beat.toFixed(3)) ?? { x: 0, y: 0, top: 0, bottom: 0 },
	);
	const labels = steps.map(
		(step) => labelMap.get(step.beat.toFixed(3)) ?? null,
	);
	return { width: logicalWidth, height, systemHeight, grand, spots, labels };
};
