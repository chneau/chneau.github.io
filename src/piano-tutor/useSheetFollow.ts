import { useCallback, useEffect, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { useNoteInput } from "./note-input";
import type { HandMode, Piece, PracticeStep } from "./pieces";
import {
	followPress,
	initialSheetFollow,
	type SheetFollowState,
} from "./sheet-follow";

type StoredFollow = {
	readonly cursor: number;
	readonly partial: readonly number[];
};

type StoredFollowMap = Readonly<Record<string, StoredFollow>>;

type LegacyFollowProgress = {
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
	hand: HandMode = "both",
): SheetFollowController => {
	const storageKey = hand === "both" ? piece.id : `${piece.id}:${hand}`;
	const { subscribe } = useNoteInput();
	const [follow, setFollow] = usePersistentState<boolean>(
		"piano-tutor:sheet-follow",
		false,
	);
	const [stored, setStored] = usePersistentState<StoredFollowMap>(
		"piano-tutor:sheet-follow-per-piece",
		{},
	);
	const [legacy] = usePersistentState<LegacyFollowProgress>(
		"piano-tutor:sheet-follow-progress",
		{ pieceId: "", cursor: 0, partial: [] },
	);
	const legacyFor = useCallback(
		(): StoredFollow | undefined =>
			legacy.pieceId === piece.id
				? { cursor: legacy.cursor, partial: legacy.partial }
				: undefined,
		[legacy.pieceId, legacy.cursor, legacy.partial, piece.id],
	);
	const loadState = useCallback(
		(key: string, currentHand: HandMode): SheetFollowState => {
			const saved =
				stored[key] ?? (currentHand === "both" ? legacyFor() : undefined);
			if (!saved) return initialSheetFollow();
			return {
				cursor: Math.min(saved.cursor, steps.length),
				partial: saved.partial,
				wrong: null,
			};
		},
		[stored, legacyFor, steps.length],
	);
	const [state, setState] = useState<SheetFollowState>(() =>
		loadState(storageKey, hand),
	);
	const stateRef = useRef(state);
	const previousKeyRef = useRef(storageKey);

	useEffect(() => {
		if (previousKeyRef.current === storageKey) return;
		previousKeyRef.current = storageKey;
		const next = loadState(storageKey, hand);
		stateRef.current = next;
		setState(next);
	}, [storageKey, hand, loadState]);

	const persist = useCallback(
		(next: SheetFollowState) => {
			setStored((previous) => {
				const current = previous[storageKey];
				if (
					current &&
					current.cursor === next.cursor &&
					current.partial.length === next.partial.length &&
					current.partial.every((midi, index) => midi === next.partial[index])
				) {
					return previous;
				}
				return {
					...previous,
					[storageKey]: { cursor: next.cursor, partial: next.partial },
				};
			});
		},
		[storageKey, setStored],
	);

	const press = useCallback(
		(midi: number) => {
			const outcome = followPress(stateRef.current, midi, steps);
			stateRef.current = outcome.state;
			setState(outcome.state);
			persist(outcome.state);
			onVerdict(midi, outcome.verdict === "wrong");
		},
		[steps, persist, onVerdict],
	);

	useEffect(() => {
		if (!follow) return;
		return subscribe(press);
	}, [follow, subscribe, press]);

	const reset = useCallback(() => {
		const fresh = initialSheetFollow();
		stateRef.current = fresh;
		setState(fresh);
		persist(fresh);
	}, [persist]);

	const startAt = useCallback(
		(index: number) => {
			const next: SheetFollowState = {
				cursor: index,
				partial: [],
				wrong: null,
			};
			stateRef.current = next;
			setState(next);
			persist(next);
		},
		[persist],
	);

	return { follow, setFollow, state, reset, startAt, press };
};
