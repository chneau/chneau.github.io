import { lazy, Suspense } from "react";
import type { MicCheckModalProps } from "./MicCheckModalContent";

const MicCheckModalContent = lazy(() =>
	import("./MicCheckModalContent").then((module) => ({
		default: module.MicCheckModalContent,
	})),
);

export const MicCheckModal = ({ onClose, microphone }: MicCheckModalProps) => (
	<Suspense fallback={null}>
		<MicCheckModalContent onClose={onClose} microphone={microphone} />
	</Suspense>
);
