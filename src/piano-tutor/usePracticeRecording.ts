import { useCallback } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { playChime } from "./audio";
import type { PracticeResult } from "./practice-engine";
import { appendRun, EMPTY_LOG, type PracticeLog } from "./practice-log";
import { type ProgressMap, recordPractice } from "./progress";
import {
	clearTrickyFor,
	EMPTY_TRICKY,
	recordTricky,
	resolveTricky,
	type TrickyCounts,
	type TrickyMap,
} from "./tricky";

type PracticeRecording = {
	readonly progress: ProgressMap;
	readonly log: PracticeLog;
	readonly trickyFor: (pieceId: string) => TrickyCounts;
	readonly recordFinish: (
		pieceId: string,
		rangeKey: string,
		result: PracticeResult,
	) => void;
	readonly clearTricky: (pieceId: string) => void;
};

export const usePracticeRecording = (
	sliceMidis: readonly number[],
): PracticeRecording => {
	const [progress, setProgress] = usePersistentState<ProgressMap>(
		"piano-tutor:progress",
		{},
	);
	const [log, setLog] = usePersistentState<PracticeLog>(
		"piano-tutor:log",
		EMPTY_LOG,
	);
	const [tricky, setTricky] = usePersistentState<TrickyMap>(
		"piano-tutor:tricky",
		{},
	);

	const recordFinish = useCallback(
		(pieceId: string, rangeKey: string, result: PracticeResult) => {
			if (result.runKind !== "practice") return;
			setProgress((previous) =>
				recordPractice(previous, pieceId, rangeKey, result),
			);
			setLog((previous) =>
				appendRun(previous, {
					at: Date.now(),
					pieceId,
					rangeKey,
					accuracy: result.accuracy,
				}),
			);
			setTricky((previous) =>
				recordTricky(
					resolveTricky(previous, pieceId, sliceMidis, result.tricky),
					pieceId,
					result.tricky,
				),
			);
			if (result.accuracy >= 80) playChime();
		},
		[setProgress, setLog, setTricky, sliceMidis],
	);

	const clearTricky = useCallback(
		(pieceId: string) => {
			setTricky((previous) => clearTrickyFor(previous, pieceId));
		},
		[setTricky],
	);

	const trickyFor = useCallback(
		(pieceId: string) => tricky[pieceId] ?? EMPTY_TRICKY,
		[tricky],
	);

	return { progress, log, trickyFor, recordFinish, clearTricky };
};
