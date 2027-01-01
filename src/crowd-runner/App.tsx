import { Medal } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { SkipLink } from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { unlockedBadgeCount, useBadgeProgress } from "./badges";
import { CrowdFallback, CrowdHud, CrowdOverlay } from "./Hud";
import { META_MAX_LEVEL, type MetaUpgradeLevels } from "./meta";
import { PerkDraftOverlay } from "./PerkDraftOverlay";
import { nextGoalHint } from "./retention";
import { SkillTreeModal } from "./SkillTreeModal";
import {
	type BestFlags,
	type CrowdRunnerHandle,
	type HudState,
	INITIAL_HUD,
} from "./types";
import { useCrowdActions } from "./useCrowdActions";
import { useCrowdEngineSync } from "./useCrowdEngineSync";
import { useCrowdProgression } from "./useCrowdProgression";
import { useCrowdRunner } from "./useCrowdRunner";
import { useRetention } from "./useRetention";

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
	const {
		dailyStreak,
		dailyStreakActive,
		bounties,
		toast: retentionToast,
		handleRunStarted: startRetentionRun,
		handleRunEnd: finishRunRetention,
		onSkillUnlocked,
		resetRetention,
	} = useRetention(coinsRef, setCoins);
	const {
		unlockedSkills,
		treeUnlocked,
		treeTotal,
		treeOpen,
		activePerks,
		perkChoices,
		skillBonuses,
		openTree,
		closeTree,
		unlockSkill,
		respecSkills,
		resetProgression,
		resetRunPerks,
		beginPerkDraft,
		pickPerk,
	} = useCrowdProgression(engineRef, coinsRef, setCoins, onSkillUnlocked);
	const toggleMute = useCallback(() => {
		setMuted((previous) => !previous);
	}, [setMuted]);
	const handleRunStarted = useCallback(() => {
		resetRunPerks();
		startRetentionRun();
	}, [resetRunPerks, startRetentionRun]);
	const engineError = useCrowdRunner(
		engineRef,
		canvasRef,
		setHud,
		handleBadgeUnlocked,
		toggleMute,
		winStreakRef,
		bestStageRef,
		highScoreRef,
		coinsRef,
		setWinStreak,
		setNewBest,
		setBestStage,
		setHighScore,
		setCoins,
		handleRunStarted,
		beginPerkDraft,
		finishRunRetention,
	);
	useCrowdEngineSync(
		engineRef,
		muted,
		badgeTotal,
		winStreak,
		bestStage,
		highScore,
		coins,
		squadLevel,
		rateLevel,
		damageLevel,
		skillBonuses,
		winStreakRef,
		bestStageRef,
		highScoreRef,
		coinsRef,
		levelsRef,
	);
	const {
		startRun,
		continueRun,
		resetProgress,
		nextStage,
		restartRun,
		togglePause,
		resumeRun,
		buyUpgrade,
	} = useCrowdActions({
		engineRef,
		bestStage,
		levelsRef,
		coinsRef,
		winStreakRef,
		bestStageRef,
		highScoreRef,
		setBestStage,
		setHighScore,
		setCoins,
		setWinStreak,
		setNewBest,
		setSquadLevel,
		setRateLevel,
		setDamageLevel,
		resetProgression,
		resetBadgeProgress,
		resetRetention,
	});
	const levels: MetaUpgradeLevels = useMemo(
		() => ({
			squad: squadLevel,
			fireRate: rateLevel,
			damage: damageLevel,
		}),
		[squadLevel, rateLevel, damageLevel],
	);
	const goalHint = useMemo(
		() =>
			nextGoalHint(
				coins,
				unlockedSkills,
				hud.bossMaxHp > 0 ? hud.bossHp / hud.bossMaxHp : 0,
			),
		[coins, hud.bossHp, hud.bossMaxHp, unlockedSkills],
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
				activePerkCount={activePerks.length}
				dailyStreak={dailyStreak}
				dailyStreakActive={dailyStreakActive}
				onToggleMute={toggleMute}
				onTogglePause={togglePause}
			/>
			{engineError ? (
				<CrowdFallback />
			) : treeOpen ? (
				<SkillTreeModal
					unlocked={unlockedSkills}
					coins={coins}
					onUnlock={unlockSkill}
					onRespec={respecSkills}
					onClose={closeTree}
				/>
			) : hud.phase === "won" && perkChoices.length > 0 ? (
				<PerkDraftOverlay
					choices={perkChoices}
					stage={hud.stage}
					goalHint={goalHint}
					onPick={pickPerk}
				/>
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
					treeUnlocked={treeUnlocked}
					treeTotal={treeTotal}
					onOpenTree={openTree}
					bounties={bounties}
					goalHint={goalHint}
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
			{retentionToast ? (
				<div
					className="crowd-badge-toast crowd-retention-toast"
					key={retentionToast.id}
					role="status"
				>
					<span className="crowd-badge-toast__text">
						{retentionToast.message}
					</span>
				</div>
			) : null}
		</div>
	);
};
