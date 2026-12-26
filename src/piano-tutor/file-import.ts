import { parseMelody } from "./custom-song";
import type { PieceNote } from "./pieces";

export type FileImportResult =
	| {
			readonly ok: true;
			readonly notes: readonly PieceNote[];
			readonly bpm: number | null;
			readonly beatsPerBar: number | null;
			readonly title: string | null;
	  }
	| { readonly ok: false; readonly error: string };

type RawNote = {
	readonly midi: number;
	readonly start: number;
	duration: number;
};

type MidiInfo = {
	tempoMicros: number | null;
	beatsPerBar: number | null;
};

type MidiNote = {
	readonly midi: number;
	readonly startTick: number;
	readonly endTick: number;
};

const MAX_IMPORTED_NOTES = 600;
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

const melodyFromRaw = (raw: readonly RawNote[]): FileImportResult => {
	if (raw.length === 0) {
		return { ok: false, error: "No notes found in that file." };
	}
	const sorted = [...raw].sort(
		(left, right) => left.start - right.start || right.midi - left.midi,
	);
	const melody: RawNote[] = [];
	for (const note of sorted) {
		const last = melody[melody.length - 1];
		if (last && Math.abs(last.start - note.start) < 1e-4) continue;
		if (note.duration > 1e-4) melody.push(note);
	}
	if (melody.length === 0) {
		return { ok: false, error: "No notes found in that file." };
	}
	if (melody.length > MAX_IMPORTED_NOTES) {
		return {
			ok: false,
			error: `That file has over ${MAX_IMPORTED_NOTES} notes — try a shorter section or a simpler file.`,
		};
	}
	const firstStart = melody[0]?.start ?? 0;
	const notes = melody.map((note) => ({
		midi: note.midi,
		start: note.start - firstStart,
		duration: note.duration,
	}));
	const lastNote = notes[notes.length - 1];
	if (lastNote && lastNote.start + lastNote.duration > MAX_BEATS) {
		return {
			ok: false,
			error: `That song is over ${MAX_BEATS} beats long — try a single section.`,
		};
	}
	return { ok: true, notes, bpm: null, beatsPerBar: null, title: null };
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
				info.beatsPerBar = bytes[pos] ?? null;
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
	const info: MidiInfo = { tempoMicros: null, beatsPerBar: null };
	const midiNotes: MidiNote[] = [];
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
			midiNotes.push(...parseMidiTrack(bytes, dataStart, dataEnd, info));
		}
		pos = dataStart + length;
	}
	if (midiNotes.length === 0) {
		return { ok: false, error: "No notes found in that MIDI file." };
	}
	const raw: RawNote[] = midiNotes.map((note) => ({
		midi: note.midi,
		start: note.startTick / division,
		duration: (note.endTick - note.startTick) / division,
	}));
	const base = melodyFromRaw(raw);
	if (!base.ok) return base;
	return {
		...base,
		bpm: clampBpm(info.tempoMicros ? 60000000 / info.tempoMicros : null),
		beatsPerBar:
			info.beatsPerBar && info.beatsPerBar > 0 ? info.beatsPerBar : null,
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

const parseXmlNote = (
	node: Element,
	dividers: { divisions: number; cursor: number; groupStart: number },
	raw: RawNote[],
	tied: Map<number, RawNote>,
) => {
	const durationDiv = Number(
		node.getElementsByTagName("duration")[0]?.textContent ?? "0",
	);
	const duration = durationDiv / dividers.divisions;
	const isChord = node.getElementsByTagName("chord").length > 0;
	const isRest = node.getElementsByTagName("rest").length > 0;
	const pitchNode = node.getElementsByTagName("pitch")[0];
	if (isRest || !pitchNode) {
		if (!isChord) dividers.cursor += duration;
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
		if (!isChord) dividers.cursor += duration;
		return;
	}
	const midi = (octave + 1) * 12 + semitone + alter;
	const start = isChord ? dividers.groupStart : dividers.cursor;
	if (!isChord) {
		dividers.groupStart = dividers.cursor;
		dividers.cursor += duration;
	}
	if (midi < 21 || midi > 108 || duration <= 0) return;
	const ties = Array.from(node.getElementsByTagName("tie")).map(
		(tie) => tie.getAttribute("type") ?? "",
	);
	const tieStart = ties.includes("start");
	const tieStop = ties.includes("stop");
	const previous = tieStop ? tied.get(midi) : undefined;
	if (previous) {
		previous.duration += duration;
		if (!tieStart) tied.delete(midi);
		return;
	}
	const note: RawNote = { midi, start, duration };
	raw.push(note);
	if (tieStart) tied.set(midi, note);
};

const parseMusicXml = (text: string): FileImportResult => {
	const doc = new DOMParser().parseFromString(text, "application/xml");
	if (doc.getElementsByTagName("parsererror").length > 0) {
		return { ok: false, error: "That file isn't valid MusicXML." };
	}
	const part = doc.getElementsByTagName("part")[0];
	if (!part) {
		return { ok: false, error: "No notes found in that MusicXML file." };
	}
	const dividers = { divisions: 1, cursor: 0, groupStart: 0 };
	const raw: RawNote[] = [];
	const tied = new Map<number, RawNote>();
	let beatsPerBar: number | null = null;
	for (const measure of Array.from(part.getElementsByTagName("measure"))) {
		for (const node of Array.from(measure.children)) {
			if (node.tagName === "attributes") {
				const nextDiv = Number(
					node.getElementsByTagName("divisions")[0]?.textContent ?? "",
				);
				if (Number.isFinite(nextDiv) && nextDiv > 0) {
					dividers.divisions = nextDiv;
				}
				const beats = Number(
					node.getElementsByTagName("beats")[0]?.textContent ?? "",
				);
				if (Number.isFinite(beats) && beats > 0) beatsPerBar = beats;
			} else if (node.tagName === "note") {
				parseXmlNote(node, dividers, raw, tied);
			} else if (node.tagName === "backup" || node.tagName === "forward") {
				const durationDiv = Number(
					node.getElementsByTagName("duration")[0]?.textContent ?? "0",
				);
				const shift = durationDiv / dividers.divisions;
				dividers.cursor += node.tagName === "backup" ? -shift : shift;
			}
		}
	}
	const base = melodyFromRaw(raw);
	if (!base.ok) return base;
	const titleNode =
		doc.getElementsByTagName("work-title")[0] ??
		doc.getElementsByTagName("movement-title")[0];
	return {
		...base,
		bpm: clampBpm(xmlTempo(doc)),
		beatsPerBar,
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
	if (lower.endsWith(".txt")) {
		const parsed = parseMelody(new TextDecoder().decode(buffer));
		if (!parsed.ok) return parsed;
		return {
			ok: true,
			notes: parsed.notes,
			bpm: null,
			beatsPerBar: null,
			title: fileBaseName(fileName),
		};
	}
	return {
		ok: false,
		error: "Unsupported file — use a .mid, .mxl, .musicxml, .xml or .txt file.",
	};
};
