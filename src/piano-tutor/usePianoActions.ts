import { notifications } from "@mantine/notifications";
import { type Dispatch, type SetStateAction, useCallback } from "react";
import { playTone, primeAudio } from "./audio";
import { CUSTOM_PIECE_ID, type CustomSong } from "./custom-song";
import { clearEarStatsForPiece } from "./ear-coordination";
import type { HandMode } from "./pieces";
import type { PracticeRun } from "./practice-log";
import { clearSheetFollowForPiece } from "./sheet-follow";

const revealTabs = () => {
	const tabs = document.querySelector(".pt-tabs");
	if (!tabs) return;
	const top = window.scrollY + tabs.getBoundingClientRect().top - 12;
	window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
};

type PianoActionArgs = {
	readonly selectPiece: (value: string | null) => void;
	readonly saveCustom: (song: CustomSong) => boolean;
	readonly removeCustom: () => void;
	readonly resetPiece: (pieceId: string) => void;
	readonly resetLoop: () => void;
	readonly selectRange: (key: string) => void;
	readonly activePieceId: string;
	readonly activePieceRevision: number;
	readonly changeHand: (hand: HandMode) => void;
	readonly openRun: (pieceId: string, rangeKey: string, hand: HandMode) => void;
	readonly setFocusPlayRequest: Dispatch<SetStateAction<number>>;
	readonly setTab: (value: string) => void;
};

export const usePianoActions = ({
	selectPiece,
	saveCustom,
	removeCustom,
	resetPiece,
	resetLoop,
	selectRange,
	activePieceId,
	activePieceRevision,
	changeHand,
	openRun,
	setFocusPlayRequest,
	setTab,
}: PianoActionArgs) => {
	const handlePieceChange = (value: string | null) => {
		selectPiece(value);
		resetLoop();
		setFocusPlayRequest((count) => count + 1);
	};

	const handleCustomSave = (song: CustomSong) => {
		const contentChanged = saveCustom(song);
		if (contentChanged) {
			resetPiece(CUSTOM_PIECE_ID);
			notifications.show({
				color: "yellow",
				title: "Song updated",
				message:
					"Notes changed — progress, log, tricky notes, sheet cursor, ear stats and loop speed for this song were reset.",
			});
		} else {
			notifications.show({
				color: "green",
				title: "Song saved",
				message:
					"Title, tempo and time signature were updated — notes and progress were kept.",
			});
		}
		resetLoop();
		setFocusPlayRequest((count) => count + 1);
	};

	const handleCustomRemove = () => {
		removeCustom();
		resetPiece(CUSTOM_PIECE_ID);
		resetLoop();
		notifications.show({
			color: "yellow",
			title: "Song removed",
			message:
				"Your custom song, progress, log, tricky notes, sheet cursor and ear stats were cleared.",
		});
		setFocusPlayRequest((count) => count + 1);
	};

	const handleStrike = useCallback((note: number) => {
		primeAudio();
		playTone(note, 0.7, { soft: true });
	}, []);

	const handleRangeChange = (key: string) => {
		setFocusPlayRequest((count) => count + 1);
		selectRange(key);
		resetLoop();
	};

	const handleHandChange = (next: HandMode) => {
		resetLoop();
		changeHand(next);
		setFocusPlayRequest((count) => count + 1);
	};

	const handlePracticeRange = (key: string) => {
		setFocusPlayRequest((count) => count + 1);
		selectRange(key);
		resetLoop();
		setTab("practice");
		window.setTimeout(revealTabs, 0);
	};

	const handleResetProgress = () => {
		resetPiece(activePieceId);
		clearSheetFollowForPiece(activePieceId);
		clearEarStatsForPiece(activePieceId, activePieceRevision);
		resetLoop();
		notifications.show({
			color: "yellow",
			title: "Progress reset",
			message:
				"Best scores, log, tricky notes, sheet cursor, ear stats and loop speed for this song were cleared.",
		});
	};

	const handleOpenEar = () => {
		setTab("ear");
		window.setTimeout(revealTabs, 0);
	};

	const handleOpenRun = (run: PracticeRun) => {
		openRun(run.pieceId, run.rangeKey, run.hand ?? "both");
		resetLoop();
		setFocusPlayRequest((count) => count + 1);
		window.setTimeout(revealTabs, 0);
	};

	const handleSectionShortcut = useCallback(
		(key: string) => {
			setFocusPlayRequest((count) => count + 1);
			selectRange(key);
			resetLoop();
		},
		[selectRange, resetLoop, setFocusPlayRequest],
	);

	return {
		handlePieceChange,
		handleCustomSave,
		handleCustomRemove,
		handleStrike,
		handleRangeChange,
		handleHandChange,
		handlePracticeRange,
		handleResetProgress,
		handleOpenEar,
		handleOpenRun,
		handleSectionShortcut,
	};
};
