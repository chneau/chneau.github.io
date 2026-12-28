import { useCallback, useEffect, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { useNoteInput } from "./note-input";
import type { HandMode, Piece, PracticeStep } from "./pieces";
import {
	followPress,
	initialSheetFollow,
	type SheetFollowState,
	type SheetFollowVerdict,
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

const parseStoredFollow = (value: unknown): StoredFollow | null => {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const entry = value as Record<string, unknown>;
	if (
		typeof entry.cursor !== "number" ||
		!Number.isFinite(entry.cursor) ||
		entry.cursor < 0 ||
		!Array.isArray(entry.partial)
	) {
		return null;
	}
	const partial = entry.partial.filter(
		(midi): midi is number => typeof midi === "number" && Number.isFinite(midi),
	);
	return { cursor: Math.floor(entry.cursor), partial };
};

const parseStoredFollowMap = (raw: string): StoredFollowMap => {
	try {
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		const result: Record<string, StoredFollow> = {};
		for (const [key, entry] of Object.entries(value)) {
			const parsed = parseStoredFollow(entry);
			if (parsed) result[key] = parsed;
		}
		return result;
	} catch {
		return {};
	}
};

const parseLegacyFollow = (raw: string): LegacyFollowProgress => {
	const fallback: LegacyFollowProgress = {
		pieceId: "",
		cursor: 0,
		partial: [],
	};
	try {
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== "object" || Array.isArray(value)) {
			return fallback;
		}
		const legacy = value as Record<string, unknown>;
		if (typeof legacy.pieceId !== "string") return fallback;
		const parsed = parseStoredFollow(legacy);
		return parsed ? { pieceId: legacy.pieceId, ...parsed } : fallback;
	} catch {
		return fallback;
	}
};

const FOLLOW_MAP_OPTIONS = { deserialize: parseStoredFollowMap };
const LEGACY_FOLLOW_OPTIONS = { deserialize: parseLegacyFollow };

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
	onVerdict: (
		midi: number,
		wrong: boolean,
		verdict: SheetFollowVerdict,
	) => void,
	hand: HandMode = "both",
	scopeKey?: string,
): SheetFollowController => {
	const baseKey = hand === "both" ? piece.id : `${piece.id}:${hand}`;
	const storageKey = scopeKey ? `${baseKey}:${scopeKey}` : baseKey;
	const { subscribe } = useNoteInput();
	const [follow, setFollow] = usePersistentState<boolean>(
		"piano-tutor:sheet-follow",
		false,
	);
	const [stored, setStored] = usePersistentState<StoredFollowMap>(
		"piano-tutor:sheet-follow-per-piece",
		{},
		FOLLOW_MAP_OPTIONS,
	);
	const [legacy] = usePersistentState<LegacyFollowProgress>(
		"piano-tutor:sheet-follow-progress",
		{ pieceId: "", cursor: 0, partial: [] },
		LEGACY_FOLLOW_OPTIONS,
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
				stored[key] ??
				(scopeKey === undefined && currentHand === "both"
					? legacyFor()
					: undefined);
			if (!saved) return initialSheetFollow();
			return {
				cursor: Math.min(saved.cursor, steps.length),
				partial: saved.partial,
				wrong: null,
			};
		},
		[stored, legacyFor, steps.length, scopeKey],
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
			onVerdict(midi, outcome.verdict === "wrong", outcome.verdict);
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
