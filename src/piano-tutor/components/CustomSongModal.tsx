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
import { useMemo, useState } from "react";
import {
	type CustomSong,
	MELODY_EXAMPLE,
	notesToText,
	parseMelody,
} from "../custom-song";
import { importSongFile } from "../file-import";
import { noteName } from "../pieces";

type CustomSongModalProps = {
	readonly initialSong: CustomSong | null;
	readonly onSave: (song: CustomSong) => void;
	readonly onRemove: () => void;
	readonly onClose: () => void;
};

const BEAT_OPTIONS = [
	{ label: "3 beats", value: "3" },
	{ label: "4 beats", value: "4" },
];

export const CustomSongModal = ({
	initialSong,
	onSave,
	onRemove,
	onClose,
}: CustomSongModalProps) => {
	const [title, setTitle] = useState(initialSong?.title ?? "My song");
	const [melody, setMelody] = useState(() =>
		initialSong ? notesToText(initialSong.notes) : MELODY_EXAMPLE,
	);
	const [bpm, setBpm] = useState(initialSong?.bpm ?? 80);
	const [beats, setBeats] = useState(
		initialSong ? String(initialSong.beatsPerBar) : "4",
	);
	const [importError, setImportError] = useState<string | null>(null);
	const [importedName, setImportedName] = useState<string | null>(null);
	const parsed = useMemo(() => parseMelody(melody), [melody]);
	const beatsPerBar = Number(beats) === 3 ? 3 : 4;
	const summary = useMemo(() => {
		if (!parsed.ok) return null;
		const notes = parsed.notes;
		const last = notes[notes.length - 1];
		const totalBeats = last ? last.start + last.duration : 0;
		const midis = notes.map((note) => note.midi);
		return {
			count: notes.length,
			bars: Math.max(1, Math.ceil(totalBeats / beatsPerBar)),
			range: `${noteName(Math.min(...midis))}–${noteName(Math.max(...midis))}`,
		};
	}, [parsed, beatsPerBar]);

	const handleSave = () => {
		if (!parsed.ok) return;
		onSave({
			title: title.trim() || "My song",
			bpm: Math.min(160, Math.max(40, Math.round(bpm || 80))),
			beatsPerBar,
			notes: parsed.notes,
		});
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
			setMelody(notesToText(result.notes));
			if (result.bpm !== null) setBpm(result.bpm);
			if (result.beatsPerBar !== null) {
				setBeats(result.beatsPerBar === 3 ? "3" : "4");
			}
			if (result.title) {
				setTitle(result.title.slice(0, 40));
			} else if (title === "My song") {
				setTitle(
					file.name
						.replace(/\.[^.]+$/, "")
						.trim()
						.slice(0, 40) || "My song",
				);
			}
			setImportedName(file.name);
		} catch {
			setImportError("Couldn't read that file.");
		}
	};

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
						accept=".mid,.midi,.mxl,.musicxml,.xml,.txt"
					>
						{(props) => (
							<Button
								{...props}
								size="xs"
								variant="light"
								leftSection={<Upload size={14} />}
							>
								Import a file (.mid, .mxl, .musicxml, .txt)
							</Button>
						)}
					</FileButton>
					<Text size="xs" c="dimmed">
						{importedName
							? `Loaded ${importedName} — melody line only.`
							: "Or pick a MIDI / MusicXML / .mxl file — the highest note becomes the melody."}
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
					data={BEAT_OPTIONS}
					value={beats}
					onChange={setBeats}
					aria-label="Beats per bar"
				/>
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
				{parsed.ok && summary ? (
					<Alert color="green" p="xs">
						{summary.count} notes · {summary.bars}{" "}
						{summary.bars === 1 ? "bar" : "bars"} · {beatsPerBar}/4 time · keys{" "}
						{summary.range}
					</Alert>
				) : (
					<Alert color="red" p="xs">
						{parsed.ok ? "" : parsed.error}
					</Alert>
				)}
				<Group justify="space-between" gap="xs" wrap="wrap">
					<Group gap="xs">
						<Button
							variant="subtle"
							size="xs"
							leftSection={<Music size={14} />}
							onClick={() => setMelody(MELODY_EXAMPLE)}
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
					<Button size="sm" onClick={handleSave} disabled={!parsed.ok}>
						Save &amp; practice
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
};
