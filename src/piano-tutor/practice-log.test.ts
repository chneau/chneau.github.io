import { describe, expect, test } from "bun:test";
import {
	appendRun,
	DAILY_GOAL_RUNS,
	dailyGoalProgress,
	dayKey,
	dayStreak,
	EMPTY_LOG,
	MAX_LOGGED_RUNS,
	type PracticeRun,
	parsePracticeLog,
	recentDays,
	recentRuns,
	runsOnDay,
	whenLabel,
} from "./practice-log";

const run = (
	at: number,
	overrides: Partial<PracticeRun> = {},
): PracticeRun => ({
	at,
	pieceId: "wet-hands",
	rangeKey: "phrase-0",
	accuracy: 80,
	...overrides,
});

const localNoon = (year: number, month: number, day: number): number =>
	new Date(year, month, day, 12, 0, 0, 0).getTime();

describe("parsePracticeLog", () => {
	test("parses valid entries and keeps optional hand values", () => {
		const raw = JSON.stringify([
			run(1000, { hand: "both" }),
			run(2000),
			run(3000, { hand: "right" }),
			run(4000, { hand: "left" }),
		]);
		expect(parsePracticeLog(raw)).toEqual([
			run(1000, { hand: "both" }),
			run(2000),
			run(3000, { hand: "right" }),
			run(4000, { hand: "left" }),
		]);
	});

	test("drops malformed persisted entries while keeping valid ones", () => {
		const raw = JSON.stringify([
			run(1000),
			{ at: "1000", pieceId: "wet-hands", rangeKey: "phrase-0", accuracy: 80 },
			{ at: 1000, pieceId: 7, rangeKey: "phrase-0", accuracy: 80 },
			{ at: 1000, pieceId: "wet-hands", rangeKey: "phrase-0", accuracy: "80" },
			{
				at: 1000,
				pieceId: "wet-hands",
				rangeKey: "phrase-0",
				accuracy: 80,
				hand: "sideways",
			},
			{ at: 1000, pieceId: "wet-hands", accuracy: 80 },
			{ at: 1000, pieceId: "wet-hands", rangeKey: "phrase-0" },
			null,
			[],
			"text",
			5,
			run(5000, { pieceId: "canon-in-d", accuracy: 60, hand: "right" }),
		]);
		expect(parsePracticeLog(raw)).toEqual([
			run(1000),
			run(5000, { pieceId: "canon-in-d", accuracy: 60, hand: "right" }),
		]);
	});

	test("returns an empty log for invalid JSON and non-array roots", () => {
		expect(parsePracticeLog("{bad")).toBe(EMPTY_LOG);
		expect(parsePracticeLog("null")).toBe(EMPTY_LOG);
		expect(parsePracticeLog("{}")).toBe(EMPTY_LOG);
		expect(parsePracticeLog("42")).toBe(EMPTY_LOG);
		expect(parsePracticeLog("[]")).toEqual(EMPTY_LOG);
	});

	test("keeps only the most recent 300 entries", () => {
		const entries = Array.from({ length: MAX_LOGGED_RUNS + 5 }, (_, index) =>
			run(index),
		);
		const parsed = parsePracticeLog(JSON.stringify(entries));
		expect(parsed).toHaveLength(MAX_LOGGED_RUNS);
		expect(parsed[0]?.at).toBe(5);
		expect(parsed[parsed.length - 1]?.at).toBe(MAX_LOGGED_RUNS + 4);
	});
});

describe("practice log helpers", () => {
	test("appendRun is immutable and trims to the maximum", () => {
		const base = [run(1)];
		const appended = appendRun(base, run(2));
		expect(appended).toEqual([run(1), run(2)]);
		expect(base).toEqual([run(1)]);

		const full = Array.from({ length: MAX_LOGGED_RUNS }, (_, index) =>
			run(index),
		);
		const next = appendRun(full, run(MAX_LOGGED_RUNS));
		expect(next).toHaveLength(MAX_LOGGED_RUNS);
		expect(next[0]?.at).toBe(1);
		expect(next[MAX_LOGGED_RUNS - 1]?.at).toBe(MAX_LOGGED_RUNS);
	});

	test("counts runs on a day and recent runs newest-first", () => {
		const now = localNoon(2026, 5, 15);
		const log = [
			run(localNoon(2026, 5, 13)),
			run(localNoon(2026, 5, 15)),
			run(localNoon(2026, 5, 14)),
			run(localNoon(2026, 5, 15)),
		];
		expect(runsOnDay(log, now)).toBe(2);
		expect(recentRuns(log, 2).map((entry) => entry.at)).toEqual([
			localNoon(2026, 5, 15),
			localNoon(2026, 5, 14),
		]);
		expect(recentRuns(log, 0)).toEqual([]);
	});

	test("calculates day streak including yesterday and resets after a gap", () => {
		const now = localNoon(2026, 5, 15);
		expect(dayStreak([], now)).toBe(0);
		expect(dayStreak([run(localNoon(2026, 5, 15))], now)).toBe(1);
		expect(dayStreak([run(localNoon(2026, 5, 14))], now)).toBe(1);
		expect(dayStreak([run(localNoon(2026, 5, 13))], now)).toBe(0);
		expect(
			dayStreak(
				[
					run(localNoon(2026, 5, 13)),
					run(localNoon(2026, 5, 14)),
					run(localNoon(2026, 5, 15)),
				],
				now,
			),
		).toBe(3);
	});

	test("builds seven recent days with today last", () => {
		const now = localNoon(2026, 5, 15);
		const log = [run(localNoon(2026, 5, 15)), run(localNoon(2026, 5, 14))];
		const days = recentDays(log, now, 7);
		expect(days).toHaveLength(7);
		expect(days[0]).toMatchObject({
			key: "2026-06-09",
			practiced: false,
			isToday: false,
		});
		expect(days[5]).toMatchObject({
			key: "2026-06-14",
			practiced: true,
			isToday: false,
		});
		expect(days[6]).toMatchObject({
			key: "2026-06-15",
			practiced: true,
			isToday: true,
		});
		expect(dayKey(now)).toBe("2026-06-15");
	});

	test("labels today with the current time", () => {
		const now = localNoon(2026, 5, 15);
		expect(whenLabel(now, now)).toContain("Today ");
	});

	test("tracks today's runs against the default daily goal", () => {
		const now = localNoon(2026, 5, 15);
		expect(DAILY_GOAL_RUNS).toBe(3);
		expect(dailyGoalProgress([], now)).toEqual({
			runs: 0,
			goal: 3,
			percent: 0,
			met: false,
		});
		const log = [
			run(localNoon(2026, 5, 14)),
			run(localNoon(2026, 5, 15)),
			run(localNoon(2026, 5, 15)),
		];
		expect(dailyGoalProgress(log, now)).toEqual({
			runs: 2,
			goal: 3,
			percent: 67,
			met: false,
		});
	});

	test("marks the goal met, clamps progress and supports custom goals", () => {
		const now = localNoon(2026, 5, 15);
		const log = Array.from({ length: 4 }, () => run(localNoon(2026, 5, 15)));
		expect(dailyGoalProgress(log, now)).toEqual({
			runs: 4,
			goal: 3,
			percent: 100,
			met: true,
		});
		expect(dailyGoalProgress(log, now, 5)).toEqual({
			runs: 4,
			goal: 5,
			percent: 80,
			met: false,
		});
		expect(dailyGoalProgress(log, now, 0).goal).toBe(DAILY_GOAL_RUNS);
		expect(dailyGoalProgress(log, now, Number.NaN).goal).toBe(DAILY_GOAL_RUNS);
	});
});
