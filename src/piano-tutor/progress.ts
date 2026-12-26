import type { PracticeResult } from "./practice-engine";

export type PieceProgress = {
	readonly bestAccuracy: number;
	readonly plays: number;
	readonly bestStreak: number;
	readonly sections: Readonly<Record<string, number>>;
};

export type ProgressMap = Readonly<Record<string, PieceProgress>>;

export const EMPTY_PROGRESS: PieceProgress = {
	bestAccuracy: 0,
	plays: 0,
	bestStreak: 0,
	sections: {},
};

export const LEARNED_THRESHOLD = 70;

export const recordPractice = (
	map: ProgressMap,
	pieceId: string,
	rangeKey: string,
	result: PracticeResult,
): ProgressMap => {
	if (result.runKind !== "practice") return map;
	const current = map[pieceId] ?? EMPTY_PROGRESS;
	const sectionBest = Math.max(
		current.sections[rangeKey] ?? 0,
		result.accuracy,
	);
	return {
		...map,
		[pieceId]: {
			bestAccuracy: Math.max(current.bestAccuracy, result.accuracy),
			plays: current.plays + 1,
			bestStreak: Math.max(current.bestStreak, result.bestStreak),
			sections: { ...current.sections, [rangeKey]: sectionBest },
		},
	};
};
