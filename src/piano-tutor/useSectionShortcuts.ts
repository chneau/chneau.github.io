import { useEffect } from "react";
import { isTypingTarget } from "./typing-target";

type SectionShortcutOptions = {
	readonly enabled: boolean;
	readonly keys: readonly string[];
	readonly activeKey: string;
	readonly onSelect: (key: string) => void;
};

export const useSectionShortcuts = ({
	enabled,
	keys,
	activeKey,
	onSelect,
}: SectionShortcutOptions): void => {
	useEffect(() => {
		if (!enabled) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (event.key !== "[" && event.key !== "]") return;
			if (isTypingTarget(event.target)) return;
			if (
				document.querySelector(
					"dialog[open]:not(.pt-overlay__card), [role='dialog']",
				)
			)
				return;
			const index = keys.indexOf(activeKey);
			const next =
				index < 0 ? undefined : keys[event.key === "]" ? index + 1 : index - 1];
			if (next === undefined) return;
			event.preventDefault();
			onSelect(next);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [enabled, keys, activeKey, onSelect]);
};
