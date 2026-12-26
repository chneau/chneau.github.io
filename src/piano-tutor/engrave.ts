import {
	Accidental,
	BarlineType,
	Beam,
	Dot,
	Flow,
	Formatter,
	Renderer,
	Stave,
	StaveNote,
	StaveTie,
	Voice,
} from "vexflow";
import {
	groupSteps,
	octaveOf,
	type Piece,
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
	readonly spots: readonly EngraveSpot[];
	readonly labels: readonly (Element | null)[];
};

const STANDARD_VALUES = [4, 3, 2, 1.5, 1, 0.5, 0.25] as const;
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
	"0.5": "8",
	"0.25": "16",
};
const SVG_NS = "http://www.w3.org/2000/svg";
const LINE_DISTANCE = 14;
const NOTE_SCALE = Flow.NOTATION_FONT_SCALE * (LINE_DISTANCE / 10);
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

Flow.STAVE_LINE_DISTANCE = LINE_DISTANCE;

type EngraveEvent =
	| {
			readonly kind: "note";
			readonly pos: number;
			readonly value: number;
			readonly midi: number;
			readonly stepBeat: number;
			readonly continuation: boolean;
			readonly chain: number;
	  }
	| {
			readonly kind: "rest";
			readonly pos: number;
			readonly value: number;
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

const buildBarEvents = (piece: Piece): EngraveEvent[][] => {
	const bpb = piece.beatsPerBar;
	const bars: EngraveEvent[][] = Array.from(
		{ length: Math.max(1, piece.bars) },
		() => [],
	);
	const coverage: Array<Array<{ start: number; end: number }>> = Array.from(
		{ length: Math.max(1, piece.bars) },
		() => [],
	);
	const sorted = [...piece.notes].sort(
		(left, right) => left.start - right.start || left.midi - right.midi,
	);
	sorted.forEach((note, chain) => {
		let t = note.start;
		let remaining = note.duration;
		let first = true;
		while (remaining > 1e-6) {
			const barIndex = Math.min(piece.bars - 1, Math.floor(t / bpb + 1e-6));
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
					midi: note.midi,
					stepBeat: note.start,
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
	for (let bar = 0; bar < bars.length; bar++) {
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

const appendHeader = (svg: Element, piece: Piece): void => {
	const node = document.createElementNS(SVG_NS, "text");
	node.setAttribute("x", "18");
	node.setAttribute("y", "26");
	node.setAttribute("font-family", FONT);
	node.setAttribute("font-weight", "700");
	node.setAttribute("font-size", "19");
	node.setAttribute("fill", "#f5f6f8");
	node.textContent = `♩ = ${piece.bpm}`;
	svg.appendChild(node);
};

const SHEET_SCALE = 1.45;

export const renderEngravedSheet = (
	container: HTMLDivElement,
	piece: Piece,
	width: number,
	section?: EngraveSection,
	tricky?: ReadonlySet<number>,
	onPickStep?: (stepBeat: number, bar: number) => void,
	showLetters = true,
	pickAction = "tap to practise",
): EngraveResult => {
	container.innerHTML = "";
	const barsPerSystem = width < 520 ? 1 : 2;
	const logicalWidth =
		width < 520
			? Math.max(400, Math.round(width / 0.85))
			: Math.max(320, Math.round(width / SHEET_SCALE));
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
	const topPad = 12;
	const systemPitch = LINE_DISTANCE * 8;
	const height = topPad + (systemCount - 1) * systemPitch + 154;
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
	const events = buildBarEvents(piece);
	const steps = groupSteps(piece.notes);
	const spotMap = new Map<string, EngraveSpot>();
	const labelMap = new Map<string, Element | null>();
	const chains = new Map<number, { note: StaveNote; system: number }>();

	if (svg) appendHeader(svg, piece);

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
		const ties: StaveTie[] = [];
		const drawn: Array<{
			readonly note: StaveNote;
			readonly event: EngraveEvent;
		}> = [];
		for (let index = 0; index < barsInSystem; index++) {
			const bar = firstBar + index;
			const staveWidth = index === 0 ? barWidth + extra : barWidth;
			const x = index === 0 ? marginX : marginX + extra + index * barWidth;
			const stave = new Stave(x, y, staveWidth);
			stave.setStyle({ fillStyle: "#f2f3f5", strokeStyle: "#f2f3f5" });
			if (index === 0) {
				stave.addClef("treble");
				if (keySignature.classes.size > 0) {
					stave.addKeySignature(keySignature.name);
				}
				if (showTime) stave.addTimeSignature(`${bpb}/4`);
			}
			if (bar === lastBarIndex) stave.setEndBarType(BarlineType.END);
			stave.setContext(ctx).draw();
			const barEvents = events[bar - 1] ?? [];
			const notesInBar: Array<{ note: StaveNote; event: EngraveEvent }> = [];
			for (const event of barEvents) {
				if (event.kind === "rest") {
					const rest = new StaveNote({
						keys: ["b/4"],
						duration: `${VALUE_CODES[String(event.value)] ?? "q"}r`,
						clef: "treble",
						glyph_font_scale: NOTE_SCALE,
					});
					notesInBar.push({ note: rest, event });
					continue;
				}
				const note = new StaveNote({
					keys: [vexKeyOf(event.midi)],
					duration: VALUE_CODES[String(event.value)] ?? "q",
					clef: "treble",
					auto_stem: true,
					glyph_font_scale: NOTE_SCALE,
				});
				if (!event.continuation) {
					const accidental = accidentalOf(event.midi, keySignature.classes);
					if (accidental) note.addModifier(new Accidental(accidental), 0);
				}
				if (event.value === 1.5 || event.value === 3) {
					Dot.buildAndAttach([note], { all: true });
				}
				const previous = chains.get(event.chain);
				if (event.continuation && previous && previous.system === systemIndex) {
					ties.push(
						new StaveTie({
							first_note: previous.note,
							last_note: note,
							first_indices: [0],
							last_indices: [0],
						}),
					);
				}
				chains.set(event.chain, { note, system: systemIndex });
				notesInBar.push({ note, event });
			}
			const voice = new Voice({ num_beats: bpb, beat_value: 4 }).setMode(
				Voice.Mode.SOFT,
			);
			voice.addTickables(notesInBar.map((entry) => entry.note));
			const beamable = notesInBar
				.filter(
					(entry) =>
						entry.event.kind === "note" &&
						(entry.event.value === 0.5 || entry.event.value === 0.75),
				)
				.map((entry) => entry.note);
			const beams = beamable.length > 1 ? Beam.generateBeams(beamable) : [];
			const noteStart = stave.getNoteStartX();
			const formatWidth = Math.max(30, staveWidth - (noteStart - x) - 14);
			new Formatter().joinVoices([voice]).format([voice], formatWidth);
			voice.draw(ctx, stave);
			for (const beam of beams) beam.setContext(ctx).draw();
			drawn.push(...notesInBar);
		}
		for (const tie of ties) tie.setContext(ctx).draw();
		const svgElement = svg;
		if (!svgElement) continue;
		let lowestNoteY = y + 8 * LINE_DISTANCE;
		for (const { note, event } of drawn) {
			if (event.kind !== "note" || note.isRest()) continue;
			const noteY = note.getYs()[0];
			if (noteY !== undefined && noteY > lowestNoteY) lowestNoteY = noteY;
		}
		const labelRow = lowestNoteY + 22;
		for (const { note, event } of drawn) {
			if (event.kind !== "note" || note.isRest() || event.continuation) {
				continue;
			}
			const begin = note.getNoteHeadBeginX();
			const end = note.getNoteHeadEndX();
			const centerX = (begin + end) / 2;
			const centerY = note.getYs()[0];
			if (centerY === undefined) continue;
			const key = event.stepBeat.toFixed(3);
			if (spotMap.has(key)) continue;
			let label: Element | null = null;
			if (showLetters) {
				const pill = appendLabel(
					svgElement,
					pitchLetter(event.midi),
					centerX,
					labelRow,
					tricky?.has(event.midi) ?? false,
				);
				label = pill;
				if (onPickStep) {
					const bar = Math.floor(event.stepBeat / bpb) + 1;
					const group = pill.parentElement;
					if (group) {
						group.setAttribute("data-pick", "1");
						const tip = document.createElementNS(SVG_NS, "title");
						tip.textContent = `Bar ${bar} — ${pickAction}`;
						group.insertBefore(tip, pill);
						group.addEventListener("click", () =>
							onPickStep(event.stepBeat, bar),
						);
					}
				}
			} else if (onPickStep) {
				const bar = Math.floor(event.stepBeat / bpb) + 1;
				const hit = document.createElementNS(SVG_NS, "rect");
				hit.setAttribute("x", (centerX - 14).toFixed(1));
				hit.setAttribute("y", (centerY - 14).toFixed(1));
				hit.setAttribute("width", "28");
				hit.setAttribute("height", "28");
				hit.setAttribute("fill", "transparent");
				hit.setAttribute("stroke", "none");
				const group = document.createElementNS(SVG_NS, "g");
				group.setAttribute("data-pick", "1");
				const tip = document.createElementNS(SVG_NS, "title");
				tip.textContent = `Bar ${bar} — ${pickAction}`;
				group.appendChild(tip);
				group.appendChild(hit);
				group.addEventListener("click", () => onPickStep(event.stepBeat, bar));
				svgElement.appendChild(group);
			}
			spotMap.set(key, {
				x: centerX,
				y: centerY,
				top: y + 4 * LINE_DISTANCE - 16,
				bottom: showLetters ? labelRow + 22 : y + 9 * LINE_DISTANCE,
			});
			labelMap.set(key, label);
		}
	}

	const spots = steps.map(
		(step) =>
			spotMap.get(step.beat.toFixed(3)) ?? { x: 0, y: 0, top: 0, bottom: 0 },
	);
	const labels = steps.map(
		(step) => labelMap.get(step.beat.toFixed(3)) ?? null,
	);
	return { width: logicalWidth, height, spots, labels };
};
