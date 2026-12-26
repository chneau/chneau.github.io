import { useEffect } from "react";
import type { PracticeMode } from "./practice-engine";
import { isTypingTarget } from "./typing-target";

type PracticeShortcutsOptions = {
	readonly tab: string;
	readonly speed: number;
	readonly speeds: readonly number[];
	readonly onMode: (mode: PracticeMode) => void;
	readonly onSpeed: (speed: number) => void;
	readonly onResetLoop: () => void;
};

export const usePracticeShortcuts = ({
	tab,
	speed,
	speeds,
	onMode,
	onSpeed,
	onResetLoop,
}: PracticeShortcutsOptions): void => {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (tab !== "practice") return;
			if (isTypingTarget(event.target)) return;
			if (
				document.querySelector(
					"dialog[open]:not(.pt-overlay__card), [role='dialog']",
				)
			)
				return;
			if (event.key === "1" || event.key === "2" || event.key === "3") {
				event.preventDefault();
				onResetLoop();
				onMode(
					event.key === "1" ? "wait" : event.key === "2" ? "follow" : "tempo",
				);
				return;
			}
			const slower = event.key === "-" || event.key === "_";
			const faster = event.key === "=" || event.key === "+";
			if (!slower && !faster) return;
			const index = speeds.indexOf(speed);
			const delta = faster ? 1 : -1;
			const next =
				speeds[Math.min(speeds.length - 1, Math.max(0, index + delta))];
			if (next === undefined || next === speed) return;
			event.preventDefault();
			onResetLoop();
			onSpeed(next);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [tab, speed, speeds, onMode, onSpeed, onResetLoop]);
};
