import { type Dispatch, type SetStateAction, useEffect } from "react";
import { hasBlockingDialog, isTypingTarget } from "./typing-target";

export const useSheetStripShortcut = (
	setOn: Dispatch<SetStateAction<boolean>>,
): void => {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (!event.shiftKey || event.key.toLowerCase() !== "s") return;
			if (isTypingTarget(event.target) || hasBlockingDialog(true)) return;
			event.preventDefault();
			setOn((on) => !on);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [setOn]);
};
