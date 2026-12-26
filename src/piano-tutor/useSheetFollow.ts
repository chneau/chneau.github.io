import { useCallback, useEffect, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { useNoteInput } from "./note-input";
import type { Piece, PracticeStep } from "./pieces";
import {
	followPress,
	initialSheetFollow,
	type SheetFollowState,
} from "./sheet-follow";

type StoredFollowProgress = {
	readonly pieceId: string;
	readonly cursor: number;
	readonly partial: readonly number[];
};

type SheetFollowController = {
	readonly follow: boolean;
	readonly setFollow: (on: boolean) => void;
	readonly state: SheetFollowState;
	readonly reset: () => void;
	readonly startAt: (index: number) => void;
	readonly press: (midi: number) => void;
};

export const useSheetFollow = (
	piece: Piece,
	steps: readonly PracticeStep[],
	onVerdict: (midi: number, wrong: boolean) => void,
): SheetFollowController => {
	const { subscribe } = useNoteInput();
	const [follow, setFollow] = usePersistentState<boolean>(
		"piano-tutor:sheet-follow",
		false,
	);
	const [progress, setProgress] = usePersistentState<StoredFollowProgress>(
		"piano-tutor:sheet-follow-progress",
		{ pieceId: "", cursor: 0, partial: [] },
	);
	const [state, setState] = useState<SheetFollowState>(() => {
		if (progress.pieceId !== piece.id) return initialSheetFollow();
		return {
			cursor: Math.min(progress.cursor, steps.length),
			partial: progress.partial,
			wrong: null,
		};
	});
	const stateRef = useRef(state);

	const press = useCallback(
		(midi: number) => {
			const outcome = followPress(stateRef.current, midi, steps);
			stateRef.current = outcome.state;
			setState(outcome.state);
			setProgress({
				pieceId: piece.id,
				cursor: outcome.state.cursor,
				partial: outcome.state.partial,
			});
			onVerdict(midi, outcome.verdict === "wrong");
		},
		[steps, piece.id, setProgress, onVerdict],
	);

	useEffect(() => {
		if (!follow) return;
		return subscribe(press);
	}, [follow, subscribe, press]);

	const reset = () => {
		const fresh = initialSheetFollow();
		stateRef.current = fresh;
		setState(fresh);
		setProgress({ pieceId: piece.id, cursor: 0, partial: [] });
	};

	const startAt = useCallback(
		(index: number) => {
			const next: SheetFollowState = {
				cursor: index,
				partial: [],
				wrong: null,
			};
			stateRef.current = next;
			setState(next);
			setProgress({ pieceId: piece.id, cursor: index, partial: [] });
		},
		[piece.id, setProgress],
	);

	return { follow, setFollow, state, reset, startAt, press };
};
