import { useCallback, useEffect, useRef, useState } from "react";
import { SkipLink } from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import {
	BADGE_BY_ID,
	type BadgeId,
	type BadgeUnlocked,
	unlockBadge,
	useBadges,
} from "./badges";
import { createCrowdRunner } from "./engine";
import { CrowdHud, CrowdOverlay } from "./Hud";
import {
	META_MAX_LEVEL,
	type MetaUpgradeId,
	type MetaUpgradeLevels,
	metaUpgradeCost,
	streakBonusFor,
} from "./meta";
import {
	type BestFlags,
	type CrowdRunnerHandle,
	type HudState,
	INITIAL_HUD,
	type StageResult,
} from "./types";

type BadgeToast = {
	id: number;
	label: string;
};

export const App = () => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const engineRef = useRef<CrowdRunnerHandle | null>(null);
	const [hud, setHud] = useState<HudState>(INITIAL_HUD);
	const [bestStage, setBestStage] = usePersistentState<number>(
		"crowd-runner:best-stage",
		1,
	);
	const [highScore, setHighScore] = usePersistentState<number>(
		"crowd-runner:high-score",
		0,
	);
	const [muted, setMuted] = usePersistentState<boolean>(
		"crowd-runner:muted",
		false,
	);
	const [coins, setCoins] = usePersistentState<number>("crowd-runner:coins", 0);
	const [squadLevel, setSquadLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-squad",
		0,
	);
	const [rateLevel, setRateLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-rate",
		0,
	);
	const [damageLevel, setDamageLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-damage",
		0,
	);
	const [winStreak, setWinStreak] = usePersistentState<number>(
		"crowd-runner:win-streak",
		0,
	);
	const [newBest, setNewBest] = useState<BestFlags>({
		stage: false,
		score: false,
	});
	const [badges, setBadges] = useBadges();
	const [badgeToast, setBadgeToast] = useState<BadgeToast | null>(null);
	const winStreakRef = useRef(winStreak);
	const bestStageRef = useRef(bestStage);
	const highScoreRef = useRef(highScore);
	const badgesRef = useRef<BadgeUnlocked>(badges);
	const badgeToastQueueRef = useRef<string[]>([]);
	const badgeToastTimerRef = useRef<number | null>(null);
	const badgeToastIdRef = useRef(0);

	const toggleMute = useCallback(() => {
		setMuted((previous) => !previous);
	}, [setMuted]);

	const showNextBadgeToast: () => void = useCallback(() => {
		const nextLabel = badgeToastQueueRef.current.shift();
		if (!nextLabel) {
			badgeToastTimerRef.current = null;
			return;
		}
		badgeToastIdRef.current += 1;
		setBadgeToast({ id: badgeToastIdRef.current, label: nextLabel });
		badgeToastTimerRef.current = window.setTimeout(() => {
			setBadgeToast(null);
			showNextBadgeToast();
		}, 2100);
	}, []);

	const enqueueBadgeToast = useCallback(
		(label: string) => {
			badgeToastQueueRef.current.push(label);
			if (badgeToastTimerRef.current === null) showNextBadgeToast();
		},
		[showNextBadgeToast],
	);

	const handleBadgeUnlocked = useCallback(
		(id: BadgeId): boolean => {
			if (badgesRef.current[id]) return false;
			const next = unlockBadge(badgesRef.current, id);
			badgesRef.current = next;
			setBadges(next);
			enqueueBadgeToast(BADGE_BY_ID[id].label);
			return true;
		},
		[enqueueBadgeToast, setBadges],
	);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const handle = createCrowdRunner(canvas, {
			onHud: setHud,
			onBadge: handleBadgeUnlocked,
			onStageEnd: (result: StageResult) => {
				const reached =
					result.outcome === "won" ? result.stage + 1 : result.stage;
				const newBestStage = reached > bestStageRef.current;
				const newHighScore =
					result.score > highScoreRef.current && result.score > 0;
				if (newBestStage) bestStageRef.current = reached;
				if (newHighScore) highScoreRef.current = result.score;
				const nextStreak =
					result.outcome === "won" ? winStreakRef.current + 1 : 0;
				winStreakRef.current = nextStreak;
				setWinStreak(nextStreak);
				const streakBonus =
					result.outcome === "won" ? streakBonusFor(nextStreak) : 0;
				setNewBest({ stage: newBestStage, score: newHighScore });
				setBestStage((previous) => Math.max(previous, reached));
				setHighScore((previous) => Math.max(previous, result.score));
				setCoins((previous) => previous + result.coins + streakBonus);
			},
			onMuteToggle: toggleMute,
		});
		engineRef.current = handle;
		return () => {
			engineRef.current = null;
			handle.dispose();
		};
	}, [
		setBestStage,
		setHighScore,
		setCoins,
		setWinStreak,
		toggleMute,
		handleBadgeUnlocked,
	]);

	useEffect(() => {
		engineRef.current?.setMuted(muted);
	}, [muted]);

	useEffect(() => {
		winStreakRef.current = winStreak;
	}, [winStreak]);

	useEffect(() => {
		bestStageRef.current = bestStage;
	}, [bestStage]);

	useEffect(() => {
		highScoreRef.current = highScore;
	}, [highScore]);

	useEffect(() => {
		badgesRef.current = badges;
	}, [badges]);

	useEffect(
		() => () => {
			if (badgeToastTimerRef.current !== null) {
				window.clearTimeout(badgeToastTimerRef.current);
				badgeToastTimerRef.current = null;
			}
			badgeToastQueueRef.current = [];
		},
		[],
	);

	useEffect(() => {
		engineRef.current?.setUpgrades({
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		});
	}, [squadLevel, rateLevel, damageLevel]);

	const startRun = useCallback(() => {
		engineRef.current?.startRun();
	}, []);

	const continueRun = useCallback(() => {
		engineRef.current?.startRun(bestStage);
	}, [bestStage]);

	const nextStage = useCallback(() => {
		engineRef.current?.nextStage();
	}, []);

	const restartRun = useCallback(() => {
		engineRef.current?.restartRun();
	}, []);

	const togglePause = useCallback(() => {
		engineRef.current?.togglePause();
	}, []);

	const resumeRun = useCallback(() => {
		engineRef.current?.resume();
	}, []);

	const levels: MetaUpgradeLevels = {
		squad: squadLevel,
		fireRate: rateLevel,
		damage: damageLevel,
	};

	const buyUpgrade = useCallback(
		(id: MetaUpgradeId) => {
			const currentLevels: MetaUpgradeLevels = {
				squad: squadLevel,
				fireRate: rateLevel,
				damage: damageLevel,
			};
			const level = currentLevels[id];
			if (level >= META_MAX_LEVEL) return;
			const cost = metaUpgradeCost(id, level);
			if (coins < cost) return;
			setCoins(coins - cost);
			const nextLevels: MetaUpgradeLevels = {
				squad: id === "squad" ? level + 1 : squadLevel,
				fireRate: id === "fireRate" ? level + 1 : rateLevel,
				damage: id === "damage" ? level + 1 : damageLevel,
			};
			if (id === "squad") setSquadLevel(level + 1);
			else if (id === "fireRate") setRateLevel(level + 1);
			else setDamageLevel(level + 1);
			engineRef.current?.setUpgrades(nextLevels);
		},
		[
			coins,
			squadLevel,
			rateLevel,
			damageLevel,
			setCoins,
			setSquadLevel,
			setRateLevel,
			setDamageLevel,
		],
	);

	return (
		<div
			className={
				hud.overdrive ? "crowd-root crowd-root--overdrive" : "crowd-root"
			}
		>
			<SkipLink />
			<main id="main" className="crowd-stage">
				<canvas
					ref={canvasRef}
					className="crowd-canvas"
					role="img"
					aria-label="Crowd Runner arena. Steer with drag, A and D, or the arrow keys."
				/>
			</main>
			{hud.overdrive ? (
				<div className="crowd-speed-lines" aria-hidden="true" />
			) : null}
			{hud.hurtId > 0 ? (
				<div className="crowd-hurt" key={hud.hurtId} aria-hidden="true" />
			) : null}
			<CrowdHud
				hud={hud}
				highScore={highScore}
				coins={coins}
				muted={muted}
				onToggleMute={toggleMute}
				onTogglePause={togglePause}
			/>
			<CrowdOverlay
				hud={hud}
				bestStage={bestStage}
				highScore={highScore}
				coins={coins}
				levels={levels}
				winStreak={winStreak}
				newBest={newBest}
				badges={badges}
				onStart={startRun}
				onNextStage={nextStage}
				onRestart={restartRun}
				onResume={resumeRun}
				onContinue={continueRun}
				onBuyUpgrade={buyUpgrade}
			/>
			{badgeToast ? (
				<div className="crowd-badge-toast" key={badgeToast.id} role="status">
					Badge unlocked: {badgeToast.label}
				</div>
			) : null}
		</div>
	);
};
