import { lazy, Suspense, useMemo, useState } from "react";
import { useOpenerFocus } from "../useOpenerFocus";
import { LazyModalBoundary, LazyModalLoading } from "./LazyModalBoundary";
import type { MicCheckModalProps } from "./MicCheckModalContent";

const loadMicCheckModal = () =>
	import("./MicCheckModalContent").then((module) => ({
		default: module.MicCheckModalContent,
	}));

const LoadedMicCheckModal = ({
	onCancel,
	...props
}: MicCheckModalProps & { readonly onCancel: () => void }) => {
	const Content = useMemo(() => lazy(loadMicCheckModal), []);
	return (
		<Suspense
			fallback={
				<LazyModalLoading title="Microphone check" onClose={onCancel} />
			}
		>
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
			<LoadedMicCheckModal
				onCancel={closeWithFocus}
				onClose={closeWithFocus}
				microphone={microphone}
			/>
		</LazyModalBoundary>
	);
};
