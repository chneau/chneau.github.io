import { useEffect } from "react";

type SectionShortcutOptions = {
	readonly enabled: boolean;
	readonly keys: readonly string[];
	readonly activeKey: string;
	readonly onSelect: (key: string) => void;
};

const isTypingTarget = (target: EventTarget | null): boolean => {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select") !== null;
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
			if (document.querySelector("dialog[open], [role='dialog']")) return;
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
