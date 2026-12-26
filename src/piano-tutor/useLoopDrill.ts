import { useCallback, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import type { PracticeResult } from "./practice-engine";

export type LoopDrill = {
	readonly enabled: boolean;
	readonly speed: number;
	readonly autoRunToken: number;
	readonly toggle: () => void;
	readonly reset: () => void;
	readonly handlePass: (result: PracticeResult) => void;
};

export const useLoopDrill = (baseSpeed: number): LoopDrill => {
	const [enabled, setEnabled] = usePersistentState<boolean>(
		"piano-tutor:loop-drill",
		false,
	);
	const [drillSpeed, setDrillSpeed] = useState<number | null>(null);
	const [autoRunToken, setAutoRunToken] = useState(0);
	const speed = enabled ? (drillSpeed ?? baseSpeed) : baseSpeed;
	const toggle = useCallback(() => {
		setDrillSpeed(null);
		setEnabled((on) => !on);
	}, [setEnabled]);
	const reset = useCallback(() => {
		setDrillSpeed(null);
	}, []);
	const handlePass = useCallback(
		(result: PracticeResult) => {
			if (!enabled || result.runKind !== "practice") return;
			const clean =
				result.accuracy === 100 && result.wrong === 0 && result.misses === 0;
			if (!clean) return;
			const base = drillSpeed ?? baseSpeed;
			const next = Math.min(2, Math.round(base * 105) / 100);
			if (next <= base) return;
			setDrillSpeed(next);
			setAutoRunToken((count) => count + 1);
		},
		[enabled, drillSpeed, baseSpeed],
	);
	return { enabled, speed, autoRunToken, toggle, reset, handlePass };
};
