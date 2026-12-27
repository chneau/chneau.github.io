import { Alert, Badge, Button, Card, Group, Text, Title } from "@mantine/core";
import { Mic, MicOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadMicCalibration } from "../mic-calibration";
import { noteName, octaveOf, pitchLetter } from "../pieces";
import type { MicrophoneController, MicrophonePitch } from "../useMicrophone";
import { MicCheckModal } from "./MicCheckModal";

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

const notesAsText = (pitch: MicrophonePitch | null): string => {
	if (!pitch) return "";
	const tuning =
		Math.abs(pitch.cents) <= 10
			? "in tune"
			: pitch.cents > 0
				? "sharp"
				: "flat";
	return `${noteName(pitch.nearestMidi)} — ${tuning}`;
};

const TunerDisplay = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const [spoken, setSpoken] = useState("");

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
		let lastSpoken = "";
		const loop = () => {
			if (width > 0 && height > 0) {
				const pitch = microphone.pitchRef.current;
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				paintTuner(ctx, width, height, pitch);
				const next = notesAsText(pitch);
				if (next !== lastSpoken) {
					lastSpoken = next;
					setSpoken(next);
				}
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
		<>
			<canvas
				ref={canvasRef}
				className="pt-tuner__canvas"
				role="img"
				aria-label="Tuner showing the detected note and how many cents it is off"
			/>
			<span className="sr-only" role="status" aria-live="polite">
				{spoken}
			</span>
		</>
	);
};

const microphoneControls = (
	microphone: MicrophoneController,
	onStart: () => void,
) => {
	if (microphone.status === "listening") {
		return (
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
		);
	}
	if (microphone.status === "requesting") {
		return (
			<Group mt="md" align="center" gap="xs">
				<Text size="sm" c="dimmed" role="status" aria-live="polite">
					Waiting for permission…
				</Text>
				<Button
					size="xs"
					variant="subtle"
					aria-label="Cancel microphone request"
					onClick={microphone.stop}
				>
					Cancel
				</Button>
			</Group>
		);
	}
	if (microphone.status === "error" && microphone.error) {
		return (
			<Alert color="red" mt="md">
				{microphone.error}
				<Group mt="xs">
					<Button size="xs" variant="light" onClick={onStart}>
						Try again
					</Button>
				</Group>
			</Alert>
		);
	}
	return (
		<Group mt="md">
			<Button leftSection={<Mic size={16} />} onClick={onStart}>
				Turn on microphone
			</Button>
		</Group>
	);
};

export const TunerCard = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	const [checkOpen, setCheckOpen] = useState(false);
	const [calibrated, setCalibrated] = useState(
		() => loadMicCalibration() !== null,
	);
	const handleStart = () => {
		const needsCheck = loadMicCalibration() === null;
		microphone.start();
		if (needsCheck) setCheckOpen(true);
	};
	return (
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
				Play one note on your piano and the tuner names it and shows how far off
				it is. Good enough for checking single notes, not a lab instrument.
			</Text>
			{microphoneControls(microphone, handleStart)}
			{microphone.status === "listening" || microphone.status === "off" ? (
				<Button
					size="xs"
					variant="subtle"
					mt="xs"
					leftSection={<Mic size={14} />}
					onClick={() => setCheckOpen(true)}
				>
					{calibrated ? "Mic check again" : "Check microphone"}
				</Button>
			) : null}
			{checkOpen ? (
				<MicCheckModal
					microphone={microphone}
					onClose={() => {
						setCheckOpen(false);
						setCalibrated(loadMicCalibration() !== null);
					}}
				/>
			) : null}
		</Card>
	);
};
