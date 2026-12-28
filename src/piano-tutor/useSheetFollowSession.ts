import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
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
	BEST_FOLLOW_KEY,
	BEST_FOLLOW_OPTIONS,
	type BestFollowScores,
	bestFollowScore,
	clearBestFollowScore,
	type FollowLoopScore,
	followAccuracy,
	followPrompt,
	recordBestFollowScore,
	remainingMidis,
	type SheetFollowScope,
	type SheetFollowState,
	type SheetFollowVerdict,
	updateLoopScore,
} from "./sheet-follow";
import { useSheetFollow } from "./useSheetFollow";

const NO_MIDIS: readonly number[] = [];
const EMPTY_BEST_SCORES: BestFollowScores = {};
const AUTO_LOOP_DELAY_MS = 1400;

let cachedLoopProgress: LoopProgress | null = null;

type LoopProgress = {
	readonly key: string;
	readonly count: number;
	readonly last: number | null;
	readonly best: number | null;
	readonly newBest: boolean;
};

type LoopBestUpdate = {
	readonly scores: BestFollowScores;
	readonly best: number;
	readonly newBest: boolean;
};

const loopProgressFor = (key: string): LoopProgress => ({
	key,
	count: 0,
	last: null,
	best: null,
	newBest: false,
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

const historicalBestFor = (
	bestScores: BestFollowScores,
	scope: SheetFollowScope,
	pieceId: string,
	rangeKey: string,
	hand: HandMode,
): number | null =>
	scope === "section"
		? bestFollowScore(bestScores, pieceId, rangeKey, hand)
		: null;

const scoreLoop = (
	bestScores: BestFollowScores,
	scope: SheetFollowScope,
	pieceId: string,
	rangeKey: string,
	hand: HandMode,
	stepsCompleted: number,
	wrongPresses: number,
): LoopBestUpdate => {
	const score = followAccuracy(stepsCompleted, wrongPresses);
	if (scope !== "section") {
		return { scores: bestScores, best: score, newBest: false };
	}
	const recorded = recordBestFollowScore(
		bestScores,
		pieceId,
		rangeKey,
		hand,
		score,
	);
	return {
		scores: recorded.scores,
		best: Math.max(
			bestFollowScore(bestScores, pieceId, rangeKey, hand) ?? 0,
			recorded.best,
		),
		newBest: recorded.improved,
	};
};

const nextLoopProgress = (
	previous: LoopProgress,
	loopContext: string,
	stepsCompleted: number,
	wrongPresses: number,
	bestUpdate: LoopBestUpdate,
): LoopProgress => {
	const base =
		previous.key === loopContext ? previous : loopProgressFor(loopContext);
	const session = updateLoopScore(
		loopScoreOf(base),
		stepsCompleted,
		wrongPresses,
	);
	return {
		...base,
		last: session.last,
		best: Math.max(session.best, bestUpdate.best),
		newBest: bestUpdate.newBest,
	};
};

const restartedLoopProgress = (
	previous: LoopProgress,
	loopContext: string,
): LoopProgress => {
	const base =
		previous.key === loopContext ? previous : loopProgressFor(loopContext);
	return { ...base, count: base.count + 1, newBest: false };
};

const doneIndicesFor = (
	follow: boolean,
	fullIndex: readonly number[],
	cursor: number,
): ReadonlySet<number> | undefined =>
	follow ? new Set(fullIndex.slice(0, cursor)) : undefined;

const remainingFor = (
	follow: boolean,
	state: SheetFollowState,
	steps: readonly PracticeStep[],
): readonly number[] => (follow ? remainingMidis(state, steps) : NO_MIDIS);

const promptFor = (
	loopPending: boolean,
	loopNumber: number,
	follow: boolean,
	state: SheetFollowState,
	steps: readonly PracticeStep[],
	hand: HandMode,
	scope: SheetFollowScope,
): string | undefined => {
	if (loopPending) return autoLoopNotice(loopNumber);
	return follow ? followPrompt(state, steps, hand, scope) : undefined;
};

const loopLabelFor = (
	autoLoopActive: boolean,
	loopNumber: number,
	score: FollowLoopScore | null,
	historicalBest: number | null,
	newBest: boolean,
): string | null =>
	autoLoopActive
		? autoLoopLabel(loopNumber, score, historicalBest, newBest)
		: null;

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
	const [bestScores, setBestScores] = usePersistentState<BestFollowScores>(
		BEST_FOLLOW_KEY,
		EMPTY_BEST_SCORES,
		BEST_FOLLOW_OPTIONS,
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
	const [loopState, setLoopState] = useState<LoopProgress>(() => {
		const cached = cachedLoopProgress;
		if (cached && cached.key === loopContext) return cached;
		cachedLoopProgress = null;
		return loopProgressFor(loopContext);
	});
	const currentLoop =
		loopState.key === loopContext ? loopState : loopProgressFor(loopContext);
	if (loopState.key !== loopContext) {
		cachedLoopProgress = null;
		setLoopState(currentLoop);
	}
	useLayoutEffect(() => {
		if (loopState.key === loopContext) cachedLoopProgress = loopState;
	}, [loopContext, loopState]);
	useEffect(() => {
		statsRef.current = { wrong: 0, start: 0 };
	}, [loopContext]);
	const recordLoopScore = useCallback(
		(stepsCompleted: number, wrongPresses: number) => {
			const update = scoreLoop(
				bestScores,
				scope,
				piece.id,
				range.key,
				hand,
				stepsCompleted,
				wrongPresses,
			);
			if (update.newBest) setBestScores(update.scores);
			setLoopState((previous) =>
				nextLoopProgress(
					previous,
					loopContext,
					stepsCompleted,
					wrongPresses,
					update,
				),
			);
		},
		[bestScores, hand, loopContext, piece.id, range.key, scope, setBestScores],
	);
	const clearSectionBest = useCallback(() => {
		setBestScores((previous) =>
			clearBestFollowScore(previous, piece.id, range.key, hand),
		);
		setLoopState(loopProgressFor(loopContext));
	}, [hand, loopContext, piece.id, range.key, setBestScores]);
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
		() => doneIndicesFor(follow, fullIndex, state.cursor),
		[follow, fullIndex, state.cursor],
	);
	const done = steps.length > 0 && state.cursor >= steps.length;
	const autoLoopActive = autoLoopOn && scope === "section";
	const loopPending = follow && autoLoopActive && done;
	const loopNumber = currentLoop.count + 1;
	const historicalBest = historicalBestFor(
		bestScores,
		scope,
		piece.id,
		range.key,
		hand,
	);
	const loopLabel = loopLabelFor(
		autoLoopActive,
		loopNumber,
		loopScoreOf(currentLoop),
		historicalBest,
		currentLoop.newBest,
	);
	const prompt = promptFor(
		loopPending,
		loopNumber,
		follow,
		state,
		steps,
		hand,
		scope,
	);
	const remaining = useMemo(
		() => remainingFor(follow, state, steps),
		[follow, state, steps],
	);
	useEffect(() => {
		if (!loopPending) return;
		const timer = window.setTimeout(() => {
			setLoopState((previous) => restartedLoopProgress(previous, loopContext));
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
		loopNewBest: autoLoopActive && currentLoop.newBest,
		bestScores,
		sectionBest: historicalBest,
		clearSectionBest,
	};
};
