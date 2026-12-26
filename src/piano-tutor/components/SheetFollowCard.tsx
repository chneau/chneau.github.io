import { Alert, Button, Card, Group, Switch, Text } from "@mantine/core";
import { Play, RotateCcw, Volume2 } from "lucide-react";
import type { PracticeStep } from "../pieces";
import {
	followPrompt,
	remainingMidis,
	type SheetFollowState,
} from "../sheet-follow";
import type { MicrophoneController } from "../useMicrophone";

type SheetFollowCardProps = {
	readonly follow: boolean;
	readonly onFollowChange: (on: boolean) => void;
	readonly state: SheetFollowState;
	readonly steps: readonly PracticeStep[];
	readonly microphone: MicrophoneController;
	readonly onRestart: () => void;
	readonly onPlayNote: (midi: number) => void;
	readonly onOpenPractice?: () => void;
};

export const SheetFollowCard = ({
	follow,
	onFollowChange,
	state,
	steps,
	microphone,
	onRestart,
	onPlayNote,
	onOpenPractice,
}: SheetFollowCardProps) => {
	const remaining = remainingMidis(state, steps);
	const done = steps.length > 0 && state.cursor >= steps.length;
	return (
		<Card withBorder padding="md" className="pt-no-print pt-sheet__follow">
			<Text fw={600}>Play along on the sheet</Text>
			<Switch
				mt="xs"
				checked={follow}
				onChange={(event) => onFollowChange(event.currentTarget.checked)}
				label="Follow my playing"
				description="Play on your piano — the microphone, a MIDI keyboard, the keys below or typing A–' light each note as you go. Tap any note on the sheet below to start from it."
			/>
			<Switch
				mt="xs"
				checked={microphone.status === "listening"}
				disabled={microphone.status === "requesting"}
				onChange={() => microphone.toggle()}
				label="Microphone"
				description="Listens to your own piano for this sheet."
			/>
			{microphone.status === "error" && microphone.error ? (
				<Alert color="red" mt="xs" p="xs">
					{microphone.error}
				</Alert>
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
						{followPrompt(state, steps)}
					</Text>
					<Group gap="xs" mt="sm">
						<Button
							size="xs"
							variant="light"
							leftSection={<Volume2 size={14} />}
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
							size="xs"
							variant="subtle"
							leftSection={<RotateCcw size={14} />}
							onClick={onRestart}
						>
							Start from the top
						</Button>
					</Group>
					{done && onOpenPractice ? (
						<Button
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
