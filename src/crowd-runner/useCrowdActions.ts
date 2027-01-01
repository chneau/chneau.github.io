import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useCallback } from "react";
import {
	META_MAX_LEVEL,
	type MetaUpgradeId,
	type MetaUpgradeLevels,
	metaUpgradeCost,
} from "./meta";
import type { BestFlags, CrowdRunnerHandle } from "./types";

type CrowdActionOptions = {
	engineRef: MutableRefObject<CrowdRunnerHandle | null>;
	bestStage: number;
	levelsRef: MutableRefObject<MetaUpgradeLevels>;
	coinsRef: MutableRefObject<number>;
	winStreakRef: MutableRefObject<number>;
	bestStageRef: MutableRefObject<number>;
	highScoreRef: MutableRefObject<number>;
	setBestStage: Dispatch<SetStateAction<number>>;
	setHighScore: Dispatch<SetStateAction<number>>;
	setCoins: Dispatch<SetStateAction<number>>;
	setWinStreak: Dispatch<SetStateAction<number>>;
	setNewBest: Dispatch<SetStateAction<BestFlags>>;
	setSquadLevel: Dispatch<SetStateAction<number>>;
	setRateLevel: Dispatch<SetStateAction<number>>;
	setDamageLevel: Dispatch<SetStateAction<number>>;
	resetProgression: () => void;
	resetBadgeProgress: () => void;
	resetRetention: () => void;
};

export const useCrowdActions = ({
	engineRef,
	bestStage,
	levelsRef,
	coinsRef,
	winStreakRef,
	bestStageRef,
	highScoreRef,
	setBestStage,
	setHighScore,
	setCoins,
	setWinStreak,
	setNewBest,
	setSquadLevel,
	setRateLevel,
	setDamageLevel,
	resetProgression,
	resetBadgeProgress,
	resetRetention,
}: CrowdActionOptions) => {
	const startRun = useCallback(() => {
		engineRef.current?.startRun();
	}, [engineRef]);

	const continueRun = useCallback(() => {
		engineRef.current?.startRun(bestStage);
	}, [bestStage, engineRef]);

	const resetProgress = useCallback(() => {
		winStreakRef.current = 0;
		bestStageRef.current = 1;
		highScoreRef.current = 0;
		setNewBest({ stage: false, score: false });
		setBestStage(1);
		setHighScore(0);
		coinsRef.current = 0;
		levelsRef.current = { squad: 0, fireRate: 0, damage: 0 };
		setCoins(0);
		setSquadLevel(0);
		setRateLevel(0);
		setDamageLevel(0);
		setWinStreak(0);
		resetProgression();
		resetBadgeProgress();
		resetRetention();
		engineRef.current?.setUpgrades({ squad: 0, fireRate: 0, damage: 0 });
		engineRef.current?.resetBadges();
	}, [
		bestStageRef,
		coinsRef,
		engineRef,
		highScoreRef,
		levelsRef,
		resetBadgeProgress,
		resetProgression,
		resetRetention,
		setBestStage,
		setCoins,
		setDamageLevel,
		setHighScore,
		setNewBest,
		setRateLevel,
		setSquadLevel,
		setWinStreak,
		winStreakRef,
	]);

	const nextStage = useCallback(() => {
		engineRef.current?.nextStage();
	}, [engineRef]);

	const restartRun = useCallback(() => {
		engineRef.current?.restartRun();
	}, [engineRef]);

	const togglePause = useCallback(() => {
		engineRef.current?.togglePause();
	}, [engineRef]);

	const resumeRun = useCallback(() => {
		engineRef.current?.resume();
	}, [engineRef]);

	const buyUpgrade = useCallback(
		(id: MetaUpgradeId) => {
			const currentLevels = levelsRef.current;
			const level = currentLevels[id];
			if (!Number.isFinite(level) || level >= META_MAX_LEVEL) return;
			const cost = metaUpgradeCost(id, level);
			const currentCoins = coinsRef.current;
			if (!Number.isFinite(currentCoins) || currentCoins < cost) return;
			const nextLevel = Math.min(META_MAX_LEVEL, level + 1);
			const nextCoins = Math.max(0, currentCoins - cost);
			const nextLevels: MetaUpgradeLevels = {
				squad: id === "squad" ? nextLevel : currentLevels.squad,
				fireRate: id === "fireRate" ? nextLevel : currentLevels.fireRate,
				damage: id === "damage" ? nextLevel : currentLevels.damage,
			};
			coinsRef.current = nextCoins;
			levelsRef.current = nextLevels;
			setCoins(nextCoins);
			if (id === "squad") setSquadLevel(nextLevel);
			else if (id === "fireRate") setRateLevel(nextLevel);
			else setDamageLevel(nextLevel);
			engineRef.current?.setUpgrades(nextLevels);
		},
		[
			coinsRef,
			engineRef,
			levelsRef,
			setCoins,
			setDamageLevel,
			setRateLevel,
			setSquadLevel,
		],
	);

	return {
		startRun,
		continueRun,
		resetProgress,
		nextStage,
		restartRun,
		togglePause,
		resumeRun,
		buyUpgrade,
	};
};
