import { Badge, Button, Card, Group, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Repeat, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { playChime, playTone, primeAudio } from "../audio";
import type { EarActiveRef, EarQuizId } from "../ear-coordination";
import { useNoteInput } from "../note-input";
import { groupSteps, noteName, type Piece } from "../pieces";
import { focusNotes, pickTrickyPattern, type TrickyCounts } from "../tricky";
import { ConfirmButton } from "./ConfirmButton";
import { Keyboard, type KeyFlash } from "./Keyboard";

type EchoPhase = "idle" | "playing" | "listening" | "done" | "failed";

type EchoState = {
	readonly pattern: readonly number[];
	readonly phase: EchoPhase;
	readonly position: number;
	readonly wrongNote: number | null;
};

type EchoStats = {
	readonly repeated: number;
	readonly streak: number;
	readonly best: number;
};

const EMPTY_ECHO_STATS: EchoStats = { repeated: 0, streak: 0, best: 0 };

const PATTERN_LENGTH = 4;
const NOTE_GAP_MS = 620;
const FLASH_MS = 260;

const promptFor = (state: EchoState | null): string => {
	if (!state) {
		return "Press Play a pattern, listen, then repeat it on the keys, your piano or a MIDI keyboard.";
	}
	if (state.phase === "playing") return "Listen carefully…";
	if (state.phase === "listening") {
		return `Now play it back — note ${state.position + 1} of ${state.pattern.length}.`;
	}
	if (state.phase === "done") return "You repeated the pattern — nice ear!";
	const expected = state.pattern[state.position];
	if (state.wrongNote !== null && expected !== undefined) {
		return `You played ${noteName(state.wrongNote)} — the next note was ${noteName(expected)}. Listen again and retry.`;
	}
	return "";
};

const boxClassFor = (state: EchoState, index: number): string => {
	if (index < state.position || state.phase === "done") {
		return "pt-echo__box pt-echo__box--done";
	}
	if (index === state.position) {
		return state.phase === "failed"
			? "pt-echo__box pt-echo__box--now pt-echo__box--failed"
			: "pt-echo__box pt-echo__box--now";
	}
	return "pt-echo__box";
};

export const EchoQuiz = ({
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
	const melody = useMemo(
		() => groupSteps(piece.notes).map((step) => Math.max(...step.midis)),
		[piece],
	);
	const focus = useMemo(
		() => focusNotes([...new Set(melody)], tricky),
		[melody, tricky],
	);
	const [state, setState] = useState<EchoState | null>(null);
	const [stats, setStats] = usePersistentState<EchoStats>(
		`piano-tutor:echo-stats:${statsKey}`,
		EMPTY_ECHO_STATS,
	);
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const timersRef = useRef<number[]>([]);
	const nonceRef = useRef(0);
	const flashTimerRef = useRef(0);

	useEffect(
		() => () => {
			for (const timer of timersRef.current) window.clearTimeout(timer);
			timersRef.current = [];
			window.clearTimeout(flashTimerRef.current);
		},
		[],
	);

	const triggerFlash = useCallback(
		(midi: number, verdict: KeyFlash["verdict"]) => {
			nonceRef.current += 1;
			setFlash({ midi, verdict, nonce: nonceRef.current });
			window.clearTimeout(flashTimerRef.current);
			flashTimerRef.current = window.setTimeout(() => setFlash(null), FLASH_MS);
		},
		[],
	);

	const stopTimers = () => {
		for (const timer of timersRef.current) window.clearTimeout(timer);
		timersRef.current = [];
	};

	const playPattern = (pattern: readonly number[]) => {
		primeAudio();
		stopTimers();
		setState({ pattern, phase: "playing", position: 0, wrongNote: null });
		pattern.forEach((midi, index) => {
			const timer = window.setTimeout(
				() => playTone(midi, 0.5),
				index * NOTE_GAP_MS,
			);
			timersRef.current.push(timer);
		});
		const endTimer = window.setTimeout(
			() => {
				setState((previous) =>
					previous && previous.phase === "playing"
						? { ...previous, phase: "listening" }
						: previous,
				);
			},
			pattern.length * NOTE_GAP_MS + 250,
		);
		timersRef.current.push(endTimer);
	};

	const startNew = () => {
		playPattern(
			pickTrickyPattern(melody, PATTERN_LENGTH, tricky, state?.pattern ?? null),
		);
	};

	const judge = useCallback(
		(midi: number) => {
			if (state?.phase !== "listening") return;
			const expected = state.pattern[state.position];
			if (expected === undefined) return;
			if (midi !== expected) {
				triggerFlash(midi, "wrong");
				setStats((previous) => ({ ...previous, streak: 0 }));
				setState({ ...state, phase: "failed", wrongNote: midi });
				return;
			}
			triggerFlash(midi, "hit");
			playTone(midi, 0.3, { soft: true });
			const nextPosition = state.position + 1;
			if (nextPosition >= state.pattern.length) {
				playChime();
				setStats((previous) => {
					const streak = previous.streak + 1;
					return {
						repeated: previous.repeated + 1,
						streak,
						best: Math.max(previous.best, streak),
					};
				});
				setState({ ...state, phase: "done", position: nextPosition });
				return;
			}
			setState({ ...state, position: nextPosition });
		},
		[state, triggerFlash, setStats],
	);

	useEffect(() => {
		if (state?.phase !== "listening") return;
		return subscribe((midi) => {
			if (activeRef.current !== quizId) return;
			judge(midi);
		});
	}, [state, subscribe, judge, activeRef, quizId]);

	const handleStrike = (midi: number) => {
		onActivate();
		primeAudio();
		playTone(midi, 0.4, { soft: true });
		if (state && state.phase === "listening") judge(midi);
		else triggerFlash(midi, "neutral");
	};

	const reset = () => {
		stopTimers();
		window.clearTimeout(flashTimerRef.current);
		setFlash(null);
		setState(null);
		setStats(EMPTY_ECHO_STATS);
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
					Repeat after me
				</Title>
				<Badge
					variant="light"
					color="violet"
					leftSection={<Repeat size={12} />}
				>
					Ear training
				</Badge>
			</Group>
			<Text size="sm" c="dimmed" mt={4} className="pt-ear__blurb">
				I play a {PATTERN_LENGTH}-note phrase from {piece.title} — you play it
				back on the keys below, your own piano with the Tuner microphone on, or
				a MIDI keyboard (connect it under Play with).
			</Text>
			<div className="pt-quiz">
				<Text
					fz="lg"
					fw={600}
					className="pt-quiz__prompt"
					role="status"
					aria-live="polite"
				>
					{promptFor(state)}
				</Text>
				{state ? (
					<fieldset
						className="pt-echo__row"
						aria-label={`Pattern progress: ${Math.min(state.position, state.pattern.length)} of ${state.pattern.length} notes played`}
					>
						{state.pattern.map((midi, index) => (
							<span
								key={`${index}-${midi}`}
								aria-hidden="true"
								className={boxClassFor(state, index)}
							>
								{index < state.position || state.phase === "done"
									? noteName(midi)
									: index === state.position
										? "?"
										: "·"}
							</span>
						))}
					</fieldset>
				) : null}
				<Text size="xs" c="dimmed" mt={6}>
					Patterns repeated {stats.repeated} · Streak {stats.streak} · Best{" "}
					{stats.best}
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
							if (state) playPattern(state.pattern);
							else startNew();
						}}
					>
						{!state
							? "Play a pattern"
							: state.phase === "playing"
								? "Playing…"
								: state.phase === "listening"
									? "Hear it again"
									: "Listen again"}
					</Button>
					{state ? (
						<Button
							variant="light"
							onClick={() => {
								onActivate();
								startNew();
							}}
						>
							New pattern
						</Button>
					) : null}
					<ConfirmButton
						label="Reset"
						confirmLabel="Tap again to reset quiz and stats"
						icon={<RotateCcw size={14} />}
						onConfirm={reset}
					/>
				</Group>
			</div>
			<Keyboard
				low={piece.range[0]}
				high={piece.range[1]}
				label={`Repeat the phrase on the ${piece.title} keyboard`}
				used={melody}
				flash={flash}
				keyboardEnabled={keyboardActive}
				onStrike={handleStrike}
			/>
		</Card>
	);
};
