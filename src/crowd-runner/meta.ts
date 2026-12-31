export type MetaUpgradeId = "squad" | "fireRate" | "damage";

export type MetaUpgradeLevels = {
	squad: number;
	fireRate: number;
	damage: number;
};

type MetaUpgradeDef = {
	id: MetaUpgradeId;
	label: string;
	gain: string;
	baseCost: number;
};

export const META_MAX_LEVEL = 8;
const META_COST_GROWTH = 1.65;
export const META_BASE_SQUAD = 12;
export const META_BASE_FIRE_RATE = 3.5;
export const META_BASE_DAMAGE = 1;
export const META_SQUAD_STEP = 3;
export const META_FIRE_RATE_STEP = 0.3;
export const META_DAMAGE_STEP = 0.15;

const SQUAD_UPGRADE: MetaUpgradeDef = {
	id: "squad",
	label: "Start squad",
	gain: `+${META_SQUAD_STEP} squad`,
	baseCost: 70,
};

const FIRE_RATE_UPGRADE: MetaUpgradeDef = {
	id: "fireRate",
	label: "Base fire rate",
	gain: `+${META_FIRE_RATE_STEP} /s`,
	baseCost: 90,
};

const DAMAGE_UPGRADE: MetaUpgradeDef = {
	id: "damage",
	label: "Base damage",
	gain: `+${META_DAMAGE_STEP}`,
	baseCost: 90,
};

export const META_UPGRADES: readonly MetaUpgradeDef[] = [
	SQUAD_UPGRADE,
	FIRE_RATE_UPGRADE,
	DAMAGE_UPGRADE,
];

const META_BY_ID: Record<MetaUpgradeId, MetaUpgradeDef> = {
	squad: SQUAD_UPGRADE,
	fireRate: FIRE_RATE_UPGRADE,
	damage: DAMAGE_UPGRADE,
};

const clampLevel = (level: number): number => {
	if (!Number.isFinite(level)) return 0;
	return Math.max(0, Math.min(META_MAX_LEVEL, Math.floor(level)));
};

export const metaUpgradeCost = (id: MetaUpgradeId, level: number): number =>
	Math.round(META_BY_ID[id].baseCost * META_COST_GROWTH ** clampLevel(level));

export const metaStartSquad = (levels: MetaUpgradeLevels): number =>
	META_BASE_SQUAD + clampLevel(levels.squad) * META_SQUAD_STEP;

export const metaStartFireRate = (levels: MetaUpgradeLevels): number =>
	Math.round(
		(META_BASE_FIRE_RATE + clampLevel(levels.fireRate) * META_FIRE_RATE_STEP) *
			100,
	) / 100;

export const metaStartDamage = (levels: MetaUpgradeLevels): number =>
	Math.round(
		(META_BASE_DAMAGE + clampLevel(levels.damage) * META_DAMAGE_STEP) * 100,
	) / 100;

export const streakBonusFor = (streak: number): number => {
	if (!Number.isFinite(streak) || streak < 2) return 0;
	return Math.min(streak - 1, 5) * 5;
};
