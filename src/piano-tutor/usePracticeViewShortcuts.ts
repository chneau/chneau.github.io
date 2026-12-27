import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import { hasBlockingDialog, isTypingTarget } from "./typing-target";

export const usePracticeViewShortcuts = (
	setSheetOn: Dispatch<SetStateAction<boolean>>,
	setLettersOn: Dispatch<SetStateAction<boolean>>,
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
				return;
			}
			if (!event.shiftKey && key === "n") {
				event.preventDefault();
				setLettersOn((on) => !on);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [setSheetOn, setLettersOn]);
};
