import type { BadgeId } from "./badges";
import {
	META_BASE_DAMAGE,
	META_BASE_FIRE_RATE,
	META_BASE_SQUAD,
	type MetaUpgradeLevels,
} from "./meta";
import type { RunPerkId } from "./perks";
import type { SkillBonuses } from "./skill-tree";

export type GamePhase = "ready" | "playing" | "paused" | "won" | "lost";

export type BestFlags = {
	stage: boolean;
	score: boolean;
};

export type WeaponTier = 0 | 1 | 2 | 3;

export const WEAPON_TIER_NAMES = [
	"Recruit",
	"Trooper",
	"Vanguard",
	"Elite",
] as const;

export const SHIELD_DURATION = 10;
export const RAPID_FIRE_DURATION = 5;
export const MAGNET_DURATION = 6;
export const OVERDRIVE_DURATION = 6;

export type HudState = {
	phase: GamePhase;
	stage: number;
	score: number;
	squad: number;
	fireRate: number;
	damage: number;
	bossHp: number;
	bossMaxHp: number;
	bossActive: boolean;
	hurtId: number;
	toast: string;
	toastId: number;
	stageBanner: string;
	stageBannerId: number;
	combo: number;
	comboMultiplier: number;
	comboRatio: number;
	fever: number;
	overdrive: boolean;
	weaponTier: WeaponTier;
	stageProgress: number;
	biome: string;
	pendingCoins: number;
	enemiesDefeated: number;
	cratesBroken: number;
	peakCombo: number;
	peakComboMultiplier: number;
	runCoinsEarned: number;
	shield: number;
	rapidFire: number;
	magnet: number;
};

export type StageResult = {
	outcome: "won" | "lost";
	stage: number;
	score: number;
	coins: number;
	enemiesDefeated: number;
	cratesBroken: number;
	peakCombo: number;
};

export type CrowdRunnerOptions = {
	onHud: (hud: HudState) => void;
	onStageEnd: (result: StageResult) => void;
	onMuteToggle: () => void;
	onBadge: (badge: BadgeId) => boolean;
	onRunStarted: () => void;
};

export type CrowdRunnerHandle = {
	startRun: (startStage?: number) => void;
	nextStage: () => void;
	restartRun: () => void;
	resume: () => void;
	togglePause: () => void;
	setMuted: (muted: boolean) => void;
	setUpgrades: (upgrades: MetaUpgradeLevels) => void;
	setSkillBonuses: (bonuses: SkillBonuses) => void;
	applyPerk: (id: RunPerkId) => void;
	resetBadges: () => void;
	dispose: () => void;
};

export const INITIAL_HUD: HudState = {
	phase: "ready",
	stage: 1,
	score: 0,
	squad: META_BASE_SQUAD,
	fireRate: META_BASE_FIRE_RATE,
	damage: META_BASE_DAMAGE,
	bossHp: 0,
	bossMaxHp: 0,
	bossActive: false,
	hurtId: 0,
	toast: "",
	toastId: 0,
	stageBanner: "",
	stageBannerId: 0,
	combo: 0,
	comboMultiplier: 1,
	comboRatio: 0,
	fever: 0,
	overdrive: false,
	weaponTier: 0,
	stageProgress: 0,
	biome: "Sunny Meadow",
	pendingCoins: 0,
	enemiesDefeated: 0,
	cratesBroken: 0,
	peakCombo: 0,
	peakComboMultiplier: 1,
	runCoinsEarned: 0,
	shield: 0,
	rapidFire: 0,
	magnet: 0,
};
