import {
	readPersisted,
	removePersisted,
	writePersisted,
} from "../shared/hooks/usePersistentState";
import {
	type HandMode,
	noteInHand,
	noteName,
	type PieceNote,
	type PracticeStep,
} from "./pieces";

export type SheetFollowScope = "whole" | "section";

export type SheetFollowState = {
	readonly cursor: number;
	readonly partial: readonly number[];
	readonly wrong: number | null;
};

export type SheetFollowVerdict = "hit" | "wrong" | "done";

export type SheetFollowOutcome = {
	readonly state: SheetFollowState;
	readonly verdict: SheetFollowVerdict;
};

const INITIAL_SHEET_FOLLOW: SheetFollowState = {
	cursor: 0,
	partial: [],
	wrong: null,
};

export const initialSheetFollow = (): SheetFollowState => ({
	...INITIAL_SHEET_FOLLOW,
	partial: [],
});

const FOLLOW_MAP_KEY = "piano-tutor:sheet-follow-per-piece";
const LEGACY_FOLLOW_KEY = "piano-tutor:sheet-follow-progress";

export const clearSheetFollowForPiece = (pieceId: string): void => {
	const stored = readPersisted<Record<string, unknown>>(FOLLOW_MAP_KEY, {});
	if (pieceId in stored) {
		writePersisted(
			FOLLOW_MAP_KEY,
			Object.fromEntries(
				Object.entries(stored).filter(
					([key]) => key !== pieceId && !key.startsWith(`${pieceId}:`),
				),
			),
		);
	}
	const legacy = readPersisted<{ readonly pieceId?: string }>(
		LEGACY_FOLLOW_KEY,
		{},
	);
	if (legacy.pieceId === pieceId) removePersisted(LEGACY_FOLLOW_KEY);
};

export const remainingMidis = (
	state: SheetFollowState,
	steps: readonly PracticeStep[],
): readonly number[] => {
	const step = steps[state.cursor];
	if (!step) return [];
	const partial = new Set(state.partial);
	return step.midis.filter((midi) => !partial.has(midi));
};

export const followPress = (
	state: SheetFollowState,
	midi: number,
	steps: readonly PracticeStep[],
): SheetFollowOutcome => {
	const step = steps[state.cursor];
	if (!step) {
		return { state, verdict: "done" };
	}
	if (!step.midis.includes(midi)) {
		return { state: { ...state, wrong: midi }, verdict: "wrong" };
	}
	const partial = state.partial.includes(midi)
		? state.partial
		: [...state.partial, midi];
	const played = new Set(partial);
	const remaining = step.midis.filter((expected) => !played.has(expected));
	if (remaining.length > 0) {
		return { state: { ...state, partial, wrong: null }, verdict: "hit" };
	}
	const nextCursor = state.cursor + 1;
	return {
		state: { cursor: nextCursor, partial: [], wrong: null },
		verdict: nextCursor >= steps.length ? "done" : "hit",
	};
};

export const stepIndexForBar = (
	steps: readonly PracticeStep[],
	bar: number,
	beatsPerBar: number,
	stepBeat = -1,
): number => {
	const barStart = (bar - 1) * beatsPerBar;
	const barEnd = barStart + beatsPerBar;
	const inBar = (step: PracticeStep): boolean =>
		step.beat >= barStart - 0.01 && step.beat < barEnd - 0.01;
	const exact = steps.findIndex(
		(step) => Math.abs(step.beat - stepBeat) < 0.01 && inBar(step),
	);
	return exact >= 0 ? exact : steps.findIndex(inBar);
};

export const noteFollowFlags = (
	note: Pick<PieceNote, "midi" | "start" | "hand">,
	state: SheetFollowState,
	steps: readonly PracticeStep[],
	hand: HandMode = "both",
): { readonly current: boolean; readonly done: boolean } => {
	if (!noteInHand(note, hand)) {
		return { current: false, done: false };
	}
	const step = steps[state.cursor];
	if (!step) return { current: false, done: steps.length > 0 };
	if (note.start < step.beat - 1e-3) return { current: false, done: true };
	if (
		Math.abs(note.start - step.beat) < 1e-3 &&
		step.midis.includes(note.midi)
	) {
		const played = state.partial.includes(note.midi);
		return { current: !played, done: played };
	}
	return { current: false, done: false };
};

export type FollowLoopScore = {
	readonly last: number;
	readonly best: number;
};

export const followAccuracy = (
	stepsCompleted: number,
	wrongPresses: number,
): number => {
	const hits = Math.max(0, stepsCompleted);
	const wrong = Math.max(0, wrongPresses);
	const attempts = hits + wrong;
	if (attempts === 0) return 100;
	return Math.max(0, Math.min(100, Math.round((100 * hits) / attempts)));
};

export const updateLoopScore = (
	previous: FollowLoopScore | null,
	stepsCompleted: number,
	wrongPresses: number,
): FollowLoopScore => {
	const last = followAccuracy(stepsCompleted, wrongPresses);
	return {
		last,
		best: Math.max(previous?.best ?? 0, last),
	};
};

export const autoLoopNotice = (loop: number): string =>
	`Loop ${loop} done — starting loop ${loop + 1}…`;

export const autoLoopLabel = (
	loop: number,
	score: FollowLoopScore | null,
): string => {
	if (!score) return `Loop ${loop}`;
	if (score.last === score.best) {
		return `Loop ${loop} · Best ${score.best}%`;
	}
	return `Loop ${loop} · Last ${score.last}% · Best ${score.best}%`;
};

export const followPrompt = (
	state: SheetFollowState,
	steps: readonly PracticeStep[],
	hand: HandMode = "both",
	scope: SheetFollowScope = "whole",
): string => {
	const step = steps[state.cursor];
	if (!step) {
		if (scope === "section") {
			if (hand === "right")
				return "Right hand section done — you played every note in it!";
			if (hand === "left")
				return "Left hand section done — you played every note in it!";
			return "Section done — you played every note in it!";
		}
		if (hand === "right")
			return "Right hand done — you played every note in it!";
		if (hand === "left") return "Left hand done — you played every note in it!";
		return "Whole sheet done — you played every note!";
	}
	const remaining = remainingMidis(state, steps);
	const names = remaining.map(noteName).join(" + ");
	if (state.wrong !== null) {
		return `You played ${noteName(state.wrong)} — the sheet is waiting for ${names}.`;
	}
	return `Play ${names} — note ${state.cursor + 1} of ${steps.length}.`;
};
