import {
	Alert,
	Badge,
	Button,
	Group,
	Modal,
	Progress,
	Stack,
	Text,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Check, Mic } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
	calibrateFromNoise,
	noiseVerdict,
	saveMicCalibration,
} from "../mic-calibration";
import { noteName, octaveOf, pitchLetter } from "../pieces";
import type { MicrophoneController } from "../useMicrophone";
import { useOpenerFocus } from "../useOpenerFocus";

type LiveReading = {
	readonly note: number;
	readonly cents: number;
	readonly clarity: number;
};

export type MicCheckModalProps = {
	readonly onClose: () => void;
	readonly microphone: MicrophoneController;
};

const QUIET_SAMPLES = 16;
const QUIET_INTERVAL_MS = 100;
const TARGET_NOTES = 3;
const LEVEL_MAX = 0.12;

const medianOf = (values: readonly number[]): number => {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((left, right) => left - right);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0
		? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
		: (sorted[middle] ?? 0);
};

const centsLabel = (cents: number): string => {
	if (Math.abs(cents) <= 20) return "in tune";
	return cents > 0 ? `${cents} cents sharp` : `${-cents} cents flat`;
};

const spokenReading = (live: LiveReading | null): string => {
	if (!live) return "";
	const tuning =
		Math.abs(live.cents) <= 10 ? "in tune" : live.cents > 0 ? "sharp" : "flat";
	return `${noteName(live.note)} — ${tuning}`;
};

const QuietStep = ({
	microphone,
	onDone,
}: {
	readonly microphone: MicrophoneController;
	readonly onDone: (noiseLevel: number) => void;
}) => {
	const [samples, setSamples] = useState(0);
	const [level, setLevel] = useState(0);
	useEffect(() => {
		const values: number[] = [];
		const timer = window.setInterval(() => {
			const current = microphone.levelRef.current;
			values.push(current);
			setSamples(values.length);
			setLevel(current);
			if (values.length >= QUIET_SAMPLES) {
				window.clearInterval(timer);
				onDone(medianOf(values));
			}
		}, QUIET_INTERVAL_MS);
		return () => window.clearInterval(timer);
	}, [microphone, onDone]);
	return (
		<Stack gap="xs">
			<Text fw={600}>Step 1 of 2 — Quiet check</Text>
			<Text size="sm">
				Stay quiet for a moment while the microphone measures your room.
			</Text>
			<Progress
				value={(samples / QUIET_SAMPLES) * 100}
				radius="xl"
				size="md"
				aria-label="Quiet check progress"
			/>
			<Progress
				value={Math.min(100, (level / LEVEL_MAX) * 100)}
				radius="xl"
				size="sm"
				color="gray"
				aria-label="Background level"
			/>
			<Text size="xs" c="dimmed">
				Background level: {level.toFixed(3)}
			</Text>
		</Stack>
	);
};

const NotesStep = ({
	microphone,
	noiseLevel,
	onRestart,
	onSave,
}: {
	readonly microphone: MicrophoneController;
	readonly noiseLevel: number | null;
	readonly onRestart: () => void;
	readonly onSave: () => void;
}) => {
	const [heard, setHeard] = useState<number[]>([]);
	const [live, setLive] = useState<LiveReading | null>(null);
	const [level, setLevel] = useState(0);
	useEffect(() => {
		const unsubscribe = microphone.subscribe((midi) => {
			setHeard((previous) =>
				previous.includes(midi) ? previous : [...previous, midi].slice(0, 6),
			);
		});
		const timer = window.setInterval(() => {
			const pitch = microphone.pitchRef.current;
			setLevel(microphone.levelRef.current);
			setLive(
				pitch
					? {
							note: pitch.nearestMidi,
							cents: pitch.cents,
							clarity: pitch.clarity,
						}
					: null,
			);
		}, 80);
		return () => {
			unsubscribe();
			window.clearInterval(timer);
		};
	}, [microphone]);
	const verdict = noiseLevel === null ? null : noiseVerdict(noiseLevel);
	const done = heard.length >= 1;
	const ready = heard.length >= TARGET_NOTES;
	return (
		<Stack gap="sm">
			<Text fw={600}>Step 2 of 2 — Play a few notes</Text>
			<Text size="sm">
				Play {TARGET_NOTES} different notes on your piano, one at a time. We
				show exactly what the microphone hears.
			</Text>
			{verdict ? (
				<Alert
					color={
						verdict.tone === "good"
							? "green"
							: verdict.tone === "ok"
								? "yellow"
								: "red"
					}
					p="xs"
				>
					{verdict.text}
				</Alert>
			) : null}
			<div className="pt-miccheck__live" aria-hidden="true">
				<span className="pt-miccheck__note">
					{live ? `${pitchLetter(live.note)}${octaveOf(live.note)}` : "…"}
				</span>
				<span className="pt-miccheck__cents">
					{live
						? centsLabel(live.cents)
						: "Play a note and watch it appear here"}
				</span>
			</div>
			<span className="sr-only" role="status" aria-live="polite">
				{spokenReading(live)}
			</span>
			<div className="pt-miccheck__meters">
				<div>
					<Text size="xs" c="dimmed">
						Sound level
					</Text>
					<Progress
						value={Math.min(100, (level / LEVEL_MAX) * 100)}
						radius="xl"
						size="md"
						color={level > 0.001 ? "green" : "gray"}
						aria-label="Microphone sound level"
					/>
				</div>
				<div>
					<Text size="xs" c="dimmed">
						Pitch clarity
					</Text>
					<Progress
						value={Math.min(100, (live?.clarity ?? 0) * 100)}
						radius="xl"
						size="md"
						color="violet"
						aria-label="Pitch clarity"
					/>
				</div>
			</div>
			<div>
				<Text size="xs" c="dimmed" mb={4}>
					Heard {heard.length} of {TARGET_NOTES} notes
				</Text>
				<Group gap="xs">
					{heard.length === 0 ? (
						<Text size="sm" c="dimmed">
							Nothing heard yet.
						</Text>
					) : null}
					{heard.map((midi) => (
						<Badge
							key={midi}
							variant="light"
							color="green"
							leftSection={<Check size={12} />}
						>
							{noteName(midi)}
						</Badge>
					))}
				</Group>
			</div>
			{ready ? (
				<Alert color="green" p="xs">
					Microphone ready — it hears {TARGET_NOTES} different notes clearly.
				</Alert>
			) : null}
			<Group justify="space-between" gap="xs" wrap="wrap">
				<Button
					variant="subtle"
					size="sm"
					onClick={onRestart}
					leftSection={<Mic size={14} />}
				>
					Start over
				</Button>
				<Button variant="light" size="sm" onClick={onSave} disabled={!done}>
					Save &amp; close
				</Button>
			</Group>
			{done && !ready ? (
				<Text size="xs" c="dimmed">
					You can save now — {TARGET_NOTES} notes confirm even more.
				</Text>
			) : null}
		</Stack>
	);
};

export const MicCheckModalContent = ({
	onClose,
	microphone,
}: MicCheckModalProps) => {
	const [phase, setPhase] = useState<"room" | "notes">("room");
	const [noiseLevel, setNoiseLevel] = useState<number | null>(null);
	const restoreFocus = useOpenerFocus();
	const { status, start, stop, error, reloadCalibration } = microphone;
	useEffect(() => {
		if (status === "off") start();
	}, [status, start]);
	const handleQuietDone = useCallback((noise: number) => {
		setNoiseLevel(noise);
		setPhase("notes");
	}, []);
	const closeAndRestoreFocus = () => {
		onClose();
		restoreFocus();
	};
	const handleClose = () => {
		if (status === "requesting") stop();
		closeAndRestoreFocus();
	};
	const listening = status === "listening";
	return (
		<Modal
			opened
			onClose={handleClose}
			title="Microphone check"
			centered
			size="lg"
			closeButtonProps={{ "aria-label": "Close" }}
		>
			<Stack gap="md">
				{status === "error" ? (
					<Alert color="red" p="sm">
						{error ??
							"The microphone could not be started. Check your browser's permission for this site."}
						<Group mt="xs">
							<Button size="xs" variant="light" onClick={start}>
								Try again
							</Button>
						</Group>
					</Alert>
				) : null}
				{!listening && status !== "error" ? (
					<Group gap="xs" align="center">
						<Text size="sm" c="dimmed" role="status" aria-live="polite">
							Waiting for the microphone… allow access in the browser prompt.
						</Text>
						<Button size="xs" variant="subtle" onClick={handleClose}>
							Cancel
						</Button>
					</Group>
				) : null}
				{listening && phase === "room" ? (
					<QuietStep microphone={microphone} onDone={handleQuietDone} />
				) : null}
				{listening && phase === "notes" ? (
					<NotesStep
						microphone={microphone}
						noiseLevel={noiseLevel}
						onRestart={() => {
							setNoiseLevel(null);
							setPhase("room");
						}}
						onSave={() => {
							if (noiseLevel !== null) {
								saveMicCalibration(calibrateFromNoise(noiseLevel));
								notifications.show({
									color: "green",
									title: "Microphone calibrated",
									message:
										"Practice will wait for you and follow your playing with the new levels.",
								});
							}
							reloadCalibration();
							closeAndRestoreFocus();
						}}
					/>
				) : null}
			</Stack>
		</Modal>
	);
};
