import { lazy, Suspense, useMemo, useState } from "react";
import { useOpenerFocus } from "../useOpenerFocus";
import { LazyModalBoundary } from "./LazyModalBoundary";
import type { MicCheckModalProps } from "./MicCheckModalContent";

const loadMicCheckModal = () =>
	import("./MicCheckModalContent").then((module) => ({
		default: module.MicCheckModalContent,
	}));

const LoadedMicCheckModal = (props: MicCheckModalProps) => {
	const Content = useMemo(() => lazy(loadMicCheckModal), []);
	return (
		<Suspense fallback={null}>
			<Content {...props} />
		</Suspense>
	);
};

export const MicCheckModal = ({ onClose, microphone }: MicCheckModalProps) => {
	const [attempt, setAttempt] = useState(0);
	const restoreFocus = useOpenerFocus();
	const closeWithFocus = () => {
		onClose();
		restoreFocus();
	};
	return (
		<LazyModalBoundary
			key={attempt}
			title="Microphone check"
			onClose={closeWithFocus}
			onRetry={() => setAttempt((value) => value + 1)}
		>
			<LoadedMicCheckModal onClose={onClose} microphone={microphone} />
		</LazyModalBoundary>
	);
};
