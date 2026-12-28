import { lazy, Suspense, useMemo, useState } from "react";
import type { CustomSong } from "../custom-song";
import { useOpenerFocus } from "../useOpenerFocus";
import type { CustomSongModalProps } from "./CustomSongModalContent";
import { LazyModalBoundary, LazyModalLoading } from "./LazyModalBoundary";

const loadCustomSongModal = () =>
	import("./CustomSongModalContent").then((module) => ({
		default: module.CustomSongModalContent,
	}));

const LoadedCustomSongModal = ({
	onCancel,
	...props
}: CustomSongModalProps & { readonly onCancel: () => void }) => {
	const Content = useMemo(() => lazy(loadCustomSongModal), []);
	return (
		<Suspense
			fallback={
				<LazyModalLoading title="Practice your own song" onClose={onCancel} />
			}
		>
			<Content {...props} />
		</Suspense>
	);
};

export const CustomSongModal = (props: CustomSongModalProps) => {
	const [attempt, setAttempt] = useState(0);
	const restoreFocus = useOpenerFocus();
	const closeWithFocus = () => {
		props.onClose();
		restoreFocus();
	};
	const saveWithFocus = (song: CustomSong) => {
		props.onSave(song);
		restoreFocus();
	};
	const removeWithFocus = () => {
		props.onRemove();
		restoreFocus();
	};
	return (
		<LazyModalBoundary
			key={attempt}
			title="Practice your own song"
			onClose={closeWithFocus}
			onRetry={() => setAttempt((value) => value + 1)}
		>
			<LoadedCustomSongModal
				{...props}
				onClose={closeWithFocus}
				onCancel={closeWithFocus}
				onSave={saveWithFocus}
				onRemove={removeWithFocus}
			/>
		</LazyModalBoundary>
	);
};
