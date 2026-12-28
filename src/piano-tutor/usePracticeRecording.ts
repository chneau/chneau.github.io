import { notifications } from "@mantine/notifications";
import { useCallback, useEffect, useRef } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { playChime } from "./audio";
import type { HandMode } from "./pieces";
import type { PracticeResult } from "./practice-engine";
import {
	appendRun,
	EMPTY_LOG,
	type PracticeLog,
	parsePracticeLog,
} from "./practice-log";
import { type ProgressMap, parseProgressMap, recordPractice } from "./progress";
import {
	clearTrickyFor,
	EMPTY_TRICKY,
	parseTrickyMap,
	recordTricky,
	resolveTricky,
	type TrickyCounts,
	type TrickyMap,
} from "./tricky";

const PROGRESS_OPTIONS = { deserialize: parseProgressMap };
const LOG_OPTIONS = { deserialize: parsePracticeLog };
const TRICKY_OPTIONS = { deserialize: parseTrickyMap };

type PracticeRecording = {
	readonly progress: ProgressMap;
	readonly log: PracticeLog;
	readonly trickyFor: (pieceId: string) => TrickyCounts;
	readonly recordFinish: (
		pieceId: string,
		rangeKey: string,
		result: PracticeResult,
		hand: HandMode,
	) => void;
	readonly clearTricky: (pieceId: string) => void;
	readonly clearLog: () => void;
	readonly resetPiece: (pieceId: string) => void;
};

export const usePracticeRecording = (
	sliceMidis: readonly number[],
): PracticeRecording => {
	const [progress, setProgress] = usePersistentState<ProgressMap>(
		"piano-tutor:progress",
		{},
		PROGRESS_OPTIONS,
	);
	const [log, setLog] = usePersistentState<PracticeLog>(
		"piano-tutor:log",
		EMPTY_LOG,
		LOG_OPTIONS,
	);
	const [tricky, setTricky] = usePersistentState<TrickyMap>(
		"piano-tutor:tricky",
		{},
		TRICKY_OPTIONS,
	);
	const trickyRef = useRef<TrickyMap>({});

	useEffect(() => {
		trickyRef.current = tricky;
	}, [tricky]);

	const applyTricky = useCallback(
		(updated: TrickyMap) => {
			trickyRef.current = updated;
			setTricky(updated);
		},
		[setTricky],
	);

	const recordFinish = useCallback(
		(
			pieceId: string,
			rangeKey: string,
			result: PracticeResult,
			hand: HandMode,
		) => {
			if (result.runKind !== "practice") return;
			setProgress((previous) =>
				recordPractice(previous, pieceId, rangeKey, result, hand),
			);
			setLog((previous) =>
				appendRun(previous, {
					at: Date.now(),
					pieceId,
					rangeKey,
					accuracy: result.accuracy,
					hand,
				}),
			);
			const before = trickyRef.current;
			const updated = recordTricky(
				resolveTricky(before, pieceId, sliceMidis, result.tricky),
				pieceId,
				result.tricky,
			);
			if (updated !== before) applyTricky(updated);
			const hadTricky = Object.keys(before[pieceId] ?? {}).length > 0;
			const hasTricky = Object.keys(updated[pieceId] ?? {}).length > 0;
			if (hadTricky && !hasTricky) {
				notifications.show({
					color: "green",
					title: "All tricky notes cleared!",
					message: "You played them cleanly — nice work.",
				});
			}
			if (result.accuracy >= 80) playChime();
		},
		[setProgress, setLog, applyTricky, sliceMidis],
	);

	const clearTricky = useCallback(
		(pieceId: string) => {
			const before = trickyRef.current;
			const updated = clearTrickyFor(before, pieceId);
			if (updated === before) return;
			applyTricky(updated);
			notifications.show({
				color: "gray",
				title: "Tricky notes cleared",
				message: "They will only come back if you miss them again.",
			});
		},
		[applyTricky],
	);

	const resetPiece = useCallback(
		(pieceId: string) => {
			setProgress((previous) => {
				if (!(pieceId in previous)) return previous;
				const next = { ...previous };
				delete next[pieceId];
				return next;
			});
			setLog((previous) => {
				const next = previous.filter((run) => run.pieceId !== pieceId);
				return next.length === previous.length ? previous : next;
			});
			const before = trickyRef.current;
			const updated = clearTrickyFor(before, pieceId);
			if (updated !== before) applyTricky(updated);
		},
		[setProgress, setLog, applyTricky],
	);

	const clearLog = useCallback(() => {
		setLog(EMPTY_LOG);
		notifications.show({
			color: "gray",
			title: "Practice log cleared",
			message: "Progress, tricky notes and ear stats were kept.",
		});
	}, [setLog]);

	const trickyFor = useCallback(
		(pieceId: string) => tricky[pieceId] ?? EMPTY_TRICKY,
		[tricky],
	);

	return {
		progress,
		log,
		trickyFor,
		recordFinish,
		clearTricky,
		clearLog,
		resetPiece,
	};
};
