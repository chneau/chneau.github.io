import type { MutableRefObject } from "react";
import { useEffect } from "react";
import type { MetaUpgradeLevels } from "./meta";
import type { SkillBonuses } from "./skill-tree";
import type { CrowdRunnerHandle } from "./types";

export const useCrowdEngineSync = (
	engineRef: MutableRefObject<CrowdRunnerHandle | null>,
	muted: boolean,
	badgeTotal: number,
	winStreak: number,
	bestStage: number,
	highScore: number,
	coins: number,
	squadLevel: number,
	rateLevel: number,
	damageLevel: number,
	skillBonuses: SkillBonuses,
	winStreakRef: MutableRefObject<number>,
	bestStageRef: MutableRefObject<number>,
	highScoreRef: MutableRefObject<number>,
	coinsRef: MutableRefObject<number>,
	levelsRef: MutableRefObject<MetaUpgradeLevels>,
) => {
	useEffect(() => {
		engineRef.current?.setMuted(muted);
	}, [engineRef, muted]);

	useEffect(() => {
		if (badgeTotal === 0) engineRef.current?.resetBadges();
	}, [badgeTotal, engineRef]);

	useEffect(() => {
		winStreakRef.current = winStreak;
	}, [winStreak, winStreakRef]);

	useEffect(() => {
		bestStageRef.current = bestStage;
	}, [bestStage, bestStageRef]);

	useEffect(() => {
		highScoreRef.current = highScore;
	}, [highScore, highScoreRef]);

	useEffect(() => {
		coinsRef.current = coins;
	}, [coins, coinsRef]);

	useEffect(() => {
		levelsRef.current = {
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		};
	}, [squadLevel, rateLevel, damageLevel, levelsRef]);

	useEffect(() => {
		engineRef.current?.setUpgrades({
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		});
	}, [engineRef, squadLevel, rateLevel, damageLevel]);

	useEffect(() => {
		engineRef.current?.setSkillBonuses(skillBonuses);
	}, [engineRef, skillBonuses]);
};
