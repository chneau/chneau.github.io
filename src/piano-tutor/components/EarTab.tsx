import {
	Group,
	SegmentedControl,
	SimpleGrid,
	Stack,
	Text,
} from "@mantine/core";
import { useCallback, useMemo, useRef, useState } from "react";
import type { EarActiveQuiz, EarQuizId } from "../ear-coordination";
import { type HandMode, type Piece, pieceForHand } from "../pieces";
import type { TrickyCounts } from "../tricky";
import type { MicrophoneController } from "../useMicrophone";
import { EarQuiz } from "./EarQuiz";
import { EchoQuiz } from "./EchoQuiz";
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
			{twoHands ? (
				<Group justify="space-between" align="center" gap="xs" wrap="wrap">
					<Text size="sm" fw={600}>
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
				<div
					style={{ gridColumn: "1 / -1" }}
					onPointerUp={() => activate(null)}
					onFocus={() => activate(null)}
				>
					<TunerCard microphone={microphone} />
				</div>
			</SimpleGrid>
		</Stack>
	);
};

export const EarPanel = (props: EarTabProps) => (
	<EarTab
		key={`ear-tab-${props.piece.id}|${props.piece.revision ?? 0}|${props.hand}`}
		{...props}
	/>
);
