import { Badge, Button, Group, Select, Stack, Text } from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import { Music, Pencil } from "lucide-react";
import { useState } from "react";
import type { CustomSong } from "../custom-song";
import { hasBothHands, type Piece, phrasesOf } from "../pieces";
import { EMPTY_PROGRESS, type ProgressMap, sectionMastered } from "../progress";
import { CustomSongModal } from "./CustomSongModal";

type SongPickerProps = {
	readonly pieces: readonly Piece[];
	readonly piece: Piece;
	readonly progress: ProgressMap;
	readonly customSong: CustomSong | null;
	readonly onPieceChange: (value: string | null) => void;
	readonly onCustomSave: (song: CustomSong) => void;
	readonly onCustomRemove: () => void;
};

const DIFFICULTY_COLOR: Readonly<Record<string, string>> = {
	"First notes": "teal",
	Easy: "blue",
	"Getting there": "violet",
};

const normalize = (value: string): string =>
	value
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();

export const SongPicker = ({
	pieces,
	piece,
	progress,
	customSong,
	onPieceChange,
	onCustomSave,
	onCustomRemove,
}: SongPickerProps) => {
	const [customOpen, setCustomOpen] = useState(false);
	const [search, setSearch] = useState<string | undefined>(undefined);
	const { height: viewportHeight } = useViewportSize();
	return (
		<div className="pt-hero__pick">
			<Select
				aria-label="Choose a song"
				placeholder="Choose a song — type to search"
				leftSection={<Music size={16} />}
				allowDeselect={false}
				searchable
				searchValue={search}
				onSearchChange={setSearch}
				selectFirstOptionOnChange
				onDropdownOpen={() => setSearch("")}
				onDropdownClose={() => setSearch(undefined)}
				filter={({ options, search: queryText }) => {
					const query = normalize(queryText.trim());
					if (!query) return options;
					return options.filter((option) => {
						if (!("value" in option)) return false;
						const entry = pieces.find((item) => item.id === option.value);
						if (!entry) {
							return normalize(String(option.label ?? "")).includes(query);
						}
						return normalize(
							`${entry.title} ${entry.composer} ${entry.origin} ${entry.difficulty} ${entry.blurb}`,
						).includes(query);
					});
				}}
				data={pieces.map((entry) => ({
					value: entry.id,
					label: `${entry.title} — ${entry.composer}`,
				}))}
				value={piece.id}
				onChange={(value) => {
					onPieceChange(value);
					if (document.activeElement instanceof HTMLElement) {
						document.activeElement.blur();
					}
				}}
				maxDropdownHeight={
					viewportHeight > 0
						? Math.min(460, Math.max(180, viewportHeight - 150))
						: 460
				}
				renderOption={({ option }) => {
					const entry = pieces.find((item) => item.id === option.value);
					if (!entry) return option.label;
					const entryProgress = progress[entry.id] ?? EMPTY_PROGRESS;
					const best = entryProgress.bestAccuracy;
					const sections = phrasesOf(entry);
					const allLearned =
						sections.length > 0 &&
						sections.every((phrase) =>
							sectionMastered(entryProgress, phrase.key),
						);
					return (
						<Group
							justify="space-between"
							gap="xs"
							wrap="nowrap"
							className="pt-songopt"
						>
							<Stack gap={0} className="pt-songopt__text">
								<Text size="sm" fw={600} truncate>
									{entry.title}
								</Text>
								<Text size="xs" c="dimmed" truncate>
									{entry.composer} · {entry.bpm} BPM
									{hasBothHands(entry) ? " · Both hands" : ""}
								</Text>
							</Stack>
							<Group gap={4} wrap="nowrap">
								{allLearned ? (
									<Badge size="xs" variant="light" color="green">
										All learned
									</Badge>
								) : best > 0 ? (
									<Text size="xs" fw={600} c="green">
										Best {best}%
									</Text>
								) : null}
								<Badge
									size="xs"
									variant="light"
									color={DIFFICULTY_COLOR[entry.difficulty] ?? "gray"}
								>
									{entry.difficulty}
								</Badge>
							</Group>
						</Group>
					);
				}}
			/>
			<Button
				variant="subtle"
				size="xs"
				mt={6}
				leftSection={customSong ? <Pencil size={14} /> : <Music size={14} />}
				onClick={() => setCustomOpen(true)}
				className="pt-no-print"
				aria-label={customSong ? "Edit my song" : "Practice your own song"}
			>
				<span className="pt-hero__own-label">
					{customSong ? "Edit my song" : "Practice your own song…"}
				</span>
			</Button>
			{customOpen ? (
				<CustomSongModal
					initialSong={customSong}
					onSave={(song) => {
						onCustomSave(song);
						setCustomOpen(false);
					}}
					onRemove={() => {
						onCustomRemove();
						setCustomOpen(false);
					}}
					onClose={() => setCustomOpen(false)}
				/>
			) : null}
		</div>
	);
};
