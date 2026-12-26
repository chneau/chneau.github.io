export type TrickyCounts = Readonly<Record<string, number>>;
export type TrickyMap = Readonly<Record<string, TrickyCounts>>;

export type TrickyEntry = {
	readonly midi: number;
	readonly count: number;
};

export const EMPTY_TRICKY: TrickyCounts = {};

export const recordTricky = (
	map: TrickyMap,
	pieceId: string,
	midis: readonly number[],
): TrickyMap => {
	if (midis.length === 0) return map;
	const current: Record<string, number> = { ...(map[pieceId] ?? {}) };
	for (const midi of midis) {
		const key = String(midi);
		current[key] = (current[key] ?? 0) + 1;
	}
	return { ...map, [pieceId]: current };
};

export const clearTrickyFor = (map: TrickyMap, pieceId: string): TrickyMap => {
	if (!(pieceId in map)) return map;
	const next: Record<string, TrickyCounts> = { ...map };
	delete next[pieceId];
	return next;
};

export const topTricky = (
	counts: TrickyCounts,
	limit: number,
): readonly TrickyEntry[] =>
	Object.entries(counts)
		.map(([key, count]) => ({ midi: Number(key), count }))
		.filter((entry) => Number.isFinite(entry.midi) && entry.count > 0)
		.sort((left, right) => right.count - left.count || left.midi - right.midi)
		.slice(0, limit);
