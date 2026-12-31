export type GamePhase = "ready" | "playing" | "won" | "lost";

export type WeaponTier = 0 | 1 | 2 | 3;

export const WEAPON_TIER_NAMES: readonly string[] = [
	"Single",
	"Twin Parallel",
	"Triple Spread",
	"Heavy Burst",
];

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
	combo: number;
	comboMultiplier: number;
	comboRatio: number;
	fever: number;
	overdrive: boolean;
	weaponTier: WeaponTier;
	stageProgress: number;
	biome: string;
};

export type StageResult = {
	outcome: "won" | "lost";
	stage: number;
	score: number;
};

export type CrowdRunnerOptions = {
	onHud: (hud: HudState) => void;
	onStageEnd: (result: StageResult) => void;
	onMuteToggle: () => void;
};

export type CrowdRunnerHandle = {
	startRun: () => void;
	nextStage: () => void;
	restartRun: () => void;
	setMuted: (muted: boolean) => void;
	dispose: () => void;
};

export const INITIAL_HUD: HudState = {
	phase: "ready",
	stage: 1,
	score: 0,
	squad: 12,
	fireRate: 3.5,
	damage: 1,
	bossHp: 0,
	bossMaxHp: 0,
	bossActive: false,
	hurtId: 0,
	toast: "",
	toastId: 0,
	combo: 0,
	comboMultiplier: 1,
	comboRatio: 0,
	fever: 0,
	overdrive: false,
	weaponTier: 0,
	stageProgress: 0,
	biome: "Sunny Meadow",
};
