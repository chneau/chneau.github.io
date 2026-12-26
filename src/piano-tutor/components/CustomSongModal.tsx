import {
	Alert,
	Button,
	FileButton,
	Group,
	Modal,
	NumberInput,
	SegmentedControl,
	Stack,
	Text,
	Textarea,
	TextInput,
} from "@mantine/core";
import { Music, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import {
	type CustomSong,
	MELODY_EXAMPLE,
	notesToText,
	parseMelody,
} from "../custom-song";
import { type FileImportResult, importSongFile } from "../file-import";
import { noteName, type PieceNote } from "../pieces";

type CustomSongModalProps = {
	readonly initialSong: CustomSong | null;
	readonly onSave: (song: CustomSong) => void;
	readonly onRemove: () => void;
	readonly onClose: () => void;
};

const TIME_OPTIONS = [
	{ label: "3 beats (3/4)", value: "3" },
	{ label: "4 beats (4/4)", value: "4" },
];

const timeLabelOf = (value: string): string =>
	value.includes("/") ? value : `${value}/4`;

const timeSpecOf = (value: string): { beatsPerBar: number; meter?: string } => {
	if (value.includes("/")) {
		const [numerator = 4, denominator = 4] = value.split("/").map(Number);
		const beatsPerBar =
			numerator > 0 && denominator > 0 ? (numerator * 4) / denominator : 4;
		return { beatsPerBar, meter: value };
	}
	const beatsPerBar = Number(value) === 3 ? 3 : 4;
	return { beatsPerBar };
};

const timeValueOfSong = (song: CustomSong | null): string => {
	if (!song) return "4";
	if (song.meter) return song.meter;
	return song.beatsPerBar === 3 ? "3" : "4";
};

const isRichNotes = (notes: readonly PieceNote[]): boolean => {
	if (notes.some((note) => note.hand !== undefined)) return true;
	const starts = new Set<number>();
	for (const note of notes) {
		const key = Math.round(note.start * 1000);
		if (starts.has(key)) return true;
		starts.add(key);
	}
	return false;
};

const EMPTY_NOTES: readonly PieceNote[] = [];

const timeOptionsFor = (time: string) =>
	TIME_OPTIONS.some((option) => option.value === time)
		? TIME_OPTIONS
		: [
				{
					label: time.includes("/") ? `${time} time` : `${time} beats`,
					value: time,
				},
				...TIME_OPTIONS,
			];

const importStatusText = (
	importedName: string | null,
	keptFileNotes: boolean,
): string => {
	if (!importedName) {
		return "Or pick a MIDI / MusicXML / .mxl / .abc file — chords and both hands are kept.";
	}
	return keptFileNotes
		? `Loaded ${importedName} — kept every note and both hands.`
		: `Loaded ${importedName} — melody line only.`;
};

const importedTimeOf = (result: {
	readonly meter: string | null;
	readonly beatsPerBar: number | null;
}): string | null => {
	if (result.meter) return result.meter;
	if (result.beatsPerBar === 3) return "3";
	if (result.beatsPerBar === 4) return "4";
	return null;
};

const titleForImport = (
	resultTitle: string | null,
	fileName: string,
	currentTitle: string,
): string | null => {
	if (resultTitle) return resultTitle.slice(0, 40);
	if (currentTitle !== "My song") return null;
	return (
		fileName
			.replace(/\.[^.]+$/, "")
			.trim()
			.slice(0, 40) || "My song"
	);
};

const initialStateOf = (song: CustomSong | null) => {
	const rich = song ? isRichNotes(song.notes) : false;
	return {
		title: song?.title ?? "My song",
		bpm: song?.bpm ?? 80,
		time: timeValueOfSong(song),
		fileNotes: song && rich ? song.notes : null,
		melody: !song ? MELODY_EXAMPLE : rich ? "" : notesToText(song.notes),
	};
};

const summarize = (notes: readonly PieceNote[], beatsPerBar: number) => {
	if (notes.length === 0) return null;
	const end = notes.reduce(
		(most, note) => Math.max(most, note.start + note.duration),
		0,
	);
	const midis = notes.map((note) => note.midi);
	return {
		count: notes.length,
		bothHands: notes.some((note) => note.hand !== undefined),
		bars: Math.max(1, Math.ceil(end / beatsPerBar)),
		range: `${noteName(Math.min(...midis))}–${noteName(Math.max(...midis))}`,
	};
};

export const CustomSongModal = ({
	initialSong,
	onSave,
	onRemove,
	onClose,
}: CustomSongModalProps) => {
	const [initial] = useState(() => initialStateOf(initialSong));
	const [title, setTitle] = useState(initial.title);
	const [fileNotes, setFileNotes] = useState<readonly PieceNote[] | null>(
		initial.fileNotes,
	);
	const [melody, setMelody] = useState(initial.melody);
	const [bpm, setBpm] = useState(initial.bpm);
	const [time, setTime] = useState(initial.time);
	const [importError, setImportError] = useState<string | null>(null);
	const [importedName, setImportedName] = useState<string | null>(null);
	const parsed = fileNotes ? null : parseMelody(melody);
	const { beatsPerBar, meter } = timeSpecOf(time);
	const timeOptions = timeOptionsFor(time);
	const modeNotes: readonly PieceNote[] =
		fileNotes ?? (parsed?.ok ? parsed.notes : EMPTY_NOTES);
	const summary = summarize(modeNotes, beatsPerBar);

	const handleSave = () => {
		if (modeNotes.length === 0) return;
		onSave({
			title: title.trim() || "My song",
			bpm: Math.min(160, Math.max(40, Math.round(bpm || 80))),
			beatsPerBar,
			...(meter ? { meter } : {}),
			notes: modeNotes,
		});
	};

	const handleTypeInstead = () => {
		if (!fileNotes) return;
		const text = notesToText(fileNotes);
		setFileNotes(null);
		setMelody(text.length > 0 ? text : MELODY_EXAMPLE);
	};

	const applyImport = (
		result: FileImportResult & { ok: true },
		fileName: string,
	) => {
		const rich = isRichNotes(result.notes);
		if (rich) {
			setFileNotes(result.notes);
			setMelody("");
		} else {
			setFileNotes(null);
			setMelody(notesToText(result.notes));
		}
		if (result.bpm !== null) setBpm(result.bpm);
		const importedTime = importedTimeOf(result);
		if (importedTime) setTime(importedTime);
		const nextTitle = titleForImport(result.title, fileName, title);
		if (nextTitle) setTitle(nextTitle);
		setImportedName(fileName);
	};

	const handleFile = async (payload: File | File[] | null) => {
		const file = Array.isArray(payload) ? (payload[0] ?? null) : payload;
		if (!file) return;
		setImportError(null);
		try {
			const result = await importSongFile(file.name, await file.arrayBuffer());
			if (!result.ok) {
				setImportError(result.error);
				return;
			}
			applyImport(result, file.name);
		} catch {
			setImportError("Couldn't read that file.");
		}
	};

	const importStatus = importStatusText(importedName, fileNotes !== null);

	return (
		<Modal
			opened
			onClose={onClose}
			title="Practice your own song"
			centered
			size="lg"
		>
			<Stack gap="sm">
				<Text size="sm">
					Type a melody with letters. Each note lasts one beat by default: add{" "}
					<code>:2</code> to hold it for two beats, <code>R</code> for a rest,{" "}
					<code>-</code> to keep holding the note before, and <code>|</code> for
					a bar line.
				</Text>
				<Group gap="xs" align="center" wrap="wrap">
					<FileButton
						onChange={handleFile}
						accept=".mid,.midi,.mxl,.musicxml,.xml,.abc,.txt"
					>
						{(props) => (
							<Button
								{...props}
								size="xs"
								variant="light"
								leftSection={<Upload size={14} />}
							>
								Import a file (.mid, .mxl, .musicxml, .abc, .txt)
							</Button>
						)}
					</FileButton>
					<Text size="xs" c="dimmed">
						{importStatus}
					</Text>
				</Group>
				{importError ? (
					<Alert color="red" p="xs">
						{importError}
					</Alert>
				) : null}
				<Group grow gap="sm" align="flex-end">
					<TextInput
						label="Song name"
						value={title}
						onChange={(event) => setTitle(event.currentTarget.value)}
						maxLength={40}
					/>
					<NumberInput
						label="Tempo (BPM)"
						value={bpm}
						onChange={(value) => setBpm(typeof value === "number" ? value : 80)}
						min={40}
						max={160}
						step={2}
					/>
				</Group>
				<SegmentedControl
					size="xs"
					data={timeOptions}
					value={time}
					onChange={setTime}
					aria-label="Time signature"
				/>
				{fileNotes ? (
					<Group justify="space-between" gap="xs" wrap="wrap">
						<Text size="xs" c="dimmed">
							Notes came from the imported file — re-import to change them.
						</Text>
						<Button variant="subtle" size="xs" onClick={handleTypeInstead}>
							Type notes instead
						</Button>
					</Group>
				) : (
					<Textarea
						label="Notes"
						description="Letters A–G, optional # or b and octave (default octave 4)."
						value={melody}
						onChange={(event) => setMelody(event.currentTarget.value)}
						minRows={3}
						autosize
						spellCheck={false}
						className="pt-customsong__input"
					/>
				)}
				{summary ? (
					<Alert color="green" p="xs">
						{summary.count} notes
						{summary.bothHands ? " · both hands" : ""} · {summary.bars}{" "}
						{summary.bars === 1 ? "bar" : "bars"} · {timeLabelOf(time)} time ·
						keys {summary.range}
					</Alert>
				) : parsed && !parsed.ok ? (
					<Alert color="red" p="xs">
						{parsed.error}
					</Alert>
				) : null}
				<Group justify="space-between" gap="xs" wrap="wrap">
					<Group gap="xs">
						<Button
							variant="subtle"
							size="xs"
							leftSection={<Music size={14} />}
							onClick={() => {
								setFileNotes(null);
								setMelody(MELODY_EXAMPLE);
							}}
						>
							Use example
						</Button>
						{initialSong ? (
							<Button
								variant="subtle"
								color="red"
								size="xs"
								leftSection={<Trash2 size={14} />}
								onClick={onRemove}
							>
								Remove my song
							</Button>
						) : null}
					</Group>
					<Button
						size="sm"
						onClick={handleSave}
						disabled={modeNotes.length === 0}
					>
						Save &amp; practice
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
};
