import { Button, Select } from "@mantine/core";
import { Music, Pencil } from "lucide-react";
import { useState } from "react";
import type { CustomSong } from "../custom-song";
import type { Piece } from "../pieces";
import { CustomSongModal } from "./CustomSongModal";

type SongPickerProps = {
	readonly pieces: readonly Piece[];
	readonly piece: Piece;
	readonly customSong: CustomSong | null;
	readonly onPieceChange: (value: string | null) => void;
	readonly onCustomSave: (song: CustomSong) => void;
	readonly onCustomRemove: () => void;
};

export const SongPicker = ({
	pieces,
	piece,
	customSong,
	onPieceChange,
	onCustomSave,
	onCustomRemove,
}: SongPickerProps) => {
	const [customOpen, setCustomOpen] = useState(false);
	return (
		<div className="pt-hero__pick">
			<Select
				aria-label="Choose a song"
				placeholder="Choose a song"
				leftSection={<Music size={16} />}
				allowDeselect={false}
				data={pieces.map((entry) => ({
					value: entry.id,
					label: `${entry.title} — ${entry.composer}`,
				}))}
				value={piece.id}
				onChange={onPieceChange}
			/>
			<Button
				variant="subtle"
				size="xs"
				mt={6}
				leftSection={customSong ? <Pencil size={14} /> : <Music size={14} />}
				onClick={() => setCustomOpen(true)}
				className="pt-no-print"
			>
				{customSong ? "Edit my song" : "Practice your own song…"}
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
