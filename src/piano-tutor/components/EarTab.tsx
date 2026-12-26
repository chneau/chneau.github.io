import {
	Alert,
	Badge,
	Button,
	Card,
	Group,
	SimpleGrid,
	Stack,
	Text,
	Title,
} from "@mantine/core";
import { Ear, Mic, MicOff, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playTone, primeAudio } from "../audio";
import {
	noteName,
	octaveOf,
	type Piece,
	pitchLetter,
	uniqueMidis,
} from "../pieces";
import type { MicrophoneController, MicrophonePitch } from "../useMicrophone";
import { Keyboard, type KeyFlash } from "./Keyboard";

type EarTabProps = {
	readonly piece: Piece;
	readonly subscribeInput: (listener: (midi: number) => void) => () => void;
	readonly microphone: MicrophoneController;
};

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

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const paintTuner = (
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	pitch: MicrophonePitch | null,
) => {
	const background = ctx.createLinearGradient(0, 0, 0, height);
	background.addColorStop(0, "#121319");
	background.addColorStop(1, "#1a1d26");
	ctx.fillStyle = background;
	ctx.fillRect(0, 0, width, height);
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	if (!pitch) {
		ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
		ctx.font = `600 ${Math.min(22, width * 0.05)}px ${FONT_STACK}`;
		ctx.fillText("Play a note…", width / 2, height / 2 - 10);
		ctx.font = `400 13px ${FONT_STACK}`;
		ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
		ctx.fillText(
			"The tuner shows what the microphone hears",
			width / 2,
			height / 2 + 20,
		);
		return;
	}
	ctx.fillStyle = "#f4f1ff";
	ctx.font = `700 ${Math.min(64, height * 0.34)}px ${FONT_STACK}`;
	ctx.fillText(
		`${pitchLetter(pitch.nearestMidi)}${octaveOf(pitch.nearestMidi)}`,
		width / 2,
		height * 0.27,
	);
	ctx.font = `500 14px ${FONT_STACK}`;
	ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
	ctx.fillText(`${pitch.frequency.toFixed(1)} Hz`, width / 2, height * 0.5);

	const barY = height - 54;
	const left = width * 0.12;
	const right = width * 0.88;
	const centre = width / 2;
	const half = (right - left) / 2;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(left, barY);
	ctx.lineTo(right, barY);
	ctx.stroke();
	for (const tick of [-50, -25, 0, 25, 50]) {
		const x = centre + (tick / 50) * half;
		ctx.strokeStyle =
			tick === 0 ? "rgba(255, 255, 255, 0.5)" : "rgba(255, 255, 255, 0.2)";
		ctx.beginPath();
		ctx.moveTo(x, barY - (tick === 0 ? 10 : 5));
		ctx.lineTo(x, barY + (tick === 0 ? 10 : 5));
		ctx.stroke();
	}
	const inTune = Math.abs(pitch.cents) <= 10;
	const colour = inTune ? "#46cf95" : "#ffd166";
	const clamped = Math.max(-50, Math.min(50, pitch.cents));
	const needleX = centre + (clamped / 50) * half;
	ctx.fillStyle = colour;
	ctx.beginPath();
	ctx.roundRect(needleX - 2.5, barY - 16, 5, 32, 3);
	ctx.fill();
	ctx.font = `600 13px ${FONT_STACK}`;
	ctx.fillStyle = colour;
	const centsLabel = `${pitch.cents > 0 ? "+" : ""}${pitch.cents} cents`;
	ctx.fillText(
		inTune ? `${centsLabel} — in tune` : centsLabel,
		width / 2,
		height - 16,
	);
};

const TunerDisplay = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		let width = 0;
		let height = 0;
		let dpr = 1;
		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			dpr = Math.min(2, window.devicePixelRatio || 1);
			width = rect.width;
			height = rect.height;
			canvas.width = Math.max(1, Math.round(width * dpr));
			canvas.height = Math.max(1, Math.round(height * dpr));
		};
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		resize();
		let raf = 0;
		const loop = () => {
			if (width > 0 && height > 0) {
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				paintTuner(ctx, width, height, microphone.pitchRef.current);
			}
			raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
		};
	}, [microphone.pitchRef]);

	return (
		<canvas
			ref={canvasRef}
			className="pt-tuner__canvas"
			role="img"
			aria-label="Tuner showing the detected note and how many cents it is off"
		/>
	);
};

export const EarTab = ({ piece, subscribeInput, microphone }: EarTabProps) => {
	const candidates = useMemo(
		() =>
			uniqueMidis(piece.notes).filter(
				(midi) => midi >= piece.range[0] && midi <= piece.range[1],
			),
		[piece],
	);
	const [quiz, setQuiz] = useState<Quiz | null>(null);
	const [stats, setStats] = useState<EarStats>({
		answered: 0,
		firstTry: 0,
		streak: 0,
	});
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);

	const triggerFlash = useCallback(
		(midi: number, verdict: KeyFlash["verdict"]) => {
			nonceRef.current += 1;
			setFlash({ midi, verdict, nonce: nonceRef.current });
		},
		[],
	);

	useEffect(() => {
		if (!flash) return;
		const timer = window.setTimeout(() => setFlash(null), 260);
		return () => window.clearTimeout(timer);
	}, [flash]);

	const nextNote = useCallback(() => {
		const pool =
			candidates.length > 1 && quiz
				? candidates.filter((midi) => midi !== quiz.target)
				: candidates;
		const target =
			pool[Math.floor(Math.random() * pool.length)] ?? candidates[0] ?? 60;
		primeAudio();
		playTone(target, 1.2);
		setQuiz({ target, attempts: 0, answered: false, lastGuess: null });
	}, [candidates, quiz]);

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
		[quiz, triggerFlash],
	);

	useEffect(
		() =>
			subscribeInput((midi) => {
				if (midi < piece.range[0] || midi > piece.range[1]) return;
				answer(midi);
			}),
		[subscribeInput, piece.range, answer],
	);

	const handleStrike = (midi: number) => {
		primeAudio();
		playTone(midi, 0.6, { soft: true });
		if (quiz && !quiz.answered) answer(midi);
		else triggerFlash(midi, "neutral");
	};

	const resetQuiz = () => {
		setQuiz(null);
		setStats({ answered: 0, firstTry: 0, streak: 0 });
	};

	const expected = quiz?.answered ? [quiz.target] : [];
	const prompt = !quiz
		? "Press Play a note to start."
		: quiz.answered
			? `Yes — that was ${noteName(quiz.target)}! Press Next note to carry on.`
			: quiz.attempts > 0 && quiz.lastGuess !== null
				? `That was ${noteName(quiz.lastGuess)} — not quite. Listen again and try another key.`
				: "Which note was that?";
	const primaryLabel = !quiz
		? "Play a note"
		: quiz.answered
			? "Next note"
			: "Hear it again";
	const primaryAction = quiz && !quiz.answered ? replayNote : nextNote;

	return (
		<Stack gap="md">
			<SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
				<Card withBorder padding="md" className="pt-ear">
					<Group justify="space-between" align="center">
						<Title order={2} fz="h3">
							By ear
						</Title>
						<Badge
							variant="light"
							color="violet"
							leftSection={<Ear size={12} />}
						>
							Ear training
						</Badge>
					</Group>
					<Text size="sm" c="dimmed" mt={4}>
						I play a note and you find it — on the keys below, on your own piano
						through the microphone, or on a MIDI keyboard.
					</Text>
					<div className="pt-quiz">
						<Text fz="lg" fw={600} className="pt-quiz__prompt">
							{prompt}
						</Text>
						<Text size="xs" c="dimmed" mt={6}>
							Answered {stats.answered} · First try {stats.firstTry} · Streak{" "}
							{stats.streak}
						</Text>
						<Group gap="xs" mt="sm">
							<Button
								leftSection={<Volume2 size={16} />}
								onClick={primaryAction}
							>
								{primaryLabel}
							</Button>
							<Button
								variant="subtle"
								leftSection={<RotateCcw size={14} />}
								onClick={resetQuiz}
							>
								Reset
							</Button>
						</Group>
					</div>
					<Keyboard
						low={piece.range[0]}
						high={piece.range[1]}
						label={`Find the note on the ${piece.title} keyboard`}
						used={candidates}
						expected={expected}
						flash={flash}
						onStrike={handleStrike}
					/>
				</Card>

				<Card withBorder padding="md" className="pt-tuner">
					<Group justify="space-between" align="center">
						<Title order={2} fz="h3">
							Tuner
						</Title>
						<Badge variant="light" leftSection={<Mic size={12} />}>
							Microphone
						</Badge>
					</Group>
					<Text size="sm" c="dimmed" mt={4}>
						Play one note on your piano and the tuner names it and shows how far
						off it is. Good enough for checking single notes, not a lab
						instrument.
					</Text>
					{microphone.status === "listening" ? (
						<>
							<TunerDisplay microphone={microphone} />
							<Button
								variant="subtle"
								size="xs"
								leftSection={<MicOff size={14} />}
								onClick={microphone.stop}
							>
								Turn microphone off
							</Button>
						</>
					) : microphone.status === "requesting" ? (
						<Text size="sm" c="dimmed" mt="md">
							Waiting for permission…
						</Text>
					) : microphone.status === "error" && microphone.error ? (
						<Alert color="red" mt="md">
							{microphone.error}
							<Group mt="xs">
								<Button size="xs" variant="light" onClick={microphone.start}>
									Try again
								</Button>
							</Group>
						</Alert>
					) : (
						<Group mt="md">
							<Button
								leftSection={<Mic size={16} />}
								onClick={microphone.start}
							>
								Turn on microphone
							</Button>
						</Group>
					)}
				</Card>
			</SimpleGrid>
		</Stack>
	);
};
