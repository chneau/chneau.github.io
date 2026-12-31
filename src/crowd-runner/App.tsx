import { Medal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SkipLink } from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { unlockedBadgeCount, useBadgeProgress } from "./badges";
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

const readCounter = (raw: string, min: number, max: number): number => {
	const parsed: unknown = JSON.parse(raw);
	if (typeof parsed !== "number" || !Number.isFinite(parsed)) return min;
	return Math.max(min, Math.min(max, Math.floor(parsed)));
};

const STAGE_OPTIONS = {
	deserialize: (raw: string) => readCounter(raw, 1, Number.MAX_SAFE_INTEGER),
};
const COUNTER_OPTIONS = {
	deserialize: (raw: string) => readCounter(raw, 0, Number.MAX_SAFE_INTEGER),
};
const LEVEL_OPTIONS = {
	deserialize: (raw: string) => readCounter(raw, 0, META_MAX_LEVEL),
};

export const App = () => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const engineRef = useRef<CrowdRunnerHandle | null>(null);
	const [hud, setHud] = useState<HudState>(INITIAL_HUD);
	const [bestStage, setBestStage] = usePersistentState<number>(
		"crowd-runner:best-stage",
		1,
		STAGE_OPTIONS,
	);
	const [highScore, setHighScore] = usePersistentState<number>(
		"crowd-runner:high-score",
		0,
		COUNTER_OPTIONS,
	);
	const [muted, setMuted] = usePersistentState<boolean>(
		"crowd-runner:muted",
		false,
	);
	const [coins, setCoins] = usePersistentState<number>(
		"crowd-runner:coins",
		0,
		COUNTER_OPTIONS,
	);
	const [squadLevel, setSquadLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-squad",
		0,
		LEVEL_OPTIONS,
	);
	const [rateLevel, setRateLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-rate",
		0,
		LEVEL_OPTIONS,
	);
	const [damageLevel, setDamageLevel] = usePersistentState<number>(
		"crowd-runner:upgrade-damage",
		0,
		LEVEL_OPTIONS,
	);
	const [winStreak, setWinStreak] = usePersistentState<number>(
		"crowd-runner:win-streak",
		0,
		COUNTER_OPTIONS,
	);
	const [newBest, setNewBest] = useState<BestFlags>({
		stage: false,
		score: false,
	});
	const [engineError, setEngineError] = useState(false);
	const {
		unlocked: badges,
		toast: badgeToast,
		unlock: handleBadgeUnlocked,
		reset: resetBadgeProgress,
	} = useBadgeProgress();
	const badgeTotal = unlockedBadgeCount(badges);
	const winStreakRef = useRef(winStreak);
	const bestStageRef = useRef(bestStage);
	const highScoreRef = useRef(highScore);
	const coinsRef = useRef(coins);
	const levelsRef = useRef<MetaUpgradeLevels>({
		squad: squadLevel,
		fireRate: rateLevel,
		damage: damageLevel,
	});

	const toggleMute = useCallback(() => {
		setMuted((previous) => !previous);
	}, [setMuted]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		let handle: CrowdRunnerHandle;
		try {
			handle = createCrowdRunner(canvas, {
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
					const creditedCoins = result.coins + streakBonus;
					coinsRef.current += creditedCoins;
					setNewBest({ stage: newBestStage, score: newHighScore });
					setBestStage((previous) => Math.max(previous, reached));
					setHighScore((previous) => Math.max(previous, result.score));
					setCoins((previous) => previous + creditedCoins);
				},
				onMuteToggle: toggleMute,
			});
			setEngineError(false);
		} catch {
			setEngineError(true);
			return;
		}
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
		if (badgeTotal === 0) engineRef.current?.resetBadges();
	}, [badgeTotal]);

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
		coinsRef.current = coins;
	}, [coins]);

	useEffect(() => {
		levelsRef.current = {
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		};
	}, [squadLevel, rateLevel, damageLevel]);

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

	const resetProgress = useCallback(() => {
		winStreakRef.current = 0;
		bestStageRef.current = 1;
		highScoreRef.current = 0;
		setNewBest({ stage: false, score: false });
		setBestStage(1);
		setHighScore(0);
		coinsRef.current = 0;
		levelsRef.current = { squad: 0, fireRate: 0, damage: 0 };
		setCoins(0);
		setSquadLevel(0);
		setRateLevel(0);
		setDamageLevel(0);
		setWinStreak(0);
		resetBadgeProgress();
		engineRef.current?.setUpgrades({ squad: 0, fireRate: 0, damage: 0 });
		engineRef.current?.resetBadges();
	}, [
		resetBadgeProgress,
		setBestStage,
		setCoins,
		setDamageLevel,
		setHighScore,
		setRateLevel,
		setSquadLevel,
		setWinStreak,
	]);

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

	const levels: MetaUpgradeLevels = useMemo(
		() => ({
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		}),
		[squadLevel, rateLevel, damageLevel],
	);

	const buyUpgrade = useCallback(
		(id: MetaUpgradeId) => {
			const currentLevels = levelsRef.current;
			const level = currentLevels[id];
			if (!Number.isFinite(level) || level >= META_MAX_LEVEL) return;
			const cost = metaUpgradeCost(id, level);
			const currentCoins = coinsRef.current;
			if (!Number.isFinite(currentCoins) || currentCoins < cost) return;
			const nextLevel = Math.min(META_MAX_LEVEL, level + 1);
			const nextCoins = Math.max(0, currentCoins - cost);
			const nextLevels: MetaUpgradeLevels = {
				squad: id === "squad" ? nextLevel : currentLevels.squad,
				fireRate: id === "fireRate" ? nextLevel : currentLevels.fireRate,
				damage: id === "damage" ? nextLevel : currentLevels.damage,
			};
			coinsRef.current = nextCoins;
			levelsRef.current = nextLevels;
			setCoins(nextCoins);
			if (id === "squad") setSquadLevel(nextLevel);
			else if (id === "fireRate") setRateLevel(nextLevel);
			else setDamageLevel(nextLevel);
			engineRef.current?.setUpgrades(nextLevels);
		},
		[setCoins, setSquadLevel, setRateLevel, setDamageLevel],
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
			{engineError ? (
				<div className="crowd-overlay" role="alert">
					<div className="crowd-card">
						<h1>3D arena unavailable</h1>
						<p className="crowd-card__hint">
							Crowd Runner needs WebGL to draw the lane. Enable hardware
							acceleration or try another browser, then reload.
						</p>
					</div>
				</div>
			) : (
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
					onResetProgress={resetProgress}
				/>
			)}
			{badgeToast ? (
				<div className="crowd-badge-toast" key={badgeToast.id} role="status">
					<span className="crowd-badge-toast__icon" aria-hidden="true">
						<Medal size={14} strokeWidth={2.4} />
					</span>
					<span className="crowd-badge-toast__text">
						Badge unlocked: {badgeToast.label}
					</span>
				</div>
			) : null}
		</div>
	);
};
