import {
	Badge,
	Button,
	CloseButton,
	Group,
	Select,
	Stack,
	Text,
} from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { Check, Link2, Music, Pencil } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { CUSTOM_PIECE_ID, type CustomSong } from "../custom-song";
import {
	type HandMode,
	hasBothHands,
	type Piece,
	phrasesOf,
	rangeHasHand,
	singleHandInRange,
} from "../pieces";
import {
	EMPTY_PROGRESS,
	handBestAccuracy,
	type ProgressMap,
	sectionLearned,
} from "../progress";

const CustomSongModal = lazy(() =>
	import("./CustomSongModal").then((module) => ({
		default: module.CustomSongModal,
	})),
);

type SongPickerProps = {
	readonly pieces: readonly Piece[];
	readonly piece: Piece;
	readonly hand: HandMode;
	readonly progress: ProgressMap;
	readonly customSong: CustomSong | null;
	readonly shareUrl: string;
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

const optionMetaFor = (entry: Piece, progress: ProgressMap, hand: HandMode) => {
	const entryProgress = progress[entry.id] ?? EMPTY_PROGRESS;
	const best = handBestAccuracy(entry, entryProgress, hand);
	const sections = phrasesOf(entry).filter(
		(phrase) => hand === "both" || rangeHasHand(entry, phrase, hand),
	);
	const allLearned =
		sections.length > 0 &&
		sections.every((phrase) =>
			sectionLearned(
				entryProgress,
				phrase.key,
				hand,
				singleHandInRange(entry, phrase),
			),
		);
	const hasLeft = entry.notes.some((note) => note.hand === "left");
	const hasRight = entry.notes.some((note) => note.hand !== "left");
	const hands = hasBothHands(entry)
		? "both hands two hands right hand left hand"
		: hasLeft
			? "one hand single hand left hand"
			: hasRight
				? "one hand single hand right hand"
				: "one hand single hand";
	const state = allLearned ? "learned" : best > 0 ? "practiced" : "new";
	const custom =
		entry.id === CUSTOM_PIECE_ID ? "custom my song own song imported" : "";
	return {
		best,
		allLearned,
		searchText: normalize(
			`${entry.title} ${entry.composer} ${entry.origin} ${entry.difficulty} ${entry.blurb} ${hands} ${state} ${custom}`,
		),
	};
};

const writeClipboard = async (text: string): Promise<boolean> => {
	if (navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {}
	}
	const area = document.createElement("textarea");
	area.value = text;
	area.readOnly = true;
	area.style.position = "fixed";
	area.style.opacity = "0";
	area.style.pointerEvents = "none";
	document.body.appendChild(area);
	area.focus();
	area.select();
	let copied = false;
	try {
		copied = document.execCommand("copy");
	} catch {
		copied = false;
	}
	area.remove();
	return copied;
};

export const SongPicker = ({
	pieces,
	piece,
	hand,
	progress,
	customSong,
	shareUrl,
	onPieceChange,
	onCustomSave,
	onCustomRemove,
}: SongPickerProps) => {
	const [customOpen, setCustomOpen] = useState(false);
	const [search, setSearch] = useState<string | undefined>(undefined);
	const [searchOpen, setSearchOpen] = useState(false);
	const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
	const copied = copiedUrl === shareUrl;
	const isCustomPiece = piece.id === CUSTOM_PIECE_ID;
	const searchActive = Boolean(search) && searchOpen;
	const resetSearch = () => {
		setSearch(undefined);
		setSearchOpen(false);
	};
	const copiedTimerRef = useRef(0);
	const { height: viewportHeight } = useViewportSize();
	useEffect(() => () => window.clearTimeout(copiedTimerRef.current), []);
	const handleCopyLink = async () => {
		const url = shareUrl;
		if (!(await writeClipboard(url))) {
			notifications.show({
				color: "red",
				title: "Couldn't copy the link",
				message: shareUrl,
			});
			return;
		}
		setCopiedUrl(url);
		window.clearTimeout(copiedTimerRef.current);
		copiedTimerRef.current = window.setTimeout(
			() => setCopiedUrl((current) => (current === url ? null : current)),
			2000,
		);
		notifications.show({
			color: "green",
			title: "Link copied",
			message: isCustomPiece
				? "Custom songs stay on this device — this link opens it here."
				: "It opens this song, section and hand.",
		});
	};
	return (
		<div className="pt-hero__pick">
			<Select
				aria-label="Choose a song"
				placeholder="Choose a song — type to search"
				leftSection={<Music size={16} />}
				allowDeselect={false}
				searchable
				nothingFoundMessage="No songs match that search."
				searchValue={search}
				onSearchChange={setSearch}
				rightSection={
					searchActive ? (
						<CloseButton
							size="xs"
							aria-label="Clear song search"
							onMouseDown={(event) => {
								event.preventDefault();
								event.stopPropagation();
							}}
							onClick={(event) => {
								event.stopPropagation();
								setSearch("");
							}}
						/>
					) : undefined
				}
				rightSectionPointerEvents={searchActive ? "all" : "none"}
				selectFirstOptionOnChange
				onDropdownOpen={() => {
					setSearch("");
					setSearchOpen(true);
				}}
				onDropdownClose={resetSearch}
				filter={({ options, search: queryText }) => {
					const query = normalize(queryText.trim());
					if (!query) return options;
					return options.filter((option) => {
						if (!("value" in option)) return false;
						const entry = pieces.find((item) => item.id === option.value);
						if (!entry) {
							return normalize(String(option.label ?? "")).includes(query);
						}
						return optionMetaFor(entry, progress, hand).searchText.includes(
							query,
						);
					});
				}}
				data={pieces.map((entry) => ({
					value: entry.id,
					label: entry.title,
				}))}
				value={piece.id}
				onChange={(value) => {
					onPieceChange(value);
					resetSearch();
					if (document.activeElement instanceof HTMLElement) {
						document.activeElement.blur();
					}
				}}
				comboboxProps={{ width: "min(calc(100vw - 24px), 340px)" }}
				maxDropdownHeight={
					viewportHeight > 0
						? Math.min(460, Math.max(180, viewportHeight - 150))
						: 460
				}
				renderOption={({ option }) => {
					const entry = pieces.find((item) => item.id === option.value);
					if (!entry) return option.label;
					const { best, allLearned } = optionMetaFor(entry, progress, hand);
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
								<Text
									size="xs"
									c="dimmed"
									truncate
									className="pt-songopt__meta"
								>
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
									<Text
										size="xs"
										fw={600}
										c="green"
										className="pt-songopt__best"
									>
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
			<Group gap={4} mt={6} wrap="wrap">
				<Button
					variant="subtle"
					size="xs"
					leftSection={customSong ? <Pencil size={14} /> : <Music size={14} />}
					onClick={() => setCustomOpen(true)}
					className="pt-no-print"
					aria-label={customSong ? "Edit my song" : "Practice your own song"}
				>
					<span className="pt-hero__own-label">
						{customSong ? "Edit my song" : "Practice your own song…"}
					</span>
				</Button>
				<Button
					variant="subtle"
					size="xs"
					color={copied ? "green" : undefined}
					leftSection={copied ? <Check size={14} /> : <Link2 size={14} />}
					onClick={() => void handleCopyLink()}
					className="pt-no-print pt-hero__copy"
					aria-label={
						copied
							? "Link copied"
							: isCustomPiece
								? "Copy link to this custom song"
								: "Copy link to this song and section"
					}
					title={
						isCustomPiece
							? "Copy link to this custom song (only works in this browser)"
							: "Copy link to this song and section"
					}
				>
					<span className="pt-hero__copy-label">
						{copied ? "Link copied" : "Copy link"}
					</span>
				</Button>
			</Group>
			{customOpen ? (
				<Suspense fallback={null}>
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
				</Suspense>
			) : null}
		</div>
	);
};
