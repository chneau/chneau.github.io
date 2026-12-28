import {
	Alert,
	Button,
	Card,
	Group,
	SegmentedControl,
	Switch,
	Text,
} from "@mantine/core";
import { Mic, Play, RotateCcw, Volume2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { loadMicCalibration } from "../mic-calibration";
import type { HandMode, PracticeStep } from "../pieces";
import {
	followPrompt,
	remainingMidis,
	type SheetFollowState,
} from "../sheet-follow";
import type { MicrophoneController } from "../useMicrophone";
import { MicCheckModal } from "./MicCheckModal";

type SheetFollowCardProps = {
	readonly follow: boolean;
	readonly onFollowChange: (on: boolean) => void;
	readonly state: SheetFollowState;
	readonly steps: readonly PracticeStep[];
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
	readonly microphone: MicrophoneController;
	readonly onRestart: () => void;
	readonly onPlayNote: (midi: number) => void;
	readonly onOpenPractice?: () => void;
};

const FOLLOW_HANDS = [
	{ label: "Both hands", value: "both" },
	{ label: "Right hand", value: "right" },
	{ label: "Left hand", value: "left" },
];

const SheetHandControl = ({
	follow,
	hand,
	onHandChange,
}: {
	readonly follow: boolean;
	readonly hand: HandMode;
	readonly onHandChange: (hand: HandMode) => void;
}) => (
	<>
		<Text size="xs" fw={600} mt="sm">
			{follow ? "Follow one hand" : "Hand"}
		</Text>
		<SegmentedControl
			size="xs"
			fullWidth
			mt={4}
			aria-label={follow ? "Hand to follow" : "Hand for this sheet"}
			title={
				follow
					? "Follow one hand of the sheet"
					: "Choose which hand's notes to show"
			}
			data={FOLLOW_HANDS}
			value={hand}
			onChange={(value) => {
				if (value === "both" || value === "right" || value === "left") {
					onHandChange(value);
				}
			}}
		/>
	</>
);

export const SheetFollowCard = ({
	follow,
	onFollowChange,
	state,
	steps,
	hand,
	twoHands,
	onHandChange,
	microphone,
	onRestart,
	onPlayNote,
	onOpenPractice,
}: SheetFollowCardProps) => {
	const remaining = remainingMidis(state, steps);
	const done = steps.length > 0 && state.cursor >= steps.length;
	const [checkOpen, setCheckOpen] = useState(false);
	const [calibrated, setCalibrated] = useState(
		() => loadMicCalibration() !== null,
	);
	const hearRef = useRef<HTMLButtonElement | null>(null);
	const startRef = useRef<HTMLButtonElement | null>(null);
	const practiceRef = useRef<HTMLButtonElement | null>(null);
	useLayoutEffect(() => {
		if (remaining.length > 0) return;
		if (document.activeElement !== hearRef.current) return;
		const target = practiceRef.current ?? startRef.current;
		target?.focus();
	}, [remaining.length]);
	const openCheck = () => {
		if (
			microphone.status !== "listening" &&
			microphone.status !== "requesting"
		) {
			microphone.start();
		}
		setCheckOpen(true);
	};
	const handleMicToggle = () => {
		const turningOn = microphone.status !== "listening";
		microphone.toggle();
		if (turningOn && loadMicCalibration() === null) setCheckOpen(true);
	};
	return (
		<Card withBorder padding="md" className="pt-no-print pt-sheet__follow">
			<Text fw={600}>Play along on the sheet</Text>
			<Group gap="xs" mt="xs" align="center">
				<Switch
					size="sm"
					checked={follow}
					onChange={(event) => onFollowChange(event.currentTarget.checked)}
					label="Follow my playing"
				/>
				<Switch
					size="sm"
					checked={microphone.status === "listening"}
					disabled={microphone.status === "requesting"}
					onChange={handleMicToggle}
					label="Microphone"
				/>
				<Button
					size="xs"
					variant="subtle"
					leftSection={<Mic size={14} />}
					onClick={openCheck}
				>
					{calibrated ? "Mic check again" : "Check microphone"}
				</Button>
			</Group>
			<Text size="xs" c="dimmed" mt={6}>
				Play on your piano — the microphone, a MIDI keyboard, the on-screen keys
				or typing A–' light each note as you go.
			</Text>
			{microphone.status === "requesting" ? (
				<Group gap="xs" mt="xs" align="center">
					<Text size="xs" c="dimmed" role="status" aria-live="polite">
						Waiting for microphone permission…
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
			) : null}
			{microphone.status === "error" && microphone.error ? (
				<Alert color="red" mt="xs" p="xs">
					{microphone.error}
					<Group mt="xs">
						<Button size="xs" variant="light" onClick={microphone.start}>
							Try again
						</Button>
					</Group>
				</Alert>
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
			{twoHands ? (
				<SheetHandControl
					follow={follow}
					hand={hand}
					onHandChange={onHandChange}
				/>
			) : null}
			{follow ? (
				<>
					<Text
						role="status"
						aria-live="polite"
						fw={600}
						mt="sm"
						className={`pt-follow__prompt${done ? " pt-follow__prompt--done" : ""}`}
					>
						{followPrompt(state, steps, hand)}
					</Text>
					<Group gap="xs" mt="sm">
						<Button
							ref={hearRef}
							size="xs"
							variant="light"
							leftSection={<Volume2 size={14} />}
							title="Plays the next note(s) for you (Shift+H) — it doesn't advance the follow highlight"
							aria-keyshortcuts="Shift+H"
							disabled={remaining.length === 0}
							onClick={() => {
								for (const midi of remaining) onPlayNote(midi);
							}}
						>
							{remaining.length > 1
								? "Hear the next notes"
								: "Hear the next note"}
						</Button>
						<Button
							ref={startRef}
							size="xs"
							variant="subtle"
							aria-keyshortcuts="R"
							title="Restart follow from the top (R)"
							leftSection={<RotateCcw size={14} />}
							onClick={onRestart}
						>
							Start from the top
						</Button>
					</Group>
					{done && onOpenPractice ? (
						<Button
							ref={practiceRef}
							size="xs"
							mt="sm"
							leftSection={<Play size={14} />}
							onClick={onOpenPractice}
						>
							Practise in the stage view
						</Button>
					) : null}
				</>
			) : null}
		</Card>
	);
};
