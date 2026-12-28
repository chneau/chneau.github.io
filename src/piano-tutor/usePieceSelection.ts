import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import {
	buildCustomPiece,
	CUSTOM_PIECE_ID,
	type CustomSong,
	clearCustomSong,
	loadCustomSong,
	saveCustomSong,
} from "./custom-song";
import { clearEarStatsForPiece } from "./ear-coordination";
import {
	accompanimentStepsFor,
	barRangeForKey,
	type HandMode,
	hasBothHands,
	otherHandOf,
	type PhraseRange,
	PIECES,
	type Piece,
	type PracticeStep,
	phrasesOf,
	phraseWithHand,
	pieceForHand,
	rangeForKey,
	rangeHasHand,
	rangesOf,
	sliceOf,
	wholeRange,
} from "./pieces";
import { clearSheetFollowForPiece } from "./sheet-follow";
import { readSharedSelection, selectionHash } from "./url-state";

const fallbackPiece = PIECES[0] as Piece;

const parseRangeMap = (raw: string): Readonly<Record<string, string>> => {
	try {
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		const result: Record<string, string> = {};
		for (const [pieceId, rangeKey] of Object.entries(value)) {
			if (typeof rangeKey === "string") result[pieceId] = rangeKey;
		}
		return result;
	} catch {
		return {};
	}
};

const RANGE_MAP_OPTIONS = { deserialize: parseRangeMap };

const normalizeStoredSelection = (key: string, value: string): void => {
	try {
		const raw = window.localStorage.getItem(key);
		if (raw === null) return;
		let current: unknown;
		try {
			current = JSON.parse(raw);
		} catch {
			current = undefined;
		}
		if (current !== value) {
			window.localStorage.setItem(key, JSON.stringify(value));
		}
	} catch {}
};

const sameNotes = (
	left: CustomSong["notes"],
	right: CustomSong["notes"],
): boolean =>
	left.length === right.length &&
	left.every((note, index) => {
		const other = right[index];
		return (
			other !== undefined &&
			note.midi === other.midi &&
			note.start === other.start &&
			note.duration === other.duration &&
			note.hand === other.hand
		);
	});

const sameCustomContent = (left: CustomSong, right: CustomSong): boolean =>
	left.bpm === right.bpm &&
	left.beatsPerBar === right.beatsPerBar &&
	(left.meter ?? "") === (right.meter ?? "") &&
	sameNotes(left.notes, right.notes);

const skipInitialHashSync = (): boolean => {
	if (typeof window === "undefined") return true;
	return window.location.hash === "";
};

type PieceSelection = {
	readonly pieces: readonly Piece[];
	readonly piece: Piece;
	readonly customSong: CustomSong | null;
	readonly phrases: readonly PhraseRange[];
	readonly ranges: readonly PhraseRange[];
	readonly range: PhraseRange;
	readonly slice: ReturnType<typeof sliceOf>;
	readonly practicePiece: Piece;
	readonly twoHands: boolean;
	readonly hand: HandMode;
	readonly otherHand: "left" | "right" | null;
	readonly otherHandOn: boolean;
	readonly accompaniment: readonly PracticeStep[];
	readonly changeHand: (hand: HandMode) => void;
	readonly toggleOtherHand: () => void;
	readonly nextRangeKey: string | null;
	readonly selectPiece: (value: string | null) => void;
	readonly selectRange: (key: string) => void;
	readonly openRun: (pieceId: string, rangeKey: string, hand: HandMode) => void;
	readonly saveCustom: (song: CustomSong) => boolean;
	readonly removeCustom: () => void;
};

export const usePieceSelection = (): PieceSelection => {
	const [customSong, setCustomSong] = useState<CustomSong | null>(() =>
		loadCustomSong(),
	);
	const [skipInitialSync] = useState(skipInitialHashSync);
	const skipHashSyncRef = useRef(skipInitialSync);
	const [shared] = useState(() => {
		const parsed = readSharedSelection();
		if (!parsed) return null;
		if (parsed.pieceId === CUSTOM_PIECE_ID) return customSong ? parsed : null;
		return PIECES.some((entry) => entry.id === parsed.pieceId) ? parsed : null;
	});
	const [storedHand, setStoredHand] = usePersistentState<string>(
		"piano-tutor:hand",
		shared?.hand ?? "both",
	);
	const handMode: HandMode =
		storedHand === "left" || storedHand === "right" ? storedHand : "both";
	const [otherHandOn, setOtherHandOn] = usePersistentState<boolean>(
		"piano-tutor:other-hand",
		false,
	);
	const [pieceId, setPieceId] = usePersistentState<string>(
		"piano-tutor:piece",
		shared?.pieceId ?? fallbackPiece.id,
	);
	const [rangeKey, setRangeKey] = usePersistentState<string>(
		"piano-tutor:range",
		shared?.rangeKey ?? "phrase-0",
	);
	const [rangeByPiece, setRangeByPiece] = usePersistentState<
		Readonly<Record<string, string>>
	>("piano-tutor:range-by-piece", {}, RANGE_MAP_OPTIONS);

	const pieces = useMemo(
		() =>
			customSong ? [...PIECES, buildCustomPiece(customSong)] : [...PIECES],
		[customSong],
	);
	const piece = useMemo(
		() => pieces.find((entry) => entry.id === pieceId) ?? fallbackPiece,
		[pieces, pieceId],
	);
	const phrases = useMemo(() => phrasesOf(piece), [piece]);
	const ranges = useMemo(() => rangesOf(piece), [piece]);
	const customRange = useMemo(
		() => barRangeForKey(piece, rangeKey),
		[piece, rangeKey],
	);
	const range = useMemo<PhraseRange>(
		() =>
			ranges.find((entry) => entry.key === rangeKey) ??
			customRange ??
			ranges[0] ??
			wholeRange(piece),
		[ranges, rangeKey, customRange, piece],
	);
	const twoHands = useMemo(() => hasBothHands(piece), [piece]);
	const activeHand: HandMode = twoHands ? handMode : "both";
	const practicePiece = useMemo(
		() => (activeHand === "both" ? piece : pieceForHand(piece, activeHand)),
		[piece, activeHand],
	);
	const slice = useMemo(
		() => sliceOf(practicePiece, range),
		[practicePiece, range],
	);
	const otherHand = twoHands ? otherHandOf(activeHand) : null;
	const accompaniment = useMemo(
		() =>
			otherHand
				? accompanimentStepsFor(piece, range, otherHand, slice.originBeat)
				: [],
		[otherHand, piece, range, slice.originBeat],
	);
	const nextRangeKey = useMemo(() => {
		const index = phrases.findIndex((entry) => entry.key === range.key);
		if (index < 0) return null;
		const next = phrases
			.slice(index + 1)
			.find(
				(entry) =>
					activeHand === "both" || rangeHasHand(piece, entry, activeHand),
			);
		return next?.key ?? null;
	}, [phrases, range, activeHand, piece]);

	const rememberRange = useCallback(
		(nextPieceId: string, key: string) => {
			setRangeKey(key);
			setRangeByPiece((previous) =>
				previous[nextPieceId] === key
					? previous
					: { ...previous, [nextPieceId]: key },
			);
		},
		[setRangeKey, setRangeByPiece],
	);

	const selectPiece = useCallback(
		(value: string | null) => {
			if (!value) return;
			const nextPiece =
				pieces.find((entry) => entry.id === value) ?? fallbackPiece;
			const nextRanges = rangesOf(nextPiece);
			const wanted =
				rangeForKey(nextPiece, rangeByPiece[value] ?? "") ??
				nextRanges[0] ??
				wholeRange(nextPiece);
			const nextTwoHands = hasBothHands(nextPiece);
			const nextHand = nextTwoHands ? handMode : "both";
			const jump =
				nextHand !== "both" &&
				nextTwoHands &&
				!rangeHasHand(nextPiece, wanted, nextHand)
					? phraseWithHand(nextPiece, phrasesOf(nextPiece), nextHand)
					: undefined;
			setPieceId(value);
			rememberRange(value, jump ? jump.key : wanted.key);
		},
		[setPieceId, rememberRange, rangeByPiece, pieces, handMode],
	);

	const selectRange = useCallback(
		(key: string) => {
			rememberRange(piece.id, key);
		},
		[rememberRange, piece.id],
	);

	useEffect(() => {
		if (!twoHands || activeHand === "both") return;
		if (rangeHasHand(piece, range, activeHand)) return;
		const target = phraseWithHand(piece, phrases, activeHand);
		if (target) rememberRange(piece.id, target.key);
	}, [twoHands, activeHand, piece, range, phrases, rememberRange]);

	const openRun = useCallback(
		(targetPieceId: string, targetRangeKey: string, targetHand: HandMode) => {
			const nextPiece = pieces.find((entry) => entry.id === targetPieceId);
			if (!nextPiece) return;
			const nextTwoHands = hasBothHands(nextPiece);
			const nextHand = nextTwoHands ? targetHand : handMode;
			const nextRanges = rangesOf(nextPiece);
			const wanted =
				rangeForKey(nextPiece, targetRangeKey) ??
				nextRanges[0] ??
				wholeRange(nextPiece);
			const needsJump =
				nextTwoHands &&
				nextHand !== "both" &&
				!rangeHasHand(nextPiece, wanted, nextHand);
			const hit = needsJump
				? phraseWithHand(nextPiece, phrasesOf(nextPiece), nextHand)
				: undefined;
			if (nextTwoHands) setStoredHand(targetHand);
			setPieceId(targetPieceId);
			rememberRange(targetPieceId, hit ? hit.key : wanted.key);
		},
		[pieces, handMode, rememberRange, setStoredHand, setPieceId],
	);

	const normalizedRef = useRef(false);
	useEffect(() => {
		if (normalizedRef.current) return;
		normalizedRef.current = true;
		const nextHand: HandMode =
			storedHand === "left" || storedHand === "right" ? storedHand : "both";
		if (nextHand !== storedHand) setStoredHand(nextHand);
		normalizeStoredSelection("piano-tutor:hand", nextHand);
		const nextPieceId = pieces.some((entry) => entry.id === pieceId)
			? pieceId
			: piece.id;
		if (nextPieceId !== pieceId) setPieceId(nextPieceId);
		normalizeStoredSelection("piano-tutor:piece", nextPieceId);
		const nextRangeKey = range.key;
		if (nextRangeKey !== rangeKey) setRangeKey(nextRangeKey);
		normalizeStoredSelection("piano-tutor:range", nextRangeKey);
	}, [
		storedHand,
		setStoredHand,
		pieces,
		pieceId,
		piece.id,
		setPieceId,
		rangeKey,
		range.key,
		setRangeKey,
	]);

	const sharedAppliedRef = useRef(false);
	useEffect(() => {
		if (sharedAppliedRef.current || !shared) return;
		sharedAppliedRef.current = true;
		openRun(shared.pieceId, shared.rangeKey, shared.hand);
	}, [shared, openRun]);

	useEffect(() => {
		const onHashChange = () => {
			const parsed = readSharedSelection();
			if (parsed) openRun(parsed.pieceId, parsed.rangeKey, parsed.hand);
		};
		window.addEventListener("hashchange", onHashChange);
		return () => window.removeEventListener("hashchange", onHashChange);
	}, [openRun]);

	const changeHand = useCallback(
		(next: HandMode) => {
			setStoredHand(next);
			if (next !== "both" && twoHands && !rangeHasHand(piece, range, next)) {
				const target = phraseWithHand(piece, phrases, next);
				if (target) rememberRange(piece.id, target.key);
			}
		},
		[setStoredHand, twoHands, piece, range, phrases, rememberRange],
	);

	const toggleOtherHand = useCallback(() => {
		setOtherHandOn((previous) => !previous);
	}, [setOtherHandOn]);

	useEffect(() => {
		if (skipHashSyncRef.current) {
			skipHashSyncRef.current = false;
			return;
		}
		const nextHash = selectionHash(piece.id, range.key, activeHand);
		if (window.location.hash !== nextHash) {
			window.history.replaceState(null, "", nextHash);
		}
	}, [piece.id, range.key, activeHand]);

	const saveCustom = useCallback(
		(song: CustomSong) => {
			if (customSong !== null && sameCustomContent(customSong, song)) {
				const saved: CustomSong = { ...song, revision: customSong.revision };
				saveCustomSong(saved);
				setCustomSong(saved);
				setPieceId(CUSTOM_PIECE_ID);
				return false;
			}
			const saved: CustomSong = { ...song, revision: Date.now() };
			clearSheetFollowForPiece(CUSTOM_PIECE_ID);
			clearEarStatsForPiece(CUSTOM_PIECE_ID, customSong?.revision ?? 0);
			saveCustomSong(saved);
			setCustomSong(saved);
			setPieceId(CUSTOM_PIECE_ID);
			rememberRange(CUSTOM_PIECE_ID, "phrase-0");
			return true;
		},
		[setPieceId, rememberRange, customSong],
	);

	const removeCustom = useCallback(() => {
		clearSheetFollowForPiece(CUSTOM_PIECE_ID);
		clearEarStatsForPiece(CUSTOM_PIECE_ID, customSong?.revision ?? 0);
		clearCustomSong();
		setCustomSong(null);
		if (pieceId === CUSTOM_PIECE_ID) {
			setPieceId(fallbackPiece.id);
			rememberRange(
				fallbackPiece.id,
				rangeByPiece[fallbackPiece.id] ?? "phrase-0",
			);
		}
	}, [pieceId, setPieceId, rememberRange, rangeByPiece, customSong]);

	return {
		pieces,
		piece,
		customSong,
		phrases,
		ranges,
		range,
		slice,
		practicePiece,
		twoHands,
		hand: activeHand,
		otherHand,
		otherHandOn,
		accompaniment,
		changeHand,
		toggleOtherHand,
		nextRangeKey,
		selectPiece,
		selectRange,
		openRun,
		saveCustom,
		removeCustom,
	};
};
