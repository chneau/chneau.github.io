import {
	Alert,
	Button,
	Group,
	Modal,
	NumberInput,
	SegmentedControl,
	Stack,
	Text,
	Textarea,
	TextInput,
} from "@mantine/core";
import { Music, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { type CustomSong, MELODY_EXAMPLE, parseMelody } from "../custom-song";
import { noteName, octaveOf, pitchLetter } from "../pieces";

type CustomSongModalProps = {
	readonly initialSong: CustomSong | null;
	readonly onSave: (song: CustomSong) => void;
	readonly onRemove: () => void;
	readonly onClose: () => void;
};

const notesToText = (song: CustomSong): string =>
	song.notes
		.map((note) => {
			const name = `${pitchLetter(note.midi)}${octaveOf(note.midi)}`;
			return note.duration === 1 ? name : `${name}:${note.duration}`;
		})
		.join(" ");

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
		initialSong ? notesToText(initialSong) : MELODY_EXAMPLE,
	);
	const [bpm, setBpm] = useState(initialSong?.bpm ?? 80);
	const [beats, setBeats] = useState(
		initialSong ? String(initialSong.beatsPerBar) : "4",
	);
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
