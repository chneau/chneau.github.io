export type RunPerkId =
	| "reinforcements"
	| "rapid-coil"
	| "heavy-slugs"
	| "crit-surge"
	| "vampire-rounds"
	| "coin-fever"
	| "shield-charge"
	| "overdrive-fuel"
	| "explosive-kills";

export type RunPerk = {
	id: RunPerkId;
	label: string;
	description: string;
};

export const RUN_PERKS: readonly RunPerk[] = [
	{
		id: "reinforcements",
		label: "Reinforcements",
		description: "+8 squad this run.",
	},
	{
		id: "rapid-coil",
		label: "Rapid Coil",
		description: "+18% fire rate this run.",
	},
	{
		id: "heavy-slugs",
		label: "Heavy Slugs",
		description: "+22% damage this run.",
	},
	{
		id: "crit-surge",
		label: "Crit Surge",
		description: "+15% crit chance this run.",
	},
	{
		id: "vampire-rounds",
		label: "Vampire Rounds",
		description: "Heal 1 squad every 18 kills this run.",
	},
	{
		id: "coin-fever",
		label: "Coin Fever",
		description: "+30% coins this run.",
	},
	{
		id: "shield-charge",
		label: "Shield Charge",
		description: "Start stages with a shield this run.",
	},
	{
		id: "overdrive-fuel",
		label: "Overdrive Fuel",
		description: "+35% Overdrive duration this run.",
	},
	{
		id: "explosive-kills",
		label: "Explosive Kills",
		description: "Defeated enemies blast nearby foes.",
	},
];

export const PERK_BY_ID: Record<RunPerkId, RunPerk> = Object.fromEntries(
	RUN_PERKS.map((perk) => [perk.id, perk]),
) as Record<RunPerkId, RunPerk>;

export const rollPerkChoices = (
	count: number,
	active: readonly RunPerkId[],
): RunPerk[] => {
	const wanted = Number.isFinite(count)
		? Math.max(0, Math.min(3, Math.floor(count)))
		: 0;
	const activeSet = new Set(active);
	const pool = RUN_PERKS.filter((perk) => !activeSet.has(perk.id));
	const choices: RunPerk[] = [];
	while (choices.length < wanted && pool.length > 0) {
		const index = Math.floor(Math.random() * pool.length);
		const picked = pool.splice(index, 1)[0];
		if (picked) choices.push(picked);
	}
	return choices;
};
