import {
	Badge,
	Button,
	Card,
	Group,
	SegmentedControl,
	Text,
	Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { ArrowRight, Check, Music, RotateCcw, Volume2, X } from "lucide-react";
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { playChime, playTone, primeAudio } from "../audio";
import {
	checkTheoryAnswer,
	type EarTheoryAnswerId,
	type EarTheoryMode,
	type EarTheoryQuestion,
	type EarTheoryStats,
	EMPTY_THEORY_STATS,
	generateTheoryQuestion,
	recordTheoryAnswer,
	THEORY_MODES,
	theoryOptionsFor,
} from "../ear-theory";
import { hasBlockingDialog, isTypingTarget } from "../typing-target";
import { ConfirmButton } from "./ConfirmButton";

type TheoryQuizState = {
	readonly question: EarTheoryQuestion | null;
	readonly selected: EarTheoryAnswerId | null;
	readonly correct: boolean | null;
};

const IDLE_QUIZ: TheoryQuizState = {
	question: null,
	selected: null,
	correct: null,
};

const playQuestion = (question: EarTheoryQuestion) => {
	primeAudio();
	if (question.mode === "interval") {
		const root = question.midis[0];
		const upper = question.midis[1];
		if (root !== undefined) playTone(root, 0.6);
		if (upper !== undefined) playTone(upper, 0.9, { delay: 0.5 });
		return;
	}
	for (const midi of question.midis) playTone(midi, 1.5);
};

const withArticle = (label: string): string =>
	/^[aeiou]/i.test(label) ? `an ${label}` : `a ${label}`;

const questionName = (question: EarTheoryQuestion): string =>
	question.mode === "chord" ? `${question.label} chord` : question.label;

const promptFor = (quiz: TheoryQuizState, mode: EarTheoryMode): string => {
	if (!quiz.question) {
		return mode === "interval"
			? "Press Play interval to hear two notes."
			: "Press Play chord to hear a chord.";
	}
	if (quiz.selected === null) {
		return quiz.question.mode === "interval"
			? "Which interval did you hear?"
			: "Was that a major or minor chord?";
	}
	const answer = withArticle(questionName(quiz.question));
	return quiz.correct
		? `Yes — that was ${answer}!`
		: `Not quite — that was ${answer}.`;
};

const optionsAriaLabel = (mode: EarTheoryMode): string =>
	mode === "chord" ? "Choose major or minor" : "Choose the interval";

export const IntervalChordQuiz = ({
	keyboardActive,
	onActivate,
}: {
	readonly keyboardActive: boolean;
	readonly onActivate: () => void;
}) => {
	const [mode, setMode] = useState<EarTheoryMode>("interval");
	const [quiz, setQuiz] = useState<TheoryQuizState>(IDLE_QUIZ);
	const [stats, setStats] = usePersistentState<EarTheoryStats>(
		"piano-tutor:theory-stats",
		EMPTY_THEORY_STATS,
	);
	const optionRefs = useRef(new Map<string, HTMLButtonElement>());
	const primaryRef = useRef<HTMLButtonElement | null>(null);
	const options = theoryOptionsFor(mode);

	const startQuestion = useCallback(() => {
		const question = generateTheoryQuestion(mode);
		setQuiz({ question, selected: null, correct: null });
		playQuestion(question);
	}, [mode]);

	const replayQuestion = () => {
		if (!quiz.question) return;
		playQuestion(quiz.question);
	};

	const answer = useCallback(
		(answerId: EarTheoryAnswerId) => {
			if (!quiz.question || quiz.selected !== null) return;
			const correct = checkTheoryAnswer(quiz.question, answerId);
			setQuiz({
				question: quiz.question,
				selected: answerId,
				correct,
			});
			setStats((previous) => recordTheoryAnswer(previous, correct));
			if (correct) playChime();
		},
		[quiz, setStats],
	);

	useEffect(() => {
		if (!quiz.question) return;
		if (quiz.selected === null) {
			const first = theoryOptionsFor(quiz.question.mode)[0];
			if (first) optionRefs.current.get(first.id)?.focus();
			return;
		}
		primaryRef.current?.focus();
	}, [quiz.question, quiz.selected]);

	const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) {
			return;
		}
		if (isTypingTarget(event.target) || hasBlockingDialog()) return;
		if (event.key.toLowerCase() === "r") {
			if (!quiz.question) return;
			event.preventDefault();
			onActivate();
			playQuestion(quiz.question);
			return;
		}
		if (event.shiftKey) return;
		const number = Number.parseInt(event.key, 10);
		if (!Number.isInteger(number)) return;
		const option = options[number - 1];
		if (!option || !quiz.question || quiz.selected !== null) return;
		event.preventDefault();
		onActivate();
		answer(option.id);
	});

	useEffect(() => {
		if (!keyboardActive) return;
		const onKeyDown = (event: KeyboardEvent) => handleKeyDown(event);
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [keyboardActive]);

	const resetQuiz = () => {
		setQuiz(IDLE_QUIZ);
		setStats(EMPTY_THEORY_STATS);
		notifications.show({
			color: "gray",
			title: "Quiz reset",
			message: "Quiz and stats were cleared.",
		});
	};

	const primaryLabel = !quiz.question
		? `Play ${mode}`
		: quiz.selected !== null
			? `Next ${mode}`
			: "Replay";
	const primaryIcon =
		quiz.question && quiz.selected !== null ? (
			<ArrowRight size={16} aria-hidden="true" />
		) : (
			<Volume2 size={16} aria-hidden="true" />
		);
	const optionState = (optionId: EarTheoryAnswerId): string => {
		if (!quiz.question || quiz.selected === null) return "idle";
		if (quiz.question.id === optionId) return "correct";
		if (quiz.selected === optionId) return "wrong";
		return "muted";
	};

	return (
		<Card
			withBorder
			padding="md"
			className={`pt-ear pt-theory${keyboardActive ? " pt-ear--active" : ""}`}
			onPointerUp={onActivate}
			onFocus={onActivate}
		>
			<Group justify="space-between" align="center">
				<Title order={2} fz="h3">
					Intervals & chords
				</Title>
				<Badge variant="light" color="violet" leftSection={<Music size={12} />}>
					Ear training
				</Badge>
			</Group>
			<Text size="sm" c="dimmed" mt={4} className="pt-ear__blurb">
				Listen to an interval or chord, then choose the answer. Keys 1–
				{mode === "chord" ? 2 : 4} answer and R replays.
			</Text>
			<SegmentedControl
				size="xs"
				fullWidth
				mt={8}
				className="pt-theory__mode"
				data={THEORY_MODES}
				value={mode}
				aria-label="Quiz type"
				title="Switch between intervals and chords"
				onChange={(value) => {
					if (value !== "interval" && value !== "chord") return;
					setMode(value);
					setQuiz(IDLE_QUIZ);
				}}
			/>
			<div className="pt-quiz">
				<Text
					fz="lg"
					fw={600}
					className="pt-quiz__prompt"
					role="status"
					aria-live="polite"
				>
					{promptFor(quiz, mode)}
				</Text>
				<Text size="xs" c="dimmed" mt={6}>
					Score {stats.correct}/{stats.answered} · Streak {stats.streak} · Best{" "}
					{stats.best}
				</Text>
				<fieldset
					className="pt-theory__options"
					aria-label={optionsAriaLabel(mode)}
				>
					{options.map((option, index) => {
						const state = optionState(option.id);
						const unavailable =
							quiz.question === null || quiz.selected !== null;
						return (
							<Button
								key={option.id}
								ref={(node) => {
									if (node) optionRefs.current.set(option.id, node);
									else optionRefs.current.delete(option.id);
								}}
								size="sm"
								variant={
									state === "correct" || state === "wrong" ? "light" : "default"
								}
								color={
									state === "correct"
										? "green"
										: state === "wrong"
											? "red"
											: undefined
								}
								className={`pt-theory__option pt-theory__option--${state}`}
								aria-disabled={unavailable}
								aria-pressed={quiz.selected === option.id}
								aria-keyshortcuts={String(index + 1)}
								tabIndex={unavailable ? -1 : 0}
								leftSection={
									state === "correct" ? (
										<Check size={15} aria-hidden="true" />
									) : state === "wrong" ? (
										<X size={15} aria-hidden="true" />
									) : undefined
								}
								onClick={() => {
									onActivate();
									answer(option.id);
								}}
							>
								{option.label}
							</Button>
						);
					})}
				</fieldset>
				<Group gap="xs" mt="sm">
					<Button
						ref={primaryRef}
						leftSection={primaryIcon}
						aria-keyshortcuts="R"
						onClick={() => {
							onActivate();
							if (!quiz.question || quiz.selected !== null) startQuestion();
							else replayQuestion();
						}}
					>
						{primaryLabel}
					</Button>
					{quiz.question && quiz.selected !== null ? (
						<Button
							variant="light"
							leftSection={<Volume2 size={16} aria-hidden="true" />}
							aria-keyshortcuts="R"
							onClick={() => {
								onActivate();
								replayQuestion();
							}}
						>
							Replay
						</Button>
					) : null}
					<ConfirmButton
						label="Reset"
						confirmLabel="Tap again to reset quiz and stats"
						icon={<RotateCcw size={14} />}
						onConfirm={resetQuiz}
					/>
				</Group>
			</div>
		</Card>
	);
};
