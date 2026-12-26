import { parseAbc } from "./abc-import";
import { parseMelody } from "./custom-song";
import type { Hand, PieceNote } from "./pieces";

export type FileImportResult =
	| {
			readonly ok: true;
			readonly notes: readonly PieceNote[];
			readonly bpm: number | null;
			readonly beatsPerBar: number | null;
			readonly meter: string | null;
			readonly title: string | null;
	  }
	| { readonly ok: false; readonly error: string };

type RawNote = {
	readonly midi: number;
	start: number;
	duration: number;
	hand?: Hand;
};

type MidiInfo = {
	tempoMicros: number | null;
	beats: number | null;
	beatType: number | null;
};

type MidiNote = {
	readonly midi: number;
	readonly startTick: number;
	readonly endTick: number;
};

const MAX_IMPORTED_NOTES = 1000;
const MAX_BEATS = 2000;
const STEP_SEMITONES: Record<string, number> = {
	C: 0,
	D: 2,
	E: 4,
	F: 5,
	G: 7,
	A: 9,
	B: 11,
};

const clampBpm = (bpm: number | null): number | null =>
	bpm === null || !Number.isFinite(bpm)
		? null
		: Math.min(160, Math.max(40, Math.round(bpm)));

const fileBaseName = (fileName: string): string =>
	fileName.replace(/\.[^.]+$/, "").trim() || "My song";

const meterLabelOf = (beats: number, beatType: number): string | null => {
	if (beatType === 4 && (beats === 3 || beats === 4)) return null;
	return `${beats}/${beatType}`;
};

const notesFromRaw = (
	raw: readonly RawNote[],
	trimStart: boolean,
): FileImportResult => {
	const valid = raw.filter(
		(note) =>
			note.duration > 1e-4 &&
			Number.isFinite(note.start) &&
			note.midi >= 21 &&
			note.midi <= 108,
	);
	if (valid.length === 0) {
		return { ok: false, error: "No notes found in that file." };
	}
	const deduped = new Map<string, RawNote>();
	for (const note of valid) {
		const key = `${note.midi}|${Math.round(note.start * 1000)}|${note.hand ?? ""}`;
		const existing = deduped.get(key);
		if (!existing || note.duration > existing.duration) {
			deduped.set(key, { ...note });
		}
	}
	let notes = [...deduped.values()].sort(
		(left, right) =>
			left.start - right.start ||
			left.midi - right.midi ||
			(left.hand ?? "").localeCompare(right.hand ?? ""),
	);
	if (trimStart) {
		const firstStart = notes[0]?.start ?? 0;
		if (firstStart > 0) {
			notes = notes.map((note) => ({
				...note,
				start: Math.max(0, note.start - firstStart),
			}));
		}
	}
	if (notes.length > MAX_IMPORTED_NOTES) {
		return {
			ok: false,
			error: `That file has over ${MAX_IMPORTED_NOTES} notes — try a shorter section or a simpler file.`,
		};
	}
	const lastEnd = notes.reduce(
		(most, note) => Math.max(most, note.start + note.duration),
		0,
	);
	if (lastEnd > MAX_BEATS) {
		return {
			ok: false,
			error: `That song is over ${MAX_BEATS} beats long — try a single section.`,
		};
	}
	const converted: PieceNote[] = notes.map((note) =>
		note.hand
			? {
					midi: note.midi,
					start: note.start,
					duration: note.duration,
					hand: note.hand,
				}
			: { midi: note.midi, start: note.start, duration: note.duration },
	);
	return {
		ok: true,
		notes: converted,
		bpm: null,
		beatsPerBar: null,
		meter: null,
		title: null,
	};
};

const readVarLen = (bytes: Uint8Array, start: number): [number, number] => {
	let value = 0;
	let pos = start;
	for (let index = 0; index < 4 && pos < bytes.length; index++) {
		const byte = bytes[pos++] ?? 0;
		value = (value << 7) | (byte & 0x7f);
		if ((byte & 0x80) === 0) break;
	}
	return [value, pos];
};

const readUint32 = (bytes: Uint8Array, pos: number): number =>
	((bytes[pos] ?? 0) * 16777216 +
		((bytes[pos + 1] ?? 0) << 16) +
		((bytes[pos + 2] ?? 0) << 8) +
		(bytes[pos + 3] ?? 0)) >>>
	0;

const parseMidiTrack = (
	bytes: Uint8Array,
	start: number,
	end: number,
	info: MidiInfo,
): MidiNote[] => {
	const notes: MidiNote[] = [];
	const open = new Map<number, number[]>();
	let pos = start;
	let tick = 0;
	let running = 0;
	while (pos < end) {
		const [delta, afterDelta] = readVarLen(bytes, pos);
		pos = afterDelta;
		tick += delta;
		let status = bytes[pos] ?? 0;
		if (status & 0x80) {
			pos += 1;
			running = status;
		} else {
			status = running;
		}
		if (status === 0xff) {
			const type = bytes[pos] ?? 0;
			pos += 1;
			const [length, afterLength] = readVarLen(bytes, pos);
			pos = afterLength;
			if (type === 0x51 && length === 3) {
				info.tempoMicros =
					((bytes[pos] ?? 0) << 16) |
					((bytes[pos + 1] ?? 0) << 8) |
					(bytes[pos + 2] ?? 0);
			} else if (type === 0x58 && length >= 2) {
				info.beats = bytes[pos] ?? null;
				info.beatType = 2 ** (bytes[pos + 1] ?? 2);
			}
			pos += length;
			running = 0;
			if (type === 0x2f) break;
			continue;
		}
		if (status === 0xf0 || status === 0xf7) {
			const [length, afterLength] = readVarLen(bytes, pos);
			pos = afterLength + length;
			running = 0;
			continue;
		}
		const kind = status & 0xf0;
		if (kind === 0x90 || kind === 0x80) {
			const midi = bytes[pos] ?? 0;
			const velocity = bytes[pos + 1] ?? 0;
			pos += 2;
			if (kind === 0x90 && velocity > 0) {
				const stack = open.get(midi) ?? [];
				stack.push(tick);
				open.set(midi, stack);
			} else {
				const stack = open.get(midi);
				const begin = stack?.pop();
				if (begin !== undefined) {
					notes.push({ midi, startTick: begin, endTick: tick });
				}
			}
		} else if (kind === 0xc0 || kind === 0xd0) {
			pos += 1;
		} else {
			pos += 2;
		}
	}
	for (const [midi, stack] of open) {
		for (const begin of stack) {
			notes.push({ midi, startTick: begin, endTick: Math.max(tick, begin) });
		}
	}
	return notes;
};

const parseMidi = (buffer: ArrayBuffer): FileImportResult => {
	const bytes = new Uint8Array(buffer);
	const header = String.fromCharCode(...bytes.slice(0, 4));
	if (bytes.length < 14 || header !== "MThd") {
		return { ok: false, error: "That isn't a standard MIDI file." };
	}
	const division = ((bytes[12] ?? 0) << 8) | (bytes[13] ?? 0);
	if (division <= 0 || (division & 0x8000) !== 0) {
		return {
			ok: false,
			error: "This MIDI file's timing format is not supported.",
		};
	}
	const info: MidiInfo = { tempoMicros: null, beats: null, beatType: null };
	const tracks: MidiNote[][] = [];
	let pos = 14;
	while (pos + 8 <= bytes.length) {
		const chunk = String.fromCharCode(
			bytes[pos] ?? 0,
			bytes[pos + 1] ?? 0,
			bytes[pos + 2] ?? 0,
			bytes[pos + 3] ?? 0,
		);
		const length = readUint32(bytes, pos + 4);
		const dataStart = pos + 8;
		const dataEnd = Math.min(bytes.length, dataStart + length);
		if (chunk === "MTrk") {
			const track = parseMidiTrack(bytes, dataStart, dataEnd, info);
			if (track.length > 0) tracks.push(track);
		}
		pos = dataStart + length;
	}
	if (tracks.length === 0) {
		return { ok: false, error: "No notes found in that MIDI file." };
	}
	const rawOfTrack = (track: readonly MidiNote[], hand?: Hand): RawNote[] =>
		track.map((note) => ({
			midi: note.midi,
			start: note.startTick / division,
			duration: (note.endTick - note.startTick) / division,
			...(hand ? { hand } : {}),
		}));
	let raw: RawNote[] = [];
	if (tracks.length >= 2) {
		const averages = tracks.map((track) => ({
			index: tracks.indexOf(track),
			average: track.reduce((sum, note) => sum + note.midi, 0) / track.length,
		}));
		const lowest = [...averages].sort(
			(left, right) => left.average - right.average,
		)[0];
		const leftIndex = lowest?.index ?? -1;
		tracks.forEach((track, index) => {
			raw.push(...rawOfTrack(track, index === leftIndex ? "left" : "right"));
		});
	} else {
		const only = tracks[0] ?? [];
		const notes = rawOfTrack(only);
		const midis = notes.map((note) => note.midi);
		const low = Math.min(...midis);
		const high = Math.max(...midis);
		raw =
			low < 55 && high > 67
				? notes.map((note) => ({
						...note,
						hand: note.midi < 60 ? ("left" as const) : ("right" as const),
					}))
				: notes;
	}
	const base = notesFromRaw(raw, true);
	if (!base.ok) return base;
	const beatsPerBar =
		info.beats !== null && info.beatType !== null && info.beatType > 0
			? (info.beats * 4) / info.beatType
			: null;
	return {
		...base,
		bpm: clampBpm(info.tempoMicros ? 60000000 / info.tempoMicros : null),
		beatsPerBar,
		meter:
			info.beats !== null && info.beatType !== null
				? meterLabelOf(info.beats, info.beatType)
				: null,
	};
};

const xmlTempo = (doc: Document): number | null => {
	const sounds = Array.from(doc.getElementsByTagName("sound"));
	for (const sound of sounds) {
		const tempo = Number(sound.getAttribute("tempo") ?? "");
		if (Number.isFinite(tempo) && tempo > 0) return tempo;
	}
	return null;
};

type XmlPartState = {
	divisions: number;
	cursor: number;
	groupStart: number;
	staves: number;
	maxCursor: number;
	hand?: Hand;
};

const parseXmlNote = (
	node: Element,
	state: XmlPartState,
	raw: RawNote[],
	tied: Map<string, RawNote>,
) => {
	const durationDiv = Number(
		node.getElementsByTagName("duration")[0]?.textContent ?? "0",
	);
	const duration = durationDiv / state.divisions;
	const isChord = node.getElementsByTagName("chord").length > 0;
	const isRest = node.getElementsByTagName("rest").length > 0;
	const staffNumber = Number(
		node.getElementsByTagName("staff")[0]?.textContent ?? "1",
	);
	const hand: Hand | undefined =
		state.hand ??
		(state.staves >= 2 ? (staffNumber >= 2 ? "left" : "right") : undefined);
	const pitchNode = node.getElementsByTagName("pitch")[0];
	if (isRest || !pitchNode) {
		if (!isChord) {
			state.groupStart = state.cursor;
			state.cursor += duration;
			state.maxCursor = Math.max(state.maxCursor, state.cursor);
		}
		return;
	}
	const step = pitchNode.getElementsByTagName("step")[0]?.textContent ?? "C";
	const alter = Number(
		pitchNode.getElementsByTagName("alter")[0]?.textContent ?? "0",
	);
	const octave = Number(
		pitchNode.getElementsByTagName("octave")[0]?.textContent ?? "4",
	);
	const semitone = STEP_SEMITONES[step.toUpperCase()];
	if (semitone === undefined) {
		if (!isChord) {
			state.cursor += duration;
			state.maxCursor = Math.max(state.maxCursor, state.cursor);
		}
		return;
	}
	const midi = (octave + 1) * 12 + semitone + alter;
	const start = isChord ? state.groupStart : state.cursor;
	if (!isChord) {
		state.groupStart = state.cursor;
		state.cursor += duration;
		state.maxCursor = Math.max(state.maxCursor, state.cursor);
	}
	if (midi < 21 || midi > 108 || duration <= 0) return;
	const ties = Array.from(node.getElementsByTagName("tie")).map(
		(tie) => tie.getAttribute("type") ?? "",
	);
	const tieStart = ties.includes("start");
	const tieStop = ties.includes("stop");
	const tieKey = `${midi}|${hand ?? ""}`;
	const previous = tieStop ? tied.get(tieKey) : undefined;
	if (previous) {
		previous.duration += duration;
		if (!tieStart) tied.delete(tieKey);
		return;
	}
	const note: RawNote = hand
		? { midi, start, duration, hand }
		: { midi, start, duration };
	raw.push(note);
	if (tieStart) tied.set(tieKey, note);
};

type ParsedXmlPart = {
	readonly notes: RawNote[];
	readonly staves: number;
	readonly averageMidi: number | null;
	readonly beatsPerBar: number | null;
	readonly meter: string | null;
};

const parseXmlPart = (part: Element): ParsedXmlPart => {
	let divisions = 1;
	let beats = 4;
	let beatType = 4;
	let staves = 1;
	let measureStart = 0;
	let firstMeasure = true;
	let beatsPerBar: number | null = null;
	let meter: string | null = null;
	const raw: RawNote[] = [];
	for (const measure of Array.from(part.getElementsByTagName("measure"))) {
		const localNotes: RawNote[] = [];
		const tied = new Map<string, RawNote>();
		const state: XmlPartState = {
			divisions,
			cursor: 0,
			groupStart: 0,
			staves,
			maxCursor: 0,
		};
		for (const node of Array.from(measure.children)) {
			if (node.tagName === "attributes") {
				const nextDiv = Number(
					node.getElementsByTagName("divisions")[0]?.textContent ?? "",
				);
				if (Number.isFinite(nextDiv) && nextDiv > 0) {
					state.divisions = nextDiv;
				}
				const nextBeats = Number(
					node.getElementsByTagName("beats")[0]?.textContent ?? "",
				);
				const nextBeatType = Number(
					node.getElementsByTagName("beat-type")[0]?.textContent ?? "",
				);
				if (Number.isFinite(nextBeats) && nextBeats > 0) beats = nextBeats;
				if (Number.isFinite(nextBeatType) && nextBeatType > 0) {
					beatType = nextBeatType;
				}
				const nextStaves = Number(
					node.getElementsByTagName("staves")[0]?.textContent ?? "",
				);
				if (Number.isFinite(nextStaves) && nextStaves > 0) {
					staves = nextStaves;
					state.staves = nextStaves;
				}
			} else if (node.tagName === "note") {
				parseXmlNote(node, state, localNotes, tied);
			} else if (node.tagName === "backup" || node.tagName === "forward") {
				const durationDiv = Number(
					node.getElementsByTagName("duration")[0]?.textContent ?? "0",
				);
				const shift = durationDiv / state.divisions;
				state.cursor += node.tagName === "backup" ? -shift : shift;
				state.maxCursor = Math.max(state.maxCursor, state.cursor);
			}
		}
		divisions = state.divisions;
		const measureLength = (beats * 4) / beatType;
		const localEnd = Math.max(
			state.maxCursor,
			...localNotes.map((note) => note.start + note.duration),
		);
		const pickup = firstMeasure && localEnd < measureLength - 0.01;
		const base = pickup
			? measureStart + measureLength - localEnd
			: measureStart;
		for (const note of localNotes) {
			raw.push({ ...note, start: base + note.start });
		}
		measureStart =
			base + (pickup ? localEnd : Math.max(localEnd, measureLength));
		firstMeasure = false;
		if (beatsPerBar === null) {
			beatsPerBar = measureLength;
			meter = meterLabelOf(beats, beatType);
		}
	}
	const midis = raw.map((note) => note.midi);
	return {
		notes: raw,
		staves,
		averageMidi:
			midis.length > 0
				? midis.reduce((sum, midi) => sum + midi, 0) / midis.length
				: null,
		beatsPerBar,
		meter,
	};
};

const parseMusicXml = (text: string): FileImportResult => {
	const doc = new DOMParser().parseFromString(text, "application/xml");
	if (doc.getElementsByTagName("parsererror").length > 0) {
		return { ok: false, error: "That file isn't valid MusicXML." };
	}
	const parts = Array.from(doc.getElementsByTagName("part"));
	if (parts.length === 0) {
		return { ok: false, error: "No notes found in that MusicXML file." };
	}
	const parsed = parts.map(parseXmlPart);
	if (parsed.length > 1) {
		const singleStaff = parsed
			.filter((part) => part.staves < 2 && part.notes.length > 0)
			.sort(
				(left, right) => (left.averageMidi ?? 0) - (right.averageMidi ?? 0),
			);
		singleStaff.forEach((part, index) => {
			const hand: Hand = index === 0 ? "left" : "right";
			for (const note of part.notes) {
				if (!note.hand) note.hand = hand;
			}
		});
	}
	const raw = parsed.flatMap((part) => part.notes);
	const base = notesFromRaw(raw, false);
	if (!base.ok) return base;
	const first = parsed[0];
	const titleNode =
		doc.getElementsByTagName("work-title")[0] ??
		doc.getElementsByTagName("movement-title")[0];
	return {
		...base,
		bpm: clampBpm(xmlTempo(doc)),
		beatsPerBar: first?.beatsPerBar ?? null,
		meter: first?.meter ?? null,
		title: titleNode?.textContent?.trim() || null,
	};
};

const readLe16 = (bytes: Uint8Array, pos: number): number =>
	(bytes[pos] ?? 0) | ((bytes[pos + 1] ?? 0) << 8);

const readLe32 = (bytes: Uint8Array, pos: number): number =>
	((bytes[pos] ?? 0) |
		((bytes[pos + 1] ?? 0) << 8) |
		((bytes[pos + 2] ?? 0) << 16) |
		((bytes[pos + 3] ?? 0) << 24)) >>>
	0;

type ZipEntry = {
	readonly name: string;
	readonly method: number;
	readonly compressedSize: number;
	readonly localOffset: number;
};

const listZipEntries = (bytes: Uint8Array): ZipEntry[] => {
	let eocd = -1;
	const earliest = Math.max(0, bytes.length - 65557);
	for (let index = bytes.length - 22; index >= earliest; index--) {
		if (readLe32(bytes, index) === 0x06054b50) {
			eocd = index;
			break;
		}
	}
	if (eocd < 0) return [];
	const total = readLe16(bytes, eocd + 10);
	const directoryOffset = readLe32(bytes, eocd + 16);
	const entries: ZipEntry[] = [];
	let pos = directoryOffset;
	for (let index = 0; index < total; index++) {
		if (pos + 46 > bytes.length || readLe32(bytes, pos) !== 0x02014b50) {
			break;
		}
		const method = readLe16(bytes, pos + 10);
		const compressedSize = readLe32(bytes, pos + 20);
		const nameLength = readLe16(bytes, pos + 28);
		const extraLength = readLe16(bytes, pos + 30);
		const commentLength = readLe16(bytes, pos + 32);
		const localOffset = readLe32(bytes, pos + 42);
		const name = new TextDecoder().decode(
			bytes.slice(pos + 46, pos + 46 + nameLength),
		);
		entries.push({ name, method, compressedSize, localOffset });
		pos += 46 + nameLength + extraLength + commentLength;
	}
	return entries;
};

const readZipEntry = async (
	bytes: Uint8Array,
	entry: ZipEntry,
): Promise<Uint8Array | null> => {
	const pos = entry.localOffset;
	if (pos + 30 > bytes.length || readLe32(bytes, pos) !== 0x04034b50) {
		return null;
	}
	const nameLength = readLe16(bytes, pos + 26);
	const extraLength = readLe16(bytes, pos + 28);
	const start = pos + 30 + nameLength + extraLength;
	const end = Math.min(bytes.length, start + entry.compressedSize);
	const data = bytes.slice(start, end);
	if (entry.method === 0) return data;
	if (entry.method !== 8 || typeof DecompressionStream === "undefined") {
		return null;
	}
	try {
		const stream = new Blob([data as unknown as BlobPart])
			.stream()
			.pipeThrough(new DecompressionStream("deflate-raw"));
		return new Uint8Array(await new Response(stream).arrayBuffer());
	} catch {
		return null;
	}
};

const parseMxl = async (buffer: ArrayBuffer): Promise<FileImportResult> => {
	const bytes = new Uint8Array(buffer);
	const entries = listZipEntries(bytes);
	const container = entries.find(
		(entry) => entry.name.toLowerCase() === "meta-inf/container.xml",
	);
	let scorePath: string | null = null;
	if (container) {
		const raw = await readZipEntry(bytes, container);
		if (raw) {
			const doc = new DOMParser().parseFromString(
				new TextDecoder().decode(raw),
				"application/xml",
			);
			scorePath =
				doc.getElementsByTagName("rootfile")[0]?.getAttribute("full-path") ??
				null;
		}
	}
	const candidates = entries.filter(
		(entry) =>
			/\.(musicxml|xml)$/i.test(entry.name) &&
			!entry.name.toLowerCase().startsWith("meta-inf/"),
	);
	const chosen =
		(scorePath
			? entries.find((entry) => entry.name === scorePath)
			: undefined) ?? candidates[0];
	if (!chosen) {
		return {
			ok: false,
			error: "No MusicXML score found inside that .mxl file.",
		};
	}
	const data = await readZipEntry(bytes, chosen);
	if (!data) {
		return { ok: false, error: "Couldn't unpack that .mxl file." };
	}
	return parseMusicXml(new TextDecoder().decode(data));
};

export const importSongFile = async (
	fileName: string,
	buffer: ArrayBuffer,
): Promise<FileImportResult> => {
	const lower = fileName.toLowerCase();
	if (lower.endsWith(".mid") || lower.endsWith(".midi")) {
		return parseMidi(buffer);
	}
	if (lower.endsWith(".musicxml") || lower.endsWith(".xml")) {
		return parseMusicXml(new TextDecoder().decode(buffer));
	}
	if (lower.endsWith(".mxl")) {
		return parseMxl(buffer);
	}
	if (lower.endsWith(".abc")) {
		const parsed = parseAbc(new TextDecoder().decode(buffer));
		if (!parsed.ok) return parsed;
		const base = notesFromRaw(parsed.notes, false);
		if (!base.ok) return base;
		return {
			...base,
			bpm: clampBpm(parsed.bpm),
			beatsPerBar: parsed.beatsPerBar,
			meter: parsed.meter,
			title: parsed.title,
		};
	}
	if (lower.endsWith(".txt")) {
		const parsed = parseMelody(new TextDecoder().decode(buffer));
		if (!parsed.ok) return parsed;
		return {
			ok: true,
			notes: parsed.notes,
			bpm: null,
			beatsPerBar: null,
			meter: null,
			title: fileBaseName(fileName),
		};
	}
	return {
		ok: false,
		error:
			"Unsupported file — use a .mid, .mxl, .musicxml, .xml, .abc or .txt file.",
	};
};
