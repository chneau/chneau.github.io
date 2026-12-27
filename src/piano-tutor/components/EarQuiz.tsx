import { Badge, Button, Card, Group, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Ear, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { playTone, primeAudio } from "../audio";
import type { EarActiveRef, EarQuizId } from "../ear-coordination";
import { useNoteInput } from "../note-input";
import { noteName, type Piece, uniqueMidis } from "../pieces";
import { focusNotes, pickPracticeNote, type TrickyCounts } from "../tricky";
import { ConfirmButton } from "./ConfirmButton";
import { Keyboard, type KeyFlash } from "./Keyboard";

type Quiz = {
	readonly target: number;
	readonly attempts: number;
	readonly answered: boolean;
	readonly lastGuess: number | null;
};

type EarStats = {
	readonly answered: number;
	readonly firstTry: number;
	readonly streak: number;
};

const EMPTY_EAR_STATS: EarStats = { answered: 0, firstTry: 0, streak: 0 };

const FLASH_MS = 260;

const promptFor = (quiz: Quiz | null): string => {
	if (!quiz) return "Press Play a note to start.";
	if (quiz.answered) {
		return `Yes — that was ${noteName(quiz.target)}! Press Next note to carry on.`;
	}
	if (quiz.attempts > 0 && quiz.lastGuess !== null) {
		const tooHigh = quiz.lastGuess > quiz.target;
		return `That was ${noteName(quiz.lastGuess)} — too ${tooHigh ? "high" : "low"}. Listen again and try a ${tooHigh ? "lower" : "higher"} key.`;
	}
	return "Which note was that?";
};

const primaryLabelFor = (quiz: Quiz | null): string => {
	if (!quiz) return "Play a note";
	return quiz.answered ? "Next note" : "Hear it again";
};

export const EarQuiz = ({
	piece,
	tricky,
	statsKey,
	quizId,
	activeRef,
	keyboardActive,
	onActivate,
}: {
	readonly piece: Piece;
	readonly tricky: TrickyCounts;
	readonly statsKey: string;
	readonly quizId: EarQuizId;
	readonly activeRef: EarActiveRef;
	readonly keyboardActive: boolean;
	readonly onActivate: () => void;
}) => {
	const { subscribe } = useNoteInput();
	const candidates = useMemo(
		() =>
			uniqueMidis(piece.notes).filter(
				(midi) => midi >= piece.range[0] && midi <= piece.range[1],
			),
		[piece],
	);
	const focus = useMemo(
		() => focusNotes(candidates, tricky),
		[candidates, tricky],
	);
	const [quiz, setQuiz] = useState<Quiz | null>(null);
	const [stats, setStats] = usePersistentState<EarStats>(
		`piano-tutor:ear-stats:${statsKey}`,
		EMPTY_EAR_STATS,
	);
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);
	const flashTimerRef = useRef(0);

	const triggerFlash = useCallback(
		(midi: number, verdict: KeyFlash["verdict"]) => {
			nonceRef.current += 1;
			setFlash({ midi, verdict, nonce: nonceRef.current });
			window.clearTimeout(flashTimerRef.current);
			flashTimerRef.current = window.setTimeout(() => setFlash(null), FLASH_MS);
		},
		[],
	);

	useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

	const nextNote = useCallback(() => {
		const pool =
			candidates.length > 1 && quiz
				? candidates.filter((midi) => midi !== quiz.target)
				: candidates;
		const target = pickPracticeNote(pool, tricky) ?? candidates[0] ?? 60;
		primeAudio();
		playTone(target, 1.2);
		setQuiz({ target, attempts: 0, answered: false, lastGuess: null });
	}, [candidates, quiz, tricky]);

	const replayNote = useCallback(() => {
		if (!quiz) return;
		primeAudio();
		playTone(quiz.target, 1.2);
	}, [quiz]);

	const answer = useCallback(
		(midi: number) => {
			if (!quiz || quiz.answered) return;
			if (midi === quiz.target) {
				setQuiz({ ...quiz, answered: true, lastGuess: midi });
				setStats((previous) => ({
					answered: previous.answered + 1,
					firstTry: previous.firstTry + (quiz.attempts === 0 ? 1 : 0),
					streak: previous.streak + 1,
				}));
				triggerFlash(midi, "hit");
				return;
			}
			setQuiz({ ...quiz, attempts: quiz.attempts + 1, lastGuess: midi });
			setStats((previous) => ({ ...previous, streak: 0 }));
			triggerFlash(midi, "wrong");
		},
		[quiz, triggerFlash, setStats],
	);

	useEffect(
		() =>
			subscribe((midi) => {
				if (midi < piece.range[0] || midi > piece.range[1]) return;
				if (activeRef.current !== quizId) return;
				answer(midi);
			}),
		[subscribe, piece.range, answer, activeRef, quizId],
	);

	const handleStrike = (midi: number) => {
		onActivate();
		primeAudio();
		playTone(midi, 0.6, { soft: true });
		if (quiz && !quiz.answered) answer(midi);
		else triggerFlash(midi, "neutral");
	};

	const resetQuiz = () => {
		window.clearTimeout(flashTimerRef.current);
		setFlash(null);
		setQuiz(null);
		setStats(EMPTY_EAR_STATS);
		notifications.show({
			color: "gray",
			title: "Quiz reset",
			message: "Quiz and stats were cleared.",
		});
	};

	return (
		<Card
			withBorder
			padding="md"
			className={`pt-ear${keyboardActive ? " pt-ear--active" : ""}`}
			onPointerUp={onActivate}
			onFocus={onActivate}
		>
			<Group justify="space-between" align="center">
				<Title order={2} fz="h3">
					By ear
				</Title>
				<Badge variant="light" color="violet" leftSection={<Ear size={12} />}>
					Ear training
				</Badge>
			</Group>
			<Text size="sm" c="dimmed" mt={4} className="pt-ear__blurb">
				I play a note and you find it — on the keys below, on your own piano
				with the Tuner microphone on, or on a MIDI keyboard (connect it under
				Play with).
			</Text>
			<div className="pt-quiz">
				<Text
					fz="lg"
					fw={600}
					className="pt-quiz__prompt"
					role="status"
					aria-live="polite"
				>
					{promptFor(quiz)}
				</Text>
				<Text size="xs" c="dimmed" mt={6}>
					Answered {stats.answered} · First try {stats.firstTry} · Streak{" "}
					{stats.streak}
				</Text>
				{focus.length > 0 ? (
					<Text size="xs" c="dimmed" mt={2}>
						Extra practice on your tricky notes:{" "}
						{focus.slice(0, 3).map(noteName).join(", ")}.
					</Text>
				) : null}
				<Group gap="xs" mt="sm">
					<Button
						leftSection={<Volume2 size={16} />}
						onClick={() => {
							onActivate();
							if (quiz && !quiz.answered) replayNote();
							else nextNote();
						}}
					>
						{primaryLabelFor(quiz)}
					</Button>
					<ConfirmButton
						label="Reset"
						confirmLabel="Tap again to reset quiz and stats"
						icon={<RotateCcw size={14} />}
						onConfirm={resetQuiz}
					/>
				</Group>
			</div>
			<Keyboard
				low={piece.range[0]}
				high={piece.range[1]}
				label={`Find the note on the ${piece.title} keyboard`}
				used={candidates}
				expected={quiz?.answered ? [quiz.target] : []}
				flash={flash}
				keyboardEnabled={keyboardActive}
				onStrike={handleStrike}
			/>
		</Card>
	);
};
