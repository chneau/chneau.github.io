export type TrickyCounts = Readonly<Record<string, number>>;
export type TrickyMap = Readonly<Record<string, TrickyCounts>>;

export type TrickyEntry = {
	readonly midi: number;
	readonly count: number;
};

export const EMPTY_TRICKY: TrickyCounts = {};

export const parseTrickyMap = (raw: string): TrickyMap => {
	try {
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		const result: Record<string, TrickyCounts> = {};
		for (const [pieceId, rawCounts] of Object.entries(value)) {
			if (
				!rawCounts ||
				typeof rawCounts !== "object" ||
				Array.isArray(rawCounts)
			) {
				continue;
			}
			const counts: Record<string, number> = {};
			for (const [midi, count] of Object.entries(rawCounts)) {
				if (typeof count === "number" && Number.isFinite(count) && count > 0) {
					counts[midi] = count;
				}
			}
			if (Object.keys(counts).length > 0) result[pieceId] = counts;
		}
		return result;
	} catch {
		return {};
	}
};

export const trickyMidis = (counts: TrickyCounts): ReadonlySet<number> => {
	const midis = new Set<number>();
	for (const [key, count] of Object.entries(counts)) {
		if (count > 0) midis.add(Number(key));
	}
	return midis;
};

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

export const resolveTricky = (
	map: TrickyMap,
	pieceId: string,
	playedMidis: readonly number[],
	fumbled: readonly number[],
): TrickyMap => {
	const current = map[pieceId];
	if (!current) return map;
	const fumbledSet = new Set(fumbled);
	const next: Record<string, number> = { ...current };
	let changed = false;
	for (const midi of new Set(playedMidis)) {
		if (fumbledSet.has(midi)) continue;
		const key = String(midi);
		const count = next[key] ?? 0;
		if (count <= 0) continue;
		if (count <= 1) {
			delete next[key];
		} else {
			next[key] = count - 1;
		}
		changed = true;
	}
	if (!changed) return map;
	if (Object.keys(next).length === 0) {
		return clearTrickyFor(map, pieceId);
	}
	return { ...map, [pieceId]: next };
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
