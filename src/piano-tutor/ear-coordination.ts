import { removePersisted } from "../shared/hooks/usePersistentState";

export type EarQuizId = "ear" | "echo" | "interval";

export type EarActiveQuiz = EarQuizId | null;

export type EarActiveRef = {
	current: EarActiveQuiz;
};

const EAR_HANDS = ["both", "left", "right"] as const;

export const clearEarStatsForPiece = (
	pieceId: string,
	revision: number,
): void => {
	for (const hand of EAR_HANDS) {
		removePersisted(`piano-tutor:ear-stats:${pieceId}:${revision}:${hand}`);
		removePersisted(`piano-tutor:echo-stats:${pieceId}:${revision}:${hand}`);
	}
};
