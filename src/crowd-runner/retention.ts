import { SKILL_NODES } from "./skill-tree";

export type DailyStreak = {
	lastClaimDate: string;
	streak: number;
};

export type BountyKind = "enemies" | "combo" | "crates" | "stage" | "skill";

export type BountyDef = {
	kind: BountyKind;
	label: string;
	target: number;
	reward: number;
};

export type Bounty = {
	id: string;
	kind: BountyKind;
	label: string;
	target: number;
	progress: number;
	reward: number;
	completed: boolean;
	claimed: boolean;
};

export type BountyDelta = Partial<Record<BountyKind, number>>;

export type BountyAdvanceResult = {
	bounties: Bounty[];
	completed: Bounty[];
	reward: number;
};

export type DailyClaimResult = {
	streak: DailyStreak;
	bonus: number;
	claimed: boolean;
};

export const EMPTY_DAILY_STREAK: DailyStreak = {
	lastClaimDate: "",
	streak: 0,
};

export const utcDateKey = (date = new Date()): string =>
	date.toISOString().slice(0, 10);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const previousDateKey = (today: string): string => {
	const date = new Date(`${today}T00:00:00.000Z`);
	if (Number.isNaN(date.getTime())) return "";
	date.setUTCDate(date.getUTCDate() - 1);
	return date.toISOString().slice(0, 10);
};

export const parseDailyStreak = (raw: string): DailyStreak => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ...EMPTY_DAILY_STREAK };
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return { ...EMPTY_DAILY_STREAK };
	}
	const record = parsed as Record<string, unknown>;
	const lastClaimDate =
		typeof record.lastClaimDate === "string" &&
		DATE_PATTERN.test(record.lastClaimDate)
			? record.lastClaimDate
			: "";
	const rawStreak = record.streak;
	const streak =
		typeof rawStreak === "number" && Number.isFinite(rawStreak)
			? Math.max(0, Math.floor(rawStreak))
			: 0;
	return { lastClaimDate, streak };
};

export const claimDailyStreak = (
	state: DailyStreak,
	today = utcDateKey(),
): DailyClaimResult => {
	const day = DATE_PATTERN.test(today) ? today : utcDateKey();
	const safeStreak = Number.isFinite(state.streak)
		? Math.max(0, Math.floor(state.streak))
		: 0;
	const safeDate = DATE_PATTERN.test(state.lastClaimDate)
		? state.lastClaimDate
		: "";
	if (safeDate === day) {
		return {
			streak: { lastClaimDate: day, streak: Math.max(1, safeStreak) },
			bonus: 0,
			claimed: false,
		};
	}
	const continued = safeDate !== "" && safeDate === previousDateKey(day);
	const nextStreak = continued ? Math.max(1, safeStreak) + 1 : 1;
	const bonus = Math.min(200, 20 + nextStreak * 15);
	return {
		streak: { lastClaimDate: day, streak: nextStreak },
		bonus,
		claimed: true,
	};
};

export const BOUNTY_POOL: readonly BountyDef[] = [
	{
		kind: "enemies",
		label: "Defeat 40 enemies",
		target: 40,
		reward: 60,
	},
	{
		kind: "combo",
		label: "Reach a 20 combo",
		target: 20,
		reward: 50,
	},
	{
		kind: "crates",
		label: "Break 5 crates",
		target: 5,
		reward: 50,
	},
	{
		kind: "stage",
		label: "Clear 1 stage",
		target: 1,
		reward: 80,
	},
	{
		kind: "skill",
		label: "Unlock a skill node",
		target: 1,
		reward: 70,
	},
];

const BOUNTY_BY_KIND = new Map<string, BountyDef>(
	BOUNTY_POOL.map((def) => [def.kind, def]),
);

const makeBounty = (def: BountyDef, id: string): Bounty => ({
	id,
	kind: def.kind,
	label: def.label,
	target: def.target,
	progress: 0,
	reward: def.reward,
	completed: false,
	claimed: false,
});

export const rollBounties = (seed = 1): Bounty[] => {
	const span = Math.max(1, BOUNTY_POOL.length - 2);
	const safeSeed = Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 1;
	const start = safeSeed % span;
	const selected = BOUNTY_POOL.slice(start, start + 3);
	return selected.map((def, slot) =>
		makeBounty(def, `${def.kind}-${start}-${slot}`),
	);
};

export const parseBounties = (raw: string): Bounty[] => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return rollBounties(1);
	}
	if (!Array.isArray(parsed) || parsed.length !== 3) return rollBounties(1);
	const result: Bounty[] = [];
	const seen = new Set<BountyKind>();
	for (const entry of parsed) {
		if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
			return rollBounties(1);
		}
		const record = entry as Record<string, unknown>;
		const kind = record.kind;
		if (typeof kind !== "string") return rollBounties(1);
		const def = BOUNTY_BY_KIND.get(kind);
		if (!def || seen.has(def.kind)) return rollBounties(1);
		seen.add(def.kind);
		const rawProgress = record.progress;
		const progress =
			typeof rawProgress === "number" && Number.isFinite(rawProgress)
				? Math.max(0, Math.min(def.target, Math.floor(rawProgress)))
				: 0;
		const completed = progress >= def.target;
		const id =
			typeof record.id === "string" && record.id.length > 0
				? record.id
				: `${def.kind}-${result.length}`;
		result.push({
			id,
			kind: def.kind,
			label: def.label,
			target: def.target,
			progress,
			reward: def.reward,
			completed,
			claimed: completed,
		});
	}
	return result.length === 3 ? result : rollBounties(1);
};

const deltaForKind = (delta: BountyDelta, kind: BountyKind): number => {
	const raw =
		kind === "enemies"
			? delta.enemies
			: kind === "combo"
				? delta.combo
				: kind === "crates"
					? delta.crates
					: kind === "stage"
						? delta.stage
						: delta.skill;
	return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 0;
};

export const advanceBounties = (
	bounties: readonly Bounty[],
	delta: BountyDelta,
): BountyAdvanceResult => {
	const completed: Bounty[] = [];
	let reward = 0;
	const next = bounties.map((bounty) => {
		if (bounty.completed) return bounty;
		const increment = deltaForKind(delta, bounty.kind);
		const progress =
			bounty.kind === "combo"
				? Math.max(
						bounty.progress,
						Math.max(0, Math.min(bounty.target, Math.floor(increment))),
					)
				: Math.max(0, Math.min(bounty.target, bounty.progress + increment));
		if (progress >= bounty.target) {
			const done: Bounty = {
				...bounty,
				progress: bounty.target,
				completed: true,
				claimed: true,
			};
			completed.push(done);
			reward += bounty.reward;
			return done;
		}
		return { ...bounty, progress };
	});
	return { bounties: next, completed, reward };
};

export const nextGoalHint = (
	coins: number,
	unlockedSkillIds: readonly string[],
	bossHpRatio: number,
): string => {
	const safeRatio = Number.isFinite(bossHpRatio)
		? Math.max(0, Math.min(1, bossHpRatio))
		: 0;
	if (safeRatio > 0 && safeRatio <= 0.35) {
		const percent = Math.max(1, Math.round(safeRatio * 100));
		return `Boss down to ${percent}% HP — so close!`;
	}
	const unlockedSet = new Set(unlockedSkillIds);
	let nextCost = Number.POSITIVE_INFINITY;
	for (const node of SKILL_NODES) {
		if (unlockedSet.has(node.id)) continue;
		if (node.cost <= 0 || node.cost >= nextCost) continue;
		let reachable = true;
		for (const requirement of node.requires) {
			if (!unlockedSet.has(requirement)) {
				reachable = false;
				break;
			}
		}
		if (reachable) nextCost = node.cost;
	}
	if (!Number.isFinite(nextCost)) {
		return "All Passive Nodes unlocked — chase a higher stage!";
	}
	const safeCoins = Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0;
	if (safeCoins >= nextCost) return "Passive Node ready to unlock!";
	const missing = Math.max(1, Math.ceil(nextCost - safeCoins));
	return `${missing} more coins to unlock your next Passive Node`;
};
