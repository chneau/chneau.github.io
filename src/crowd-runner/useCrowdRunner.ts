import {
	type Dispatch,
	type MutableRefObject,
	type RefObject,
	type SetStateAction,
	useEffect,
	useState,
} from "react";
import type { BadgeId } from "./badges";
import { createCrowdRunner } from "./engine";
import { streakBonusFor } from "./meta";
import type {
	BestFlags,
	CrowdRunnerHandle,
	HudState,
	StageResult,
} from "./types";

type MutableNumberRef = { current: number };

export const useCrowdRunner = (
	engineRef: MutableRefObject<CrowdRunnerHandle | null>,
	canvasRef: RefObject<HTMLCanvasElement | null>,
	onHud: (hud: HudState) => void,
	onBadge: (badge: BadgeId) => boolean,
	onMuteToggle: () => void,
	winStreakRef: MutableNumberRef,
	bestStageRef: MutableNumberRef,
	highScoreRef: MutableNumberRef,
	coinsRef: MutableNumberRef,
	setWinStreak: Dispatch<SetStateAction<number>>,
	setNewBest: Dispatch<SetStateAction<BestFlags>>,
	setBestStage: Dispatch<SetStateAction<number>>,
	setHighScore: Dispatch<SetStateAction<number>>,
	setCoins: Dispatch<SetStateAction<number>>,
	onRunStarted: () => void,
	onStageWon: () => void,
	onRunEnd: (result: StageResult) => void,
) => {
	const [engineError, setEngineError] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		let handle: CrowdRunnerHandle;
		try {
			handle = createCrowdRunner(canvas, {
				onHud,
				onBadge,
				onMuteToggle,
				onRunStarted,
				onStageEnd: (result: StageResult) => {
					const reached =
						result.outcome === "won" ? result.stage + 1 : result.stage;
					const newBestStage = reached > bestStageRef.current;
					const newHighScore =
						result.score > highScoreRef.current && result.score > 0;
					if (newBestStage) bestStageRef.current = reached;
					if (newHighScore) highScoreRef.current = result.score;
					const nextStreak =
						result.outcome === "won" ? winStreakRef.current + 1 : 0;
					winStreakRef.current = nextStreak;
					setWinStreak(nextStreak);
					const streakBonus =
						result.outcome === "won" ? streakBonusFor(nextStreak) : 0;
					const baseCoins =
						Number.isFinite(result.coins) && result.coins > 0
							? Math.floor(result.coins)
							: 0;
					const creditedCoins = Math.min(
						Number.MAX_SAFE_INTEGER,
						baseCoins + streakBonus,
					);
					const currentCoins = Number.isFinite(coinsRef.current)
						? Math.max(0, coinsRef.current)
						: 0;
					coinsRef.current = Math.min(
						Number.MAX_SAFE_INTEGER,
						currentCoins + creditedCoins,
					);
					setNewBest({ stage: newBestStage, score: newHighScore });
					setBestStage((previous) => Math.max(previous, reached));
					setHighScore((previous) => Math.max(previous, result.score));
					setCoins((previous) =>
						Math.min(
							Number.MAX_SAFE_INTEGER,
							(Number.isFinite(previous) ? Math.max(0, previous) : 0) +
								creditedCoins,
						),
					);
					if (result.outcome === "won") onStageWon();
					onRunEnd(result);
				},
			});
			setEngineError(false);
		} catch {
			setEngineError(true);
			return;
		}
		engineRef.current = handle;
		return () => {
			engineRef.current = null;
			handle.dispose();
		};
	}, [
		engineRef,
		canvasRef,
		onHud,
		onBadge,
		onMuteToggle,
		winStreakRef,
		bestStageRef,
		highScoreRef,
		coinsRef,
		setWinStreak,
		setNewBest,
		setBestStage,
		setHighScore,
		setCoins,
		onRunStarted,
		onStageWon,
		onRunEnd,
	]);

	return engineError;
};
