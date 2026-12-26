import { SimpleGrid } from "@mantine/core";
import type { Piece } from "../pieces";
import type { MicrophoneController } from "../useMicrophone";
import { EarQuiz } from "./EarQuiz";
import { EchoQuiz } from "./EchoQuiz";
import { TunerCard } from "./TunerCard";

type EarTabProps = {
	readonly piece: Piece;
	readonly microphone: MicrophoneController;
};

export const EarTab = ({ piece, microphone }: EarTabProps) => (
	<SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
		<EarQuiz key={`ear-${piece.id}`} piece={piece} />
		<EchoQuiz key={`echo-${piece.id}`} piece={piece} />
		<TunerCard microphone={microphone} />
	</SimpleGrid>
);
