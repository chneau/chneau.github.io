import {
	type HandMode,
	type PhraseRange,
	type Piece,
	rangesOf,
	singleHandInRange,
} from "./pieces";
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

const isFiniteNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

export const parseProgressMap = (raw: string): ProgressMap => {
	try {
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		const result: Record<string, PieceProgress> = {};
		for (const [pieceId, rawPiece] of Object.entries(value)) {
			if (
				!rawPiece ||
				typeof rawPiece !== "object" ||
				Array.isArray(rawPiece)
			) {
				continue;
			}
			const piece = rawPiece as Record<string, unknown>;
			if (
				!isFiniteNumber(piece.bestAccuracy) ||
				!isFiniteNumber(piece.plays) ||
				!isFiniteNumber(piece.bestStreak)
			) {
				continue;
			}
			const sections: Record<string, number> = {};
			if (
				piece.sections &&
				typeof piece.sections === "object" &&
				!Array.isArray(piece.sections)
			) {
				for (const [key, best] of Object.entries(piece.sections)) {
					if (isFiniteNumber(best)) sections[key] = best;
				}
			}
			result[pieceId] = {
				bestAccuracy: piece.bestAccuracy,
				plays: piece.plays,
				bestStreak: piece.bestStreak,
				sections,
			};
		}
		return result;
	} catch {
		return {};
	}
};

export const LEARNED_THRESHOLD = 70;
export const MAX_STARS = 3;
export const STAR_THRESHOLDS = [
	{ accuracy: 95, stars: 3 },
	{ accuracy: 85, stars: 2 },
	{ accuracy: 70, stars: 1 },
] as const;

export const starRatingFor = (accuracy: number): number =>
	STAR_THRESHOLDS.find((entry) => accuracy >= entry.accuracy)?.stars ?? 0;

export const starRatingLabel = (stars: number): string =>
	`${Math.max(0, Math.min(MAX_STARS, Math.round(stars)))} of ${MAX_STARS} stars`;

export const sectionKeyFor = (rangeKey: string, hand: HandMode): string =>
	hand === "both" ? rangeKey : `${rangeKey}:${hand}`;

export const sectionBestFor = (
	progress: PieceProgress,
	rangeKey: string,
	hand: HandMode = "both",
): number => progress.sections[sectionKeyFor(rangeKey, hand)] ?? 0;

export type SingleHand = Exclude<HandMode, "both">;
export type OnlyHandOf = (range: PhraseRange) => SingleHand | null;

export const sectionBestForHand = (
	progress: PieceProgress,
	rangeKey: string,
	hand: HandMode,
	onlyHand: SingleHand | null = null,
): number => {
	const own = sectionBestFor(progress, rangeKey, hand);
	if (hand === "both" || onlyHand !== hand) return own;
	return Math.max(own, sectionBestFor(progress, rangeKey, "both"));
};

export const sectionStars = (
	progress: PieceProgress,
	rangeKey: string,
	hand: HandMode = "both",
	onlyHand: SingleHand | null = null,
): number =>
	starRatingFor(sectionBestForHand(progress, rangeKey, hand, onlyHand));

export const sectionMastered = (
	progress: PieceProgress,
	rangeKey: string,
	onlyHand: SingleHand | null = null,
): boolean => {
	if (onlyHand !== null) {
		return (
			sectionBestFor(progress, rangeKey, "both") >= LEARNED_THRESHOLD ||
			sectionBestFor(progress, rangeKey, onlyHand) >= LEARNED_THRESHOLD
		);
	}
	return (
		sectionBestFor(progress, rangeKey, "both") >= LEARNED_THRESHOLD ||
		(sectionBestFor(progress, rangeKey, "right") >= LEARNED_THRESHOLD &&
			sectionBestFor(progress, rangeKey, "left") >= LEARNED_THRESHOLD)
	);
};

export const sectionLearned = (
	progress: PieceProgress,
	rangeKey: string,
	hand: HandMode = "both",
	onlyHand: SingleHand | null = null,
): boolean =>
	hand === "both"
		? sectionMastered(progress, rangeKey, onlyHand)
		: sectionBestForHand(progress, rangeKey, hand, onlyHand) >=
			LEARNED_THRESHOLD;

export const suggestNextRange = (
	ranges: readonly PhraseRange[],
	progress: PieceProgress,
	hand: HandMode = "both",
	onlyHandOf?: OnlyHandOf,
): PhraseRange | undefined =>
	ranges.find((range) => {
		const onlyHand = onlyHandOf ? onlyHandOf(range) : null;
		return hand === "both"
			? !sectionMastered(progress, range.key, onlyHand)
			: sectionBestForHand(progress, range.key, hand, onlyHand) <
					LEARNED_THRESHOLD;
	});

export const allRangesLearned = (
	ranges: readonly PhraseRange[],
	progress: PieceProgress,
	hand: HandMode = "both",
	onlyHandOf?: OnlyHandOf,
): boolean =>
	ranges.length > 0 &&
	ranges.every((range) => {
		const onlyHand = onlyHandOf ? onlyHandOf(range) : null;
		return hand === "both"
			? sectionMastered(progress, range.key, onlyHand)
			: sectionBestForHand(progress, range.key, hand, onlyHand) >=
					LEARNED_THRESHOLD;
	});

export const handBestAccuracy = (
	piece: Piece,
	progress: PieceProgress,
	hand: HandMode,
): number => {
	if (hand === "both") return progress.bestAccuracy;
	return rangesOf(piece).reduce((best, range) => {
		const onlyHand = singleHandInRange(piece, range);
		if (onlyHand !== null && onlyHand !== hand) return best;
		const shared =
			onlyHand === hand ? sectionBestFor(progress, range.key, "both") : 0;
		return Math.max(best, sectionBestFor(progress, range.key, hand), shared);
	}, 0);
};

export const recordPractice = (
	map: ProgressMap,
	pieceId: string,
	rangeKey: string,
	result: PracticeResult,
	hand: HandMode = "both",
): ProgressMap => {
	if (result.runKind !== "practice") return map;
	const current = map[pieceId] ?? EMPTY_PROGRESS;
	const key = sectionKeyFor(rangeKey, hand);
	const sectionBest = Math.max(current.sections[key] ?? 0, result.accuracy);
	return {
		...map,
		[pieceId]: {
			bestAccuracy: Math.max(current.bestAccuracy, result.accuracy),
			plays: current.plays + 1,
			bestStreak: Math.max(current.bestStreak, result.bestStreak),
			sections: { ...current.sections, [key]: sectionBest },
		},
	};
};
