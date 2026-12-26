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

export const focusNotes = (
	candidates: readonly number[],
	counts: TrickyCounts,
): readonly number[] =>
	candidates
		.filter((midi) => (counts[String(midi)] ?? 0) > 0)
		.sort(
			(left, right) =>
				(counts[String(right)] ?? 0) - (counts[String(left)] ?? 0),
		);

export const pickTrickyPattern = (
	melody: readonly number[],
	length: number,
	counts: TrickyCounts,
	excluded: readonly number[] | null,
): readonly number[] => {
	if (melody.length <= length) return melody.slice();
	const excludedKey = excluded ? excluded.join(",") : null;
	const windows: Array<{
		readonly start: number;
		readonly weight: number;
	}> = [];
	let total = 0;
	for (let start = 0; start <= melody.length - length; start++) {
		const window = melody.slice(start, start + length);
		if (excludedKey !== null && window.join(",") === excludedKey) continue;
		const weight =
			1 + window.reduce((sum, midi) => sum + (counts[String(midi)] ?? 0), 0);
		windows.push({ start, weight });
		total += weight;
	}
	const lastWindow = windows[windows.length - 1];
	if (!lastWindow) return melody.slice(0, length);
	let roll = Math.random() * total;
	for (const entry of windows) {
		roll -= entry.weight;
		if (roll < 0) {
			return melody.slice(entry.start, entry.start + length);
		}
	}
	return melody.slice(lastWindow.start, lastWindow.start + length);
};

export const pickPracticeNote = (
	candidates: readonly number[],
	counts: TrickyCounts,
): number | undefined => {
	if (candidates.length === 0) return undefined;
	const weights = candidates.map((midi) => 1 + (counts[String(midi)] ?? 0) * 2);
	const total = weights.reduce((sum, weight) => sum + weight, 0);
	let roll = Math.random() * total;
	for (let index = 0; index < candidates.length; index++) {
		roll -= weights[index] ?? 0;
		if (roll < 0) return candidates[index];
	}
	return candidates[candidates.length - 1];
};
