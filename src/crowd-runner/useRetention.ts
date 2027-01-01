import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import {
	advanceBounties,
	type Bounty,
	type BountyDelta,
	claimDailyStreak,
	type DailyStreak,
	EMPTY_DAILY_STREAK,
	parseBounties,
	parseDailyStreak,
	rollBounties,
	utcDateKey,
} from "./retention";
import type { StageResult } from "./types";

const DEFAULT_BOUNTIES = rollBounties(1);

const DAILY_OPTIONS = {
	deserialize: (raw: string) => parseDailyStreak(raw),
	serialize: (value: DailyStreak) => JSON.stringify(value),
};

const BOUNTY_OPTIONS = {
	deserialize: (raw: string) => parseBounties(raw),
	serialize: (value: Bounty[]) => JSON.stringify(value),
};

type RetentionToast = {
	id: number;
	message: string;
};

type RunStats = {
	enemies: number;
	crates: number;
};

export const useRetention = (
	coinsRef: MutableRefObject<number>,
	setCoins: Dispatch<SetStateAction<number>>,
) => {
	const [dailyStreak, setDailyStreak] = usePersistentState<DailyStreak>(
		"crowd-runner:daily-streak",
		EMPTY_DAILY_STREAK,
		DAILY_OPTIONS,
	);
	const [bounties, setBounties] = usePersistentState<Bounty[]>(
		"crowd-runner:bounties",
		DEFAULT_BOUNTIES,
		BOUNTY_OPTIONS,
	);
	const [toast, setToast] = useState<RetentionToast | null>(null);
	const dailyRef = useRef(dailyStreak);
	const bountiesRef = useRef(bounties);
	const toastTimerRef = useRef<number | undefined>(undefined);
	const toastIdRef = useRef(0);
	const runStatsRef = useRef<RunStats>({
		enemies: 0,
		crates: 0,
	});

	useEffect(() => {
		dailyRef.current = dailyStreak;
	}, [dailyStreak]);

	useEffect(() => {
		bountiesRef.current = bounties;
	}, [bounties]);

	useEffect(
		() => () => {
			clearTimeout(toastTimerRef.current);
		},
		[],
	);

	const showToast = useCallback((message: string) => {
		toastIdRef.current += 1;
		setToast({ id: toastIdRef.current, message });
		clearTimeout(toastTimerRef.current);
		toastTimerRef.current = window.setTimeout(() => {
			toastTimerRef.current = undefined;
			setToast(null);
		}, 2600);
	}, []);

	const creditCoins = useCallback(
		(amount: number) => {
			if (!Number.isFinite(amount) || amount <= 0) return;
			const bonus = Math.floor(amount);
			const current = Number.isFinite(coinsRef.current)
				? Math.max(0, coinsRef.current)
				: 0;
			coinsRef.current = Math.min(Number.MAX_SAFE_INTEGER, current + bonus);
			setCoins((previous) =>
				Math.min(
					Number.MAX_SAFE_INTEGER,
					(Number.isFinite(previous) ? Math.max(0, previous) : 0) + bonus,
				),
			);
		},
		[coinsRef, setCoins],
	);

	const applyBountyDelta = useCallback(
		(delta: BountyDelta) => {
			const result = advanceBounties(bountiesRef.current, delta);
			let next = result.bounties;
			if (result.completed.length > 0 && result.reward > 0) {
				creditCoins(result.reward);
				const labels = result.completed
					.map((bounty) => bounty.label)
					.join(", ");
				showToast(`Bounty complete: ${labels} +${result.reward} coins`);
			}
			if (next.length === 3 && next.every((bounty) => bounty.completed)) {
				next = rollBounties(Date.now());
			}
			bountiesRef.current = next;
			setBounties(next);
		},
		[creditCoins, setBounties, showToast],
	);

	const handleRunStarted = useCallback(() => {
		runStatsRef.current = { enemies: 0, crates: 0 };
		const claim = claimDailyStreak(dailyRef.current);
		if (claim.claimed && claim.bonus > 0) {
			dailyRef.current = claim.streak;
			setDailyStreak(claim.streak);
			creditCoins(claim.bonus);
			showToast(`Day ${claim.streak.streak} streak — +${claim.bonus} coins`);
		}
	}, [creditCoins, setDailyStreak, showToast]);

	const handleRunEnd = useCallback(
		(result: StageResult) => {
			const previous = runStatsRef.current;
			const enemies = Math.max(0, result.enemiesDefeated - previous.enemies);
			const crates = Math.max(0, result.cratesBroken - previous.crates);
			const combo = Math.max(0, result.peakCombo);
			runStatsRef.current = {
				enemies: Math.max(previous.enemies, result.enemiesDefeated),
				crates: Math.max(previous.crates, result.cratesBroken),
			};
			if (
				enemies === 0 &&
				crates === 0 &&
				combo === 0 &&
				result.outcome !== "won"
			) {
				return;
			}
			applyBountyDelta({
				enemies,
				crates,
				combo,
				stage: result.outcome === "won" ? 1 : 0,
			});
		},
		[applyBountyDelta],
	);

	const onSkillUnlocked = useCallback(() => {
		applyBountyDelta({ skill: 1 });
	}, [applyBountyDelta]);

	const resetRetention = useCallback(() => {
		const nextDaily = { ...EMPTY_DAILY_STREAK };
		const nextBounties = rollBounties(Date.now());
		dailyRef.current = nextDaily;
		bountiesRef.current = nextBounties;
		setDailyStreak(nextDaily);
		setBounties(nextBounties);
		clearTimeout(toastTimerRef.current);
		toastTimerRef.current = undefined;
		setToast(null);
	}, [setBounties, setDailyStreak]);

	const today = utcDateKey();
	const dailyStreakActive =
		dailyStreak.streak > 0 && dailyStreak.lastClaimDate === today;

	return {
		dailyStreak: dailyStreak.streak,
		dailyStreakActive,
		bounties,
		toast,
		handleRunStarted,
		handleRunEnd,
		onSkillUnlocked,
		resetRetention,
	};
};
