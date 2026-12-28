import type { HandMode } from "./pieces";

export type PracticeRun = {
	readonly at: number;
	readonly pieceId: string;
	readonly rangeKey: string;
	readonly accuracy: number;
	readonly hand?: HandMode;
};

export type PracticeLog = readonly PracticeRun[];

export type DayDot = {
	readonly key: string;
	readonly label: string;
	readonly practiced: boolean;
	readonly isToday: boolean;
};

export const EMPTY_LOG: PracticeLog = [];
export const MAX_LOGGED_RUNS = 300;
export const DAILY_GOAL_RUNS = 3;
const DAY_LETTERS = "SMTWTFS";

export type DailyGoalProgress = {
	readonly runs: number;
	readonly goal: number;
	readonly percent: number;
	readonly met: boolean;
};

const parseRun = (value: unknown): PracticeRun | null => {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const run = value as Record<string, unknown>;
	if (
		typeof run.at !== "number" ||
		!Number.isFinite(run.at) ||
		typeof run.pieceId !== "string" ||
		typeof run.rangeKey !== "string" ||
		typeof run.accuracy !== "number" ||
		!Number.isFinite(run.accuracy)
	) {
		return null;
	}
	const hand = run.hand;
	if (
		hand !== undefined &&
		hand !== "both" &&
		hand !== "left" &&
		hand !== "right"
	) {
		return null;
	}
	return {
		at: run.at,
		pieceId: run.pieceId,
		rangeKey: run.rangeKey,
		accuracy: run.accuracy,
		...(hand === undefined ? {} : { hand }),
	};
};

export const parsePracticeLog = (raw: string): PracticeLog => {
	try {
		const value: unknown = JSON.parse(raw);
		if (!Array.isArray(value)) return EMPTY_LOG;
		const runs: PracticeRun[] = [];
		for (const entry of value) {
			const run = parseRun(entry);
			if (run) runs.push(run);
		}
		return runs.slice(-MAX_LOGGED_RUNS);
	} catch {
		return EMPTY_LOG;
	}
};

export const appendRun = (log: PracticeLog, run: PracticeRun): PracticeLog => {
	const next = [...log, run];
	return next.length > MAX_LOGGED_RUNS
		? next.slice(next.length - MAX_LOGGED_RUNS)
		: next;
};

export const dayKey = (timestamp: number): string => {
	const date = new Date(timestamp);
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
};

export const runsOnDay = (log: PracticeLog, now: number): number => {
	const key = dayKey(now);
	return log.filter((run) => dayKey(run.at) === key).length;
};

export const dailyGoalProgress = (
	log: PracticeLog,
	now: number,
	goal: number = DAILY_GOAL_RUNS,
): DailyGoalProgress => {
	const safeGoal =
		Number.isFinite(goal) && goal >= 1 ? Math.floor(goal) : DAILY_GOAL_RUNS;
	const runs = runsOnDay(log, now);
	return {
		runs,
		goal: safeGoal,
		percent: Math.min(100, Math.round((runs / safeGoal) * 100)),
		met: runs >= safeGoal,
	};
};

export const recentRuns = (
	log: PracticeLog,
	count: number,
): readonly PracticeRun[] => (count <= 0 ? [] : log.slice(-count).reverse());

export const whenLabel = (at: number, now: number): string => {
	const date = new Date(at);
	const time = date.toLocaleTimeString(undefined, {
		hour: "2-digit",
		minute: "2-digit",
	});
	if (dayKey(at) === dayKey(now)) return `Today ${time}`;
	return `${date.toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
	})} ${time}`;
};

export const dayStreak = (log: PracticeLog, now: number): number => {
	const practiced = new Set(log.map((run) => dayKey(run.at)));
	if (practiced.size === 0) return 0;
	const cursor = new Date(now);
	cursor.setHours(12, 0, 0, 0);
	if (!practiced.has(dayKey(cursor.getTime())))
		cursor.setDate(cursor.getDate() - 1);
	let streak = 0;
	while (practiced.has(dayKey(cursor.getTime()))) {
		streak += 1;
		cursor.setDate(cursor.getDate() - 1);
	}
	return streak;
};

export const recentDays = (
	log: PracticeLog,
	now: number,
	count: number,
): DayDot[] => {
	const practiced = new Set(log.map((run) => dayKey(run.at)));
	const today = new Date(now);
	today.setHours(12, 0, 0, 0);
	const dots: DayDot[] = [];
	for (let offset = count - 1; offset >= 0; offset -= 1) {
		const day = new Date(today.getTime());
		day.setDate(today.getDate() - offset);
		const key = dayKey(day.getTime());
		dots.push({
			key,
			label: DAY_LETTERS[day.getDay()] ?? "",
			practiced: practiced.has(key),
			isToday: offset === 0,
		});
	}
	return dots;
};
