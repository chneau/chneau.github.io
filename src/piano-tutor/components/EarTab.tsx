import {
	ActionIcon,
	Group,
	Loader,
	SegmentedControl,
	SimpleGrid,
	Stack,
	Text,
} from "@mantine/core";
import { Mic, MicOff } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import type { EarActiveQuiz, EarQuizId } from "../ear-coordination";
import { loadMicCalibration } from "../mic-calibration";
import { type HandMode, type Piece, pieceForHand } from "../pieces";
import type { TrickyCounts } from "../tricky";
import type { MicrophoneController } from "../useMicrophone";
import { EarQuiz } from "./EarQuiz";
import { EchoQuiz } from "./EchoQuiz";
import { IntervalChordQuiz } from "./IntervalChordQuiz";
import { MicCheckModal } from "./MicCheckModal";
import { TunerCard } from "./TunerCard";

type EarTabProps = {
	readonly piece: Piece;
	readonly microphone: MicrophoneController;
	readonly tricky: TrickyCounts;
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
};

const EAR_HANDS = [
	{ label: "Both hands", value: "both" },
	{ label: "Right hand", value: "right" },
	{ label: "Left hand", value: "left" },
];

const EarMicButton = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	const [checkOpen, setCheckOpen] = useState(false);
	const handleStart = () => {
		const needsCheck = loadMicCalibration() === null;
		microphone.start();
		if (needsCheck) setCheckOpen(true);
	};
	const status = microphone.status;
	const action =
		status === "listening"
			? {
					onClick: microphone.stop,
					label: "Turn microphone off",
					title: "Microphone on — tap to turn off for your own piano",
					variant: "light" as const,
					color: "violet",
				}
			: status === "requesting"
				? {
						onClick: microphone.stop,
						label: "Cancel microphone request",
						title: "Waiting for microphone permission — tap to cancel",
						variant: "light" as const,
						color: "gray",
					}
				: status === "error"
					? {
							onClick: handleStart,
							label: "Retry microphone",
							title: microphone.error ?? "Microphone error — tap to retry",
							variant: "light" as const,
							color: "red",
						}
					: {
							onClick: handleStart,
							label: "Turn microphone on",
							title:
								"Turn microphone on to answer on your own piano or keyboard",
							variant: "default" as const,
							color: undefined,
						};
	return (
		<>
			<ActionIcon
				className="pt-ear__mic"
				size="md"
				variant={action.variant}
				color={action.color}
				aria-label={action.label}
				title={action.title}
				onClick={action.onClick}
			>
				{status === "requesting" ? (
					<Loader size={16} />
				) : status === "error" ? (
					<MicOff size={16} />
				) : (
					<Mic size={16} />
				)}
			</ActionIcon>
			{checkOpen ? (
				<MicCheckModal
					microphone={microphone}
					onClose={() => setCheckOpen(false)}
				/>
			) : null}
		</>
	);
};

export const EarTab = ({
	piece,
	microphone,
	tricky,
	hand,
	twoHands,
	onHandChange,
}: EarTabProps) => {
	const quizPiece = useMemo(
		() => (hand === "both" ? piece : pieceForHand(piece, hand)),
		[piece, hand],
	);
	const activeRef = useRef<EarActiveQuiz>("ear");
	const [activeQuiz, setActiveQuiz] = useState<EarActiveQuiz>("ear");
	const activate = useCallback((quiz: EarQuizId | null) => {
		activeRef.current = quiz;
		setActiveQuiz(quiz);
	}, []);
	const handleHandChange = (value: string) => {
		if (value === "both" || value === "right" || value === "left") {
			onHandChange(value);
		}
	};
	return (
		<Stack gap="sm">
			<Group
				justify={twoHands ? "space-between" : "flex-end"}
				align="center"
				gap={6}
				wrap="nowrap"
				className="pt-ear__bar"
			>
				{twoHands ? (
					<Group gap="xs" align="center" wrap="nowrap">
						<Text size="sm" fw={600} className="pt-ear__handlabel">
							Listen for one hand
						</Text>
						<SegmentedControl
							size="xs"
							value={hand}
							onChange={handleHandChange}
							data={EAR_HANDS}
							aria-label="Hands for ear training"
							title="Listen for both hands or just one hand of the music"
						/>
					</Group>
				) : null}
				<EarMicButton microphone={microphone} />
			</Group>
			<SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
				<EarQuiz
					key={`ear-${piece.id}-${piece.revision ?? 0}-${hand}`}
					piece={quizPiece}
					tricky={tricky}
					statsKey={`${piece.id}:${piece.revision ?? 0}:${hand}`}
					quizId="ear"
					activeRef={activeRef}
					keyboardActive={activeQuiz === "ear"}
					onActivate={() => activate("ear")}
				/>
				<EchoQuiz
					key={`echo-${piece.id}-${piece.revision ?? 0}-${hand}`}
					piece={quizPiece}
					tricky={tricky}
					statsKey={`${piece.id}:${piece.revision ?? 0}:${hand}`}
					quizId="echo"
					activeRef={activeRef}
					keyboardActive={activeQuiz === "echo"}
					onActivate={() => activate("echo")}
				/>
				<IntervalChordQuiz
					keyboardActive={activeQuiz === "interval"}
					onActivate={() => activate("interval")}
				/>
				<fieldset
					aria-label="Tuner"
					style={{
						border: 0,
						padding: 0,
						margin: 0,
						minWidth: 0,
					}}
					onPointerUp={() => activate(null)}
					onFocus={() => activate(null)}
				>
					<TunerCard microphone={microphone} />
				</fieldset>
			</SimpleGrid>
		</Stack>
	);
};

export const EarPanel = (props: EarTabProps) => (
	<EarTab
		key={`ear-tab-${props.piece.id}|${props.piece.revision ?? 0}`}
		{...props}
	/>
);
