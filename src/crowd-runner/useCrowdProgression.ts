import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { type RunPerk, type RunPerkId, rollPerkChoices } from "./perks";
import {
	canUnlockSkillNode,
	computeSkillBonuses,
	parseUnlockedSkillNodes,
	SKILL_BY_ID,
	SKILL_NODES,
	totalSkillCost,
} from "./skill-tree";
import type { CrowdRunnerHandle } from "./types";

const DEFAULT_SKILLS: string[] = ["origin"];

const SKILL_OPTIONS = {
	deserialize: (raw: string) => parseUnlockedSkillNodes(raw),
	serialize: (value: string[]) => JSON.stringify(value),
};

export const useCrowdProgression = (
	engineRef: MutableRefObject<CrowdRunnerHandle | null>,
	coinsRef: MutableRefObject<number>,
	setCoins: Dispatch<SetStateAction<number>>,
	onSkillUnlocked: () => void,
) => {
	const [unlockedSkills, setUnlockedSkills] = usePersistentState<string[]>(
		"crowd-runner:skill-tree",
		DEFAULT_SKILLS,
		SKILL_OPTIONS,
	);
	const [treeOpen, setTreeOpen] = useState(false);
	const [activePerks, setActivePerks] = useState<RunPerkId[]>([]);
	const activePerksRef = useRef<RunPerkId[]>([]);
	const [perkChoices, setPerkChoices] = useState<RunPerk[]>([]);
	const skillBonuses = useMemo(
		() => computeSkillBonuses(unlockedSkills),
		[unlockedSkills],
	);

	const openTree = useCallback(() => {
		setTreeOpen(true);
	}, []);

	const closeTree = useCallback(() => {
		setTreeOpen(false);
	}, []);

	const unlockSkill = useCallback(
		(id: string) => {
			const node = SKILL_BY_ID[id];
			if (!node) return;
			if (!canUnlockSkillNode(id, unlockedSkills)) return;
			const currentCoins = Number.isFinite(coinsRef.current)
				? Math.max(0, coinsRef.current)
				: 0;
			if (currentCoins < node.cost) return;
			const nextCoins = Math.min(
				Number.MAX_SAFE_INTEGER,
				currentCoins - node.cost,
			);
			coinsRef.current = nextCoins;
			setCoins(nextCoins);
			setUnlockedSkills([...unlockedSkills, id]);
			onSkillUnlocked();
		},
		[coinsRef, onSkillUnlocked, setCoins, setUnlockedSkills, unlockedSkills],
	);

	const respecSkills = useCallback(() => {
		const refund = totalSkillCost(unlockedSkills);
		if (refund > 0) {
			const currentCoins = Number.isFinite(coinsRef.current)
				? Math.max(0, coinsRef.current)
				: 0;
			const nextCoins = Math.min(
				Number.MAX_SAFE_INTEGER,
				currentCoins + refund,
			);
			coinsRef.current = nextCoins;
			setCoins(nextCoins);
		}
		setUnlockedSkills(["origin"]);
	}, [coinsRef, setCoins, setUnlockedSkills, unlockedSkills]);

	const resetRunPerks = useCallback(() => {
		activePerksRef.current = [];
		setActivePerks([]);
		setPerkChoices([]);
	}, []);

	const beginPerkDraft = useCallback(() => {
		setPerkChoices(rollPerkChoices(3, activePerksRef.current));
	}, []);

	const pickPerk = useCallback(
		(id: RunPerkId) => {
			engineRef.current?.applyPerk(id);
			if (!activePerksRef.current.includes(id)) {
				const next = [...activePerksRef.current, id];
				activePerksRef.current = next;
				setActivePerks(next);
			}
			setPerkChoices([]);
			engineRef.current?.nextStage();
		},
		[engineRef],
	);

	const resetProgression = useCallback(() => {
		setUnlockedSkills(["origin"]);
		activePerksRef.current = [];
		setActivePerks([]);
		setPerkChoices([]);
		setTreeOpen(false);
	}, [setUnlockedSkills]);

	return {
		unlockedSkills,
		treeUnlocked: unlockedSkills.length,
		treeTotal: SKILL_NODES.length,
		treeOpen,
		activePerks,
		perkChoices,
		skillBonuses,
		openTree,
		closeTree,
		unlockSkill,
		respecSkills,
		resetProgression,
		resetRunPerks,
		beginPerkDraft,
		pickPerk,
	};
};
