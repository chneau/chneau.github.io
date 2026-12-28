import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import {
	groupSteps,
	type HandMode,
	noteInHand,
	type PhraseRange,
	type Piece,
	type PracticeStep,
} from "./pieces";
import {
	autoLoopLabel,
	autoLoopNotice,
	type FollowLoopScore,
	followPrompt,
	remainingMidis,
	type SheetFollowScope,
	type SheetFollowVerdict,
	updateLoopScore,
} from "./sheet-follow";
import { useSheetFollow } from "./useSheetFollow";

const NO_MIDIS: readonly number[] = [];
const AUTO_LOOP_DELAY_MS = 1400;

type LoopProgress = {
	readonly key: string;
	readonly count: number;
	readonly last: number | null;
	readonly best: number | null;
};

const loopProgressFor = (key: string): LoopProgress => ({
	key,
	count: 0,
	last: null,
	best: null,
});

const loopScoreOf = (progress: LoopProgress): FollowLoopScore | null =>
	progress.last !== null && progress.best !== null
		? { last: progress.last, best: progress.best }
		: null;

const scopeFor = (
	stored: SheetFollowScope,
	rangeKey: string,
): SheetFollowScope =>
	rangeKey !== "all" && stored === "section" ? "section" : "whole";

const followStepsFor = (
	piece: Piece,
	allSteps: readonly PracticeStep[],
	hand: HandMode,
	scope: SheetFollowScope,
	range: PhraseRange,
): readonly PracticeStep[] => {
	if (hand === "both" && scope === "whole") return allSteps;
	return groupSteps(
		piece.notes.filter((note) => {
			if (hand !== "both" && !noteInHand(note, hand)) return false;
			return (
				scope === "whole" ||
				(note.start >= range.startBeat - 1e-6 &&
					note.start < range.endBeat - 1e-6)
			);
		}),
	);
};

const fullIndexFor = (
	followSteps: readonly PracticeStep[],
	allSteps: readonly PracticeStep[],
): readonly number[] => {
	const byBeat = new Map(
		allSteps.map((step, index) => [step.beat.toFixed(3), index]),
	);
	return followSteps.map((step) => byBeat.get(step.beat.toFixed(3)) ?? 0);
};

const sessionKeyFor = (
	scope: SheetFollowScope,
	rangeKey: string,
): string | undefined =>
	scope === "section" ? `section:${rangeKey}` : undefined;

type SheetFollowSessionArgs = {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly hand: HandMode;
	readonly onVerdict: (midi: number, wrong: boolean) => void;
};

export const useSheetFollowSession = ({
	piece,
	range,
	hand,
	onVerdict,
}: SheetFollowSessionArgs) => {
	const allSteps = useMemo(() => groupSteps(piece.notes), [piece.notes]);
	const [storedScope, setScope] = usePersistentState<SheetFollowScope>(
		"piano-tutor:sheet-follow-scope",
		"whole",
	);
	const [autoLoop, setAutoLoop] = usePersistentState<boolean>(
		"piano-tutor:sheet-follow-auto-loop",
		false,
	);
	const autoLoopOn = autoLoop === true;
	const scope = scopeFor(storedScope, range.key);
	const steps = useMemo(
		() => followStepsFor(piece, allSteps, hand, scope, range),
		[allSteps, hand, piece, range, scope],
	);
	const fullIndex = useMemo(
		() => fullIndexFor(steps, allSteps),
		[allSteps, steps],
	);
	const loopContext = `${piece.id}:${range.key}:${hand}:${scope}`;
	const statsRef = useRef({ wrong: 0, start: 0 });
	const [loopState, setLoopState] = useState<LoopProgress>(() =>
		loopProgressFor(loopContext),
	);
	const currentLoop =
		loopState.key === loopContext ? loopState : loopProgressFor(loopContext);
	if (loopState.key !== loopContext) {
		setLoopState(currentLoop);
	}
	useEffect(() => {
		statsRef.current = { wrong: 0, start: 0 };
	}, [loopContext]);
	const recordLoopScore = useCallback(
		(stepsCompleted: number, wrongPresses: number) => {
			setLoopState((previous) => {
				const base =
					previous.key === loopContext
						? previous
						: loopProgressFor(loopContext);
				const score = updateLoopScore(
					loopScoreOf(base),
					stepsCompleted,
					wrongPresses,
				);
				return { ...base, last: score.last, best: score.best };
			});
		},
		[loopContext],
	);
	const handleFollowVerdict = useCallback(
		(midi: number, wrong: boolean, verdict: SheetFollowVerdict) => {
			if (wrong) {
				statsRef.current = {
					...statsRef.current,
					wrong: statsRef.current.wrong + 1,
				};
			}
			onVerdict(midi, wrong);
			if (verdict === "done") {
				recordLoopScore(
					steps.length - statsRef.current.start,
					statsRef.current.wrong,
				);
			}
		},
		[onVerdict, recordLoopScore, steps.length],
	);
	const { follow, setFollow, state, reset, startAt, press } = useSheetFollow(
		piece,
		steps,
		handleFollowVerdict,
		hand,
		sessionKeyFor(scope, range.key),
	);
	const resetFollow = useCallback(() => {
		statsRef.current = { wrong: 0, start: 0 };
		reset();
	}, [reset]);
	const startFollowAt = useCallback(
		(index: number) => {
			statsRef.current = { wrong: 0, start: index };
			startAt(index);
		},
		[startAt],
	);
	const activeStep = follow ? steps[state.cursor] : undefined;
	const activeBarIndex = activeStep
		? Math.floor(activeStep.beat / piece.beatsPerBar) + 1
		: null;
	const highlightIndex =
		follow && state.cursor < steps.length
			? (fullIndex[state.cursor] ?? null)
			: null;
	const doneIndices = useMemo(
		() => (follow ? new Set(fullIndex.slice(0, state.cursor)) : undefined),
		[follow, fullIndex, state.cursor],
	);
	const done = steps.length > 0 && state.cursor >= steps.length;
	const autoLoopActive = autoLoopOn && scope === "section";
	const loopPending = follow && autoLoopActive && done;
	const loopNumber = currentLoop.count + 1;
	const loopLabel = autoLoopActive
		? autoLoopLabel(loopNumber, loopScoreOf(currentLoop))
		: null;
	const prompt = loopPending
		? autoLoopNotice(loopNumber)
		: follow
			? followPrompt(state, steps, hand, scope)
			: undefined;
	const remaining = useMemo(
		() => (follow ? remainingMidis(state, steps) : NO_MIDIS),
		[follow, state, steps],
	);
	useEffect(() => {
		if (!loopPending) return;
		const timer = window.setTimeout(() => {
			setLoopState((previous) => {
				const base =
					previous.key === loopContext
						? previous
						: loopProgressFor(loopContext);
				return { ...base, count: base.count + 1 };
			});
			resetFollow();
		}, AUTO_LOOP_DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [loopContext, loopPending, resetFollow]);
	return {
		follow,
		setFollow,
		state,
		scope,
		setScope,
		steps,
		remaining,
		done,
		prompt,
		activeBarIndex,
		highlightIndex,
		doneIndices,
		reset: resetFollow,
		startAt: startFollowAt,
		press,
		autoLoop: autoLoopOn,
		setAutoLoop,
		autoLoopActive,
		loopLabel,
	};
};
