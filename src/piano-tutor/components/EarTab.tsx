import { SimpleGrid } from "@mantine/core";
import type { Piece } from "../pieces";
import type { TrickyCounts } from "../tricky";
import type { MicrophoneController } from "../useMicrophone";
import { EarQuiz } from "./EarQuiz";
import { EchoQuiz } from "./EchoQuiz";
import { TunerCard } from "./TunerCard";

type EarTabProps = {
	readonly piece: Piece;
	readonly microphone: MicrophoneController;
	readonly tricky: TrickyCounts;
};

export const EarTab = ({ piece, microphone, tricky }: EarTabProps) => (
	<SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
		<EarQuiz
			key={`ear-${piece.id}-${piece.revision ?? 0}`}
			piece={piece}
			tricky={tricky}
		/>
		<EchoQuiz
			key={`echo-${piece.id}-${piece.revision ?? 0}`}
			piece={piece}
			tricky={tricky}
		/>
		<TunerCard microphone={microphone} />
	</SimpleGrid>
);
