import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import { hasBlockingDialog, isTypingTarget } from "./typing-target";

export const usePracticeViewShortcuts = (
	setSheetOn: Dispatch<SetStateAction<boolean>>,
	onHear?: () => void,
): void => {
	const hearRef = useRef(onHear);
	useEffect(() => {
		hearRef.current = onHear;
	});
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (isTypingTarget(event.target) || hasBlockingDialog(true)) return;
			const key = event.key.toLowerCase();
			if (event.shiftKey && key === "s") {
				event.preventDefault();
				setSheetOn((on) => !on);
				return;
			}
			if (event.shiftKey && key === "h") {
				event.preventDefault();
				hearRef.current?.();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [setSheetOn]);
};

export const useLetterNamesShortcut = (
	setOn: Dispatch<SetStateAction<boolean>>,
): void => {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (isTypingTarget(event.target) || hasBlockingDialog(true)) return;
			if (event.shiftKey || event.key.toLowerCase() !== "n") return;
			event.preventDefault();
			setOn((on) => !on);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [setOn]);
};
