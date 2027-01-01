export type SkillNodeTier = "start" | "minor" | "notable" | "keystone";

export type SkillBranch = "squad" | "ballistics" | "fortune";

export type SkillBonuses = {
	startSquad: number;
	startSquadMult: number;
	fireRateMult: number;
	damageMult: number;
	critChance: number;
	coinMult: number;
	comboWindowMult: number;
	overdriveDurationMult: number;
	startShield: boolean;
};

export type SkillNode = {
	id: string;
	label: string;
	description: string;
	tier: SkillNodeTier;
	branch: SkillBranch | "core";
	x: number;
	y: number;
	cost: number;
	requires: readonly string[];
	bonuses: Partial<SkillBonuses>;
};

export const DEFAULT_SKILL_BONUSES: SkillBonuses = {
	startSquad: 0,
	startSquadMult: 1,
	fireRateMult: 1,
	damageMult: 1,
	critChance: 0,
	coinMult: 1,
	comboWindowMult: 1,
	overdriveDurationMult: 1,
	startShield: false,
};

export const SKILL_NODES: readonly SkillNode[] = [
	{
		id: "origin",
		label: "Origin",
		description: "Where every squad begins.",
		tier: "start",
		branch: "core",
		x: 0,
		y: 0,
		cost: 0,
		requires: [],
		bonuses: {},
	},
	{
		id: "squad-body",
		label: "Body Drill",
		description: "+2 start squad.",
		tier: "minor",
		branch: "squad",
		x: -78,
		y: -68,
		cost: 25,
		requires: ["origin"],
		bonuses: { startSquad: 2 },
	},
	{
		id: "squad-tempo",
		label: "Tempo Drills",
		description: "+4% fire rate.",
		tier: "minor",
		branch: "squad",
		x: -138,
		y: -126,
		cost: 25,
		requires: ["squad-body"],
		bonuses: { fireRateMult: 1.04 },
	},
	{
		id: "squad-bulwark",
		label: "Bulwark",
		description: "+6 start squad.",
		tier: "notable",
		branch: "squad",
		x: -202,
		y: -168,
		cost: 60,
		requires: ["squad-tempo"],
		bonuses: { startSquad: 6 },
	},
	{
		id: "squad-relay",
		label: "Field Relay",
		description: "+6% Overdrive duration.",
		tier: "minor",
		branch: "squad",
		x: -262,
		y: -92,
		cost: 25,
		requires: ["squad-bulwark"],
		bonuses: { overdriveDurationMult: 1.06 },
	},
	{
		id: "squad-swarm",
		label: "Swarm Pact",
		description: "+8 start squad, -12% damage.",
		tier: "keystone",
		branch: "squad",
		x: -312,
		y: -176,
		cost: 120,
		requires: ["squad-relay"],
		bonuses: { startSquad: 8, damageMult: 0.88 },
	},
	{
		id: "squad-banner",
		label: "Rallying Banner",
		description: "+15% start squad.",
		tier: "notable",
		branch: "squad",
		x: -222,
		y: -254,
		cost: 60,
		requires: ["squad-bulwark", "ballistics-core"],
		bonuses: { startSquadMult: 1.15 },
	},
	{
		id: "squad-vanguard",
		label: "Vanguard Line",
		description: "+5% fire rate.",
		tier: "minor",
		branch: "squad",
		x: -146,
		y: -238,
		cost: 25,
		requires: ["squad-banner"],
		bonuses: { fireRateMult: 1.05 },
	},
	{
		id: "ballistics-core",
		label: "Core Ballistics",
		description: "+5% damage.",
		tier: "minor",
		branch: "ballistics",
		x: 0,
		y: -74,
		cost: 25,
		requires: ["origin"],
		bonuses: { damageMult: 1.05 },
	},
	{
		id: "ballistics-cadence",
		label: "Cadence",
		description: "+5% fire rate.",
		tier: "minor",
		branch: "ballistics",
		x: -54,
		y: -140,
		cost: 25,
		requires: ["ballistics-core"],
		bonuses: { fireRateMult: 1.05 },
	},
	{
		id: "ballistics-eye",
		label: "Steady Eye",
		description: "+6% crit chance.",
		tier: "notable",
		branch: "ballistics",
		x: 38,
		y: -150,
		cost: 60,
		requires: ["ballistics-cadence"],
		bonuses: { critChance: 0.06 },
	},
	{
		id: "ballistics-focus",
		label: "Focus Fire",
		description: "+3% crit chance.",
		tier: "minor",
		branch: "ballistics",
		x: 92,
		y: -212,
		cost: 25,
		requires: ["ballistics-eye"],
		bonuses: { critChance: 0.03 },
	},
	{
		id: "ballistics-glass",
		label: "Glass Cannon",
		description: "+35% damage, -20% start squad.",
		tier: "keystone",
		branch: "ballistics",
		x: -12,
		y: -252,
		cost: 120,
		requires: ["ballistics-focus"],
		bonuses: { damageMult: 1.35, startSquadMult: 0.8 },
	},
	{
		id: "ballistics-storm",
		label: "Storm Volley",
		description: "+12% fire rate, +6% damage.",
		tier: "notable",
		branch: "ballistics",
		x: 58,
		y: -304,
		cost: 60,
		requires: ["ballistics-focus"],
		bonuses: { fireRateMult: 1.12, damageMult: 1.06 },
	},
	{
		id: "ballistics-siege",
		label: "Siege Rounds",
		description: "+6% damage.",
		tier: "minor",
		branch: "ballistics",
		x: -76,
		y: -322,
		cost: 25,
		requires: ["ballistics-storm"],
		bonuses: { damageMult: 1.06 },
	},
	{
		id: "fortune-ledger",
		label: "Field Ledger",
		description: "+10% coins.",
		tier: "minor",
		branch: "fortune",
		x: 80,
		y: -68,
		cost: 25,
		requires: ["origin"],
		bonuses: { coinMult: 1.1 },
	},
	{
		id: "fortune-rhythm",
		label: "Rhythm",
		description: "+8% combo window.",
		tier: "minor",
		branch: "fortune",
		x: 140,
		y: -124,
		cost: 25,
		requires: ["fortune-ledger"],
		bonuses: { comboWindowMult: 1.08 },
	},
	{
		id: "fortune-pulse",
		label: "Overclocked Pulse",
		description: "+12% Overdrive duration.",
		tier: "notable",
		branch: "fortune",
		x: 210,
		y: -180,
		cost: 60,
		requires: ["fortune-rhythm"],
		bonuses: { overdriveDurationMult: 1.12 },
	},
	{
		id: "fortune-tithe",
		label: "Tithe",
		description: "+12% coins.",
		tier: "minor",
		branch: "fortune",
		x: 258,
		y: -98,
		cost: 25,
		requires: ["fortune-pulse"],
		bonuses: { coinMult: 1.12 },
	},
	{
		id: "fortune-core",
		label: "Overclocked Core",
		description: "+30% Overdrive duration, -15% combo window.",
		tier: "keystone",
		branch: "fortune",
		x: 306,
		y: -172,
		cost: 120,
		requires: ["fortune-tithe"],
		bonuses: { overdriveDurationMult: 1.3, comboWindowMult: 0.85 },
	},
	{
		id: "fortune-legend",
		label: "Legend of the Lane",
		description: "+15% coins, +3% crit chance.",
		tier: "notable",
		branch: "fortune",
		x: 206,
		y: -252,
		cost: 60,
		requires: ["fortune-pulse", "ballistics-eye"],
		bonuses: { coinMult: 1.15, critChance: 0.03 },
	},
];

export const SKILL_BY_ID: Record<string, SkillNode> = Object.fromEntries(
	SKILL_NODES.map((node) => [node.id, node]),
);

const SKILL_IDS = new Set(SKILL_NODES.map((node) => node.id));

export const canUnlockSkillNode = (
	id: string,
	unlocked: readonly string[],
): boolean => {
	const node = SKILL_BY_ID[id];
	if (!node) return false;
	const unlockedSet = new Set(unlocked);
	if (unlockedSet.has(id)) return false;
	for (const requirement of node.requires) {
		if (!unlockedSet.has(requirement)) return false;
	}
	return true;
};

export const computeSkillBonuses = (
	unlocked: readonly string[],
): SkillBonuses => {
	const bonuses: SkillBonuses = { ...DEFAULT_SKILL_BONUSES };
	const unlockedSet = new Set(unlocked);
	for (const node of SKILL_NODES) {
		if (!unlockedSet.has(node.id)) continue;
		const effect = node.bonuses;
		if (effect.startSquad) bonuses.startSquad += effect.startSquad;
		if (effect.startSquadMult) bonuses.startSquadMult *= effect.startSquadMult;
		if (effect.fireRateMult) bonuses.fireRateMult *= effect.fireRateMult;
		if (effect.damageMult) bonuses.damageMult *= effect.damageMult;
		if (effect.critChance) bonuses.critChance += effect.critChance;
		if (effect.coinMult) bonuses.coinMult *= effect.coinMult;
		if (effect.comboWindowMult) {
			bonuses.comboWindowMult *= effect.comboWindowMult;
		}
		if (effect.overdriveDurationMult) {
			bonuses.overdriveDurationMult *= effect.overdriveDurationMult;
		}
		if (effect.startShield) bonuses.startShield = true;
	}
	return bonuses;
};

export const parseUnlockedSkillNodes = (raw: string): string[] => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return ["origin"];
	}
	if (!Array.isArray(parsed)) return ["origin"];
	const result: string[] = ["origin"];
	const seen = new Set<string>(result);
	for (const value of parsed) {
		if (typeof value !== "string") continue;
		if (!SKILL_IDS.has(value)) continue;
		if (seen.has(value)) continue;
		seen.add(value);
		result.push(value);
	}
	return result;
};

export const totalSkillCost = (unlocked: readonly string[]): number => {
	let cost = 0;
	const unlockedSet = new Set(unlocked);
	for (const node of SKILL_NODES) {
		if (unlockedSet.has(node.id)) cost += node.cost;
	}
	return cost;
};
