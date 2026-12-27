export type EarQuizId = "ear" | "echo";

export type EarActiveQuiz = EarQuizId | null;

export type EarActiveRef = {
	current: EarActiveQuiz;
};
