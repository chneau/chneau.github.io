import { Button } from "@mantine/core";
import {
	Home,
	Pause,
	Play,
	Skull,
	Sparkles,
	Volume2,
	VolumeX,
} from "lucide-react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { HeaderAction } from "../shared";
import {
	BADGES,
	type BadgeUnlocked,
	badgeAriaLabel,
	unlockedBadgeCount,
} from "./badges";
import { biomeForStage } from "./biomes";
import {
	META_MAX_LEVEL,
	META_UPGRADES,
	type MetaUpgradeId,
	type MetaUpgradeLevels,
	metaUpgradeCost,
	streakBonusFor,
} from "./meta";
import type { Bounty } from "./retention";
import {
	type BestFlags,
	type HudState,
	MAGNET_DURATION,
	OVERDRIVE_DURATION,
	RAPID_FIRE_DURATION,
	SHIELD_DURATION,
	WEAPON_TIER_NAMES,
} from "./types";

type CrowdHudProps = {
	hud: HudState;
	highScore: number;
	coins: number;
	muted: boolean;
	activePerkCount: number;
	dailyStreak: number;
	dailyStreakActive: boolean;
	onToggleMute: () => void;
	onTogglePause: () => void;
};

type CrowdOverlayProps = {
	hud: HudState;
	bestStage: number;
	highScore: number;
	coins: number;
	levels: MetaUpgradeLevels;
	winStreak: number;
	newBest: BestFlags;
	badges: BadgeUnlocked;
	treeUnlocked: number;
	treeTotal: number;
	onOpenTree: () => void;
	bounties: readonly Bounty[];
	goalHint: string;
	onStart: () => void;
	onNextStage: () => void;
	onRestart: () => void;
	onResume: () => void;
	onContinue: () => void;
	onBuyUpgrade: (id: MetaUpgradeId) => void;
	onResetProgress: () => void;
};

type StatChipProps = {
	label: string;
	value: string | number;
	className: string;
	title?: string;
};

const toPercent = (ratio: number): number => {
	if (!Number.isFinite(ratio)) return 0;
	return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
};

const StatChip = ({ label, value, className, title }: StatChipProps) => (
	<span className={`crowd-chip ${className}`} title={title}>
		<span className="crowd-chip__label">{label}</span>
		<span className="crowd-chip__value">{value}</span>
	</span>
);

type PulseStatChipProps = StatChipProps & {
	trackValue: number;
	threshold: number;
};

const PulseStatChip = ({
	label,
	value,
	className,
	title,
	trackValue,
	threshold,
}: PulseStatChipProps) => {
	const [lastTracked, setLastTracked] = useState(trackValue);
	const [pulseId, setPulseId] = useState(0);
	if (trackValue !== lastTracked) {
		if (trackValue - lastTracked >= threshold) {
			setPulseId((id) => id + 1);
		}
		setLastTracked(trackValue);
	}
	return (
		<StatChip
			key={pulseId}
			label={label}
			value={value}
			className={pulseId > 0 ? `${className} crowd-chip--pulse` : className}
			title={title}
		/>
	);
};

const StageProgress = ({
	progress,
	bossActive,
	biome,
	accent,
}: {
	progress: number;
	bossActive: boolean;
	biome: string;
	accent: string;
}) => {
	const percent = toPercent(progress);
	const bossNear = bossActive || percent >= 80;
	return (
		<div
			className={
				bossActive ? "crowd-progress crowd-progress--boss" : "crowd-progress"
			}
			style={
				bossActive
					? { borderBottom: `1px solid ${accent}` }
					: { boxShadow: `0 0 14px ${accent}` }
			}
			role="progressbar"
			aria-label="Stage progress to boss"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={percent}
			aria-valuetext={
				bossActive ? `Boss active · ${biome}` : `${percent}% to boss · ${biome}`
			}
		>
			<div
				className="crowd-progress__fill"
				style={
					bossActive
						? { width: `${percent}%` }
						: {
								width: `${percent}%`,
								background: `linear-gradient(90deg, ${accent}, #7fe3ff)`,
								boxShadow: `0 0 12px ${accent}`,
							}
				}
			/>
			<span
				className={
					bossNear
						? "crowd-progress__marker crowd-progress__marker--hot"
						: "crowd-progress__marker"
				}
				aria-hidden="true"
			>
				<Skull size={11} strokeWidth={2.4} />
			</span>
		</div>
	);
};

const ScoreChip = ({
	score,
	highScore,
}: {
	score: number;
	highScore: number;
}) => {
	const recordBreaking = highScore > 0 && score > highScore;
	return (
		<StatChip
			label="Score"
			value={score}
			className={
				recordBreaking
					? "crowd-chip--score crowd-chip--record"
					: "crowd-chip--score"
			}
			title={recordBreaking ? "New personal best" : "Score"}
		/>
	);
};

const DailyStreakChip = ({
	streak,
	active,
}: {
	streak: number;
	active: boolean;
}) => {
	if (!active || streak <= 0) return null;
	return (
		<span className="crowd-chip crowd-chip--daily-streak" title="Daily streak">
			<span className="crowd-chip__label">Day</span>
			<span className="crowd-chip__value">{streak} Streak</span>
		</span>
	);
};

const ActivePerkChip = ({
	count,
	active,
}: {
	count: number;
	active: boolean;
}) => {
	if (!active || count <= 0) return null;
	return (
		<StatChip
			label="Perks"
			value={count}
			className="crowd-chip--perks"
			title="Active run perks"
		/>
	);
};

const HudTopBar = ({
	hud,
	highScore,
	coins,
	muted,
	activePerkCount,
	dailyStreak,
	dailyStreakActive,
	accent,
	onToggleMute,
	onTogglePause,
}: CrowdHudProps & { accent: string }) => {
	const weaponName = WEAPON_TIER_NAMES[hud.weaponTier];
	const lowSquad =
		(hud.phase === "playing" || hud.phase === "paused") && hud.squad <= 3;
	const totalCoins = coins + hud.pendingCoins;
	return (
		<div className="crowd-top">
			<div className="crowd-group">
				<HeaderAction
					href="/"
					iconOnly
					label="Back to dashboard"
					menuLabel="Back to dashboard"
					icon={<Home size={16} />}
				/>
				<span
					className="crowd-chip crowd-chip--stage"
					title={hud.biome}
					style={{ borderColor: accent }}
				>
					<span
						className="crowd-chip__biome-dot"
						style={{ background: accent }}
						aria-hidden="true"
					/>
					Stage {hud.stage}
				</span>
				<ScoreChip score={hud.score} highScore={highScore} />
				<PulseStatChip
					label="Coins"
					value={totalCoins}
					trackValue={totalCoins}
					threshold={4}
					className="crowd-chip--coins"
					title="Coins"
				/>
				<DailyStreakChip streak={dailyStreak} active={dailyStreakActive} />
				<StatChip label="Best" value={highScore} className="crowd-chip--best" />
			</div>
			<div className="crowd-group crowd-group--actions">
				<PulseStatChip
					label="Squad"
					value={hud.squad}
					trackValue={hud.squad}
					threshold={4}
					className={
						lowSquad
							? "crowd-chip--squad crowd-chip--danger"
							: "crowd-chip--squad"
					}
					title="Squad size"
				/>
				<StatChip
					label="Rate"
					value={`${hud.fireRate.toFixed(1)}/s`}
					className="crowd-chip--rate"
					title="Shots per second"
				/>
				<StatChip
					label="Damage"
					value={hud.damage.toFixed(2)}
					className="crowd-chip--damage"
					title="Damage per shot"
				/>
				<PulseStatChip
					label="Weapon"
					value={weaponName}
					trackValue={hud.weaponTier}
					threshold={1}
					className="crowd-chip--weapon"
					title={`Weapon tier ${hud.weaponTier + 1}/${
						WEAPON_TIER_NAMES.length
					} · ${weaponName}`}
				/>
				<ActivePerkChip
					count={activePerkCount}
					active={hud.phase === "playing" || hud.phase === "paused"}
				/>
				{hud.phase === "playing" || hud.phase === "paused" ? (
					<HeaderAction
						iconOnly
						label={hud.phase === "paused" ? "Resume game" : "Pause game"}
						menuLabel={hud.phase === "paused" ? "Resume game" : "Pause game"}
						ariaPressed={hud.phase === "paused"}
						icon={
							hud.phase === "paused" ? <Play size={16} /> : <Pause size={16} />
						}
						onClick={onTogglePause}
					/>
				) : null}
				<HeaderAction
					iconOnly
					label={muted ? "Unmute sound effects" : "Mute sound effects"}
					menuLabel={muted ? "Unmute sound effects" : "Mute sound effects"}
					ariaPressed={muted}
					icon={muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
					onClick={onToggleMute}
				/>
			</div>
		</div>
	);
};

const HudStatus = ({ hud }: { hud: HudState }) => {
	if (hud.phase === "ready" || hud.phase === "won" || hud.phase === "lost") {
		return null;
	}
	const feverPercent = toPercent(hud.fever);
	const overdriveEnding =
		hud.overdrive &&
		Number.isFinite(hud.fever) &&
		hud.fever <= 1.5 / OVERDRIVE_DURATION;
	const comboClass =
		hud.comboMultiplier >= 5
			? "crowd-combo crowd-combo--hot"
			: hud.comboMultiplier >= 3
				? "crowd-combo crowd-combo--warm"
				: "crowd-combo crowd-combo--cool";
	const comboUrgent = hud.comboRatio <= 0.25;
	return (
		<div className="crowd-status">
			{hud.comboMultiplier > 1 ? (
				<span
					className={
						comboUrgent ? `${comboClass} crowd-combo--urgent` : comboClass
					}
					key={hud.comboMultiplier}
				>
					<span className="crowd-combo__mult">x{hud.comboMultiplier}</span>
					<span className="crowd-combo__meta">{hud.combo} combo</span>
					<span className="crowd-combo__timer">
						<span
							className="crowd-combo__fill"
							style={{ width: `${toPercent(hud.comboRatio)}%` }}
						/>
					</span>
				</span>
			) : null}
			<span
				className={
					hud.overdrive
						? overdriveEnding
							? "crowd-fever crowd-fever--overdrive crowd-fever--ending"
							: "crowd-fever crowd-fever--overdrive"
						: "crowd-fever"
				}
			>
				<span className="crowd-fever__label">
					{hud.overdrive ? "Overdrive" : "Fever"}
				</span>
				<span
					className="crowd-fever__track"
					role="progressbar"
					aria-label={
						hud.overdrive ? "Overdrive remaining" : "Fever meter charge"
					}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={feverPercent}
				>
					<span
						className="crowd-fever__fill"
						style={{ width: `${feverPercent}%` }}
					/>
				</span>
			</span>
		</div>
	);
};

type BuffChipProps = {
	label: string;
	seconds: number;
	total: number;
	tone: "shield" | "rapid" | "magnet";
};

const BuffChip = ({ label, seconds, total, tone }: BuffChipProps) => {
	const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
	const percent = total > 0 ? toPercent(safeSeconds / total) : 0;
	const ending = safeSeconds <= 1.2;
	return (
		<span
			className={
				ending
					? `crowd-buff crowd-buff--${tone} crowd-buff--ending`
					: `crowd-buff crowd-buff--${tone}`
			}
		>
			<span className="crowd-buff__label">{label}</span>
			<span className="crowd-buff__time">{Math.ceil(safeSeconds)}s</span>
			<span
				className="crowd-buff__track"
				role="progressbar"
				aria-label={`${label} remaining`}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={percent}
			>
				<span className="crowd-buff__fill" style={{ width: `${percent}%` }} />
			</span>
		</span>
	);
};

const HudBuffs = ({ hud }: { hud: HudState }) => {
	if (hud.phase !== "playing" && hud.phase !== "paused") return null;
	if (hud.shield <= 0 && hud.rapidFire <= 0 && hud.magnet <= 0) return null;
	return (
		<div className="crowd-buffs">
			{hud.shield > 0 ? (
				<BuffChip
					label="Shield"
					seconds={hud.shield}
					total={SHIELD_DURATION}
					tone="shield"
				/>
			) : null}
			{hud.rapidFire > 0 ? (
				<BuffChip
					label="Rapid Fire"
					seconds={hud.rapidFire}
					total={RAPID_FIRE_DURATION}
					tone="rapid"
				/>
			) : null}
			{hud.magnet > 0 ? (
				<BuffChip
					label="Magnet"
					seconds={hud.magnet}
					total={MAGNET_DURATION}
					tone="magnet"
				/>
			) : null}
		</div>
	);
};

const BossBar = ({ hud }: { hud: HudState }) => {
	if (
		!hud.bossActive ||
		!Number.isFinite(hud.bossMaxHp) ||
		hud.bossMaxHp <= 0
	) {
		return null;
	}
	const hp = Number.isFinite(hud.bossHp)
		? Math.max(0, Math.min(hud.bossMaxHp, hud.bossHp))
		: 0;
	const percent = Math.round(
		Math.max(0, Math.min(100, (hp / hud.bossMaxHp) * 100)),
	);
	const phaseTwo = hp <= hud.bossMaxHp * 0.5;
	const lowHp = hp <= hud.bossMaxHp * 0.2;
	const bossClass = phaseTwo
		? lowHp
			? "crowd-boss crowd-boss--phase2 crowd-boss--low"
			: "crowd-boss crowd-boss--phase2"
		: lowHp
			? "crowd-boss crowd-boss--low"
			: "crowd-boss";
	return (
		<div
			className={bossClass}
			role="progressbar"
			aria-label="Stage boss health"
			aria-valuemin={0}
			aria-valuemax={hud.bossMaxHp}
			aria-valuenow={hp}
			aria-valuetext={`${hp} / ${hud.bossMaxHp} — Phase 2 at 50%`}
		>
			<div className="crowd-boss__head">
				<span>{phaseTwo ? "Stage boss · Phase 2" : "Stage boss"}</span>
				<span>
					{hp} / {hud.bossMaxHp}
				</span>
			</div>
			<div className="crowd-boss__track">
				<div style={{ width: `${percent}%` }} className="crowd-boss__fill" />
				<span
					className={
						phaseTwo
							? "crowd-boss__phase crowd-boss__phase--passed"
							: "crowd-boss__phase"
					}
					aria-hidden="true"
				/>
			</div>
		</div>
	);
};

export const CrowdHud = ({
	hud,
	highScore,
	coins,
	muted,
	activePerkCount,
	dailyStreak,
	dailyStreakActive,
	onToggleMute,
	onTogglePause,
}: CrowdHudProps) => {
	const accent = biomeForStage(hud.stage).accent;
	return (
		<div className="crowd-hud">
			<StageProgress
				progress={hud.stageProgress}
				bossActive={hud.bossActive}
				biome={hud.biome}
				accent={accent}
			/>
			{hud.stageBanner ? (
				<div
					className="crowd-banner"
					key={hud.stageBannerId}
					role="status"
					style={{
						borderColor: accent,
						boxShadow: `0 14px 34px -18px rgba(0, 0, 0, 0.9), 0 0 26px -6px ${accent}`,
					}}
				>
					{hud.stageBanner}
				</div>
			) : null}
			<HudTopBar
				hud={hud}
				highScore={highScore}
				coins={coins}
				muted={muted}
				activePerkCount={activePerkCount}
				dailyStreak={dailyStreak}
				dailyStreakActive={dailyStreakActive}
				accent={accent}
				onToggleMute={onToggleMute}
				onTogglePause={onTogglePause}
			/>
			<HudStatus hud={hud} />
			<HudBuffs hud={hud} />
			<BossBar hud={hud} />
			{hud.toast ? (
				<div className="crowd-toast" key={hud.toastId} role="status">
					{hud.toast}
				</div>
			) : null}
		</div>
	);
};

const MetaUpgradePanel = ({
	coins,
	levels,
	onBuyUpgrade,
}: {
	coins: number;
	levels: MetaUpgradeLevels;
	onBuyUpgrade: (id: MetaUpgradeId) => void;
}) => (
	<div className="crowd-meta">
		<div className="crowd-meta__head">
			<span>Meta upgrades</span>
			<span className="crowd-meta__coins">
				<span className="crowd-coin" aria-hidden="true" /> {coins} coins
			</span>
		</div>
		<div className="crowd-meta__grid">
			{META_UPGRADES.map((upgrade) => {
				const level = levels[upgrade.id];
				const maxed = level >= META_MAX_LEVEL;
				const cost = metaUpgradeCost(upgrade.id, level);
				const affordable = !maxed && coins >= cost;
				return (
					<button
						key={upgrade.id}
						type="button"
						className={
							maxed
								? "crowd-upgrade crowd-upgrade--maxed"
								: affordable
									? "crowd-upgrade crowd-upgrade--affordable"
									: "crowd-upgrade"
						}
						disabled={!affordable}
						onClick={() => onBuyUpgrade(upgrade.id)}
					>
						<span className="crowd-upgrade__label">{upgrade.label}</span>
						<span className="crowd-upgrade__level">Lv {level}</span>
						<span className="crowd-upgrade__gain">{upgrade.gain}</span>
						<span className="crowd-upgrade__cost">
							{maxed ? "Max" : `${cost} coins`}
						</span>
					</button>
				);
			})}
		</div>
	</div>
);

const OverlayAction = ({
	label,
	hint,
	onClick,
	secondaryLabel,
	onSecondary,
}: {
	label: string;
	hint: ReactNode;
	onClick: () => void;
	secondaryLabel?: string;
	onSecondary?: () => void;
}) => (
	<div className="crowd-card__actions">
		<div className="crowd-card__buttons">
			<Button
				className="crowd-cta crowd-cta--primary"
				size="lg"
				radius="xl"
				type="button"
				aria-label={label}
				onClick={onClick}
			>
				{label}
			</Button>
			{secondaryLabel && onSecondary ? (
				<Button
					className="crowd-cta crowd-cta--ghost crowd-cta--compact"
					size="md"
					radius="xl"
					variant="default"
					type="button"
					aria-label={secondaryLabel}
					onClick={onSecondary}
				>
					{secondaryLabel}
				</Button>
			) : null}
		</div>
		<p className="crowd-card__hint">{hint}</p>
	</div>
);

const BountyPanel = ({ bounties }: { bounties: readonly Bounty[] }) => {
	if (bounties.length === 0) return null;
	return (
		<div className="crowd-bounties">
			<div className="crowd-bounties__head">
				<span>Bounties</span>
				<span>Rotating missions</span>
			</div>
			<ul className="crowd-bounty-list">
				{bounties.map((bounty) => {
					const percent = toPercent(
						bounty.target > 0 ? bounty.progress / bounty.target : 0,
					);
					return (
						<li
							key={bounty.id}
							className={
								bounty.completed
									? "crowd-bounty crowd-bounty--done"
									: "crowd-bounty"
							}
						>
							<div className="crowd-bounty__row">
								<span className="crowd-bounty__label">{bounty.label}</span>
								<span className="crowd-bounty__reward">
									<span className="crowd-coin" aria-hidden="true" />+
									{bounty.reward}
								</span>
							</div>
							<div className="crowd-bounty__footer">
								<span
									className="crowd-bounty__progress"
									role="progressbar"
									aria-label={bounty.label}
									aria-valuemin={0}
									aria-valuemax={bounty.target}
									aria-valuenow={bounty.progress}
								>
									<span
										className="crowd-bounty__fill"
										style={{ width: `${percent}%` }}
									/>
								</span>
								<span className="crowd-bounty__count">
									{bounty.completed
										? "Complete"
										: `${bounty.progress}/${bounty.target}`}
								</span>
							</div>
						</li>
					);
				})}
			</ul>
		</div>
	);
};

const GoalHint = ({ hint }: { hint: string }) =>
	hint ? <p className="crowd-goal-hint">{hint}</p> : null;

const TreeButton = ({
	unlocked,
	total,
	onOpen,
}: {
	unlocked: number;
	total: number;
	onOpen: () => void;
}) => (
	<button type="button" className="crowd-tree-open" onClick={onOpen}>
		<span className="crowd-tree-open__icon" aria-hidden="true">
			<Sparkles size={15} strokeWidth={2.3} />
		</span>
		<span>Passive Tree</span>
		<span className="crowd-tree-open__count">
			{unlocked}/{total}
		</span>
	</button>
);

const RunSummary = ({ hud }: { hud: HudState }) => (
	<div className="crowd-summary">
		<div className="crowd-summary__item">
			<span className="crowd-summary__label">Enemies</span>
			<span className="crowd-summary__value">{hud.enemiesDefeated}</span>
		</div>
		<div className="crowd-summary__item">
			<span className="crowd-summary__label">Crates</span>
			<span className="crowd-summary__value">{hud.cratesBroken}</span>
		</div>
		<div className="crowd-summary__item">
			<span className="crowd-summary__label">Peak combo</span>
			<span className="crowd-summary__value">
				x{hud.peakComboMultiplier} <small>{hud.peakCombo}</small>
			</span>
		</div>
		<div className="crowd-summary__item crowd-summary__item--coins">
			<span className="crowd-summary__label">Coins earned</span>
			<span className="crowd-summary__value">+{hud.runCoinsEarned}</span>
		</div>
	</div>
);

const PausedOverlay = ({
	onResume,
	onRestart,
}: {
	onResume: () => void;
	onRestart: () => void;
}) => (
	<>
		<p className="crowd-card__eyebrow">Take a breather</p>
		<h2 id="crowd-overlay-title">Paused</h2>
		<p className="crowd-card__body">
			The lane is frozen. Resume when ready or restart the run from Stage 1.
		</p>
		<div className="crowd-pause-actions">
			<Button
				className="crowd-cta crowd-cta--primary"
				size="lg"
				radius="xl"
				type="button"
				aria-label="Resume run"
				onClick={onResume}
			>
				Resume
			</Button>
			<Button
				className="crowd-cta crowd-cta--ghost"
				size="lg"
				radius="xl"
				variant="default"
				type="button"
				aria-label="Restart run"
				onClick={onRestart}
			>
				Restart
			</Button>
		</div>
		<p className="crowd-card__hint crowd-pause-hint">
			Press <kbd>Esc</kbd> or <kbd>P</kbd> to resume · <kbd>R</kbd> restarts
		</p>
	</>
);

const BadgeStrip = ({ unlocked }: { unlocked: BadgeUnlocked }) => {
	const unlockedCount = unlockedBadgeCount(unlocked);
	const complete = unlockedCount === BADGES.length;
	return (
		<div className="crowd-badges">
			<div className="crowd-badges__head">
				<span>Milestones</span>
				<span
					className={
						complete
							? "crowd-badges__progress crowd-badges__progress--complete"
							: "crowd-badges__progress"
					}
				>
					{unlockedCount}/{BADGES.length}
				</span>
			</div>
			<ul className="crowd-badge-strip" aria-label="Milestone badges">
				{BADGES.map((badge) => {
					const unlockedBadge = unlocked[badge.id] === true;
					const label = badgeAriaLabel(badge, unlockedBadge);
					return (
						<li
							key={badge.id}
							className={
								unlockedBadge
									? "crowd-badge crowd-badge--unlocked"
									: "crowd-badge"
							}
						>
							<span
								className="crowd-badge__body"
								role="img"
								aria-label={label}
								title={label}
							>
								<span className="crowd-badge__medal" aria-hidden="true">
									{unlockedBadge ? "★" : "☆"}
								</span>
								<span className="crowd-badge__label">{badge.label}</span>
							</span>
						</li>
					);
				})}
			</ul>
		</div>
	);
};

const StreakBadge = ({
	streak,
	showBonus = false,
}: {
	streak: number;
	showBonus?: boolean;
}) => {
	if (streak < 2) return null;
	const bonus = streakBonusFor(streak);
	return (
		<div
			className={
				streak >= 5 ? "crowd-streak crowd-streak--hot" : "crowd-streak"
			}
		>
			<span className="crowd-streak__label">Win streak x{streak}</span>
			{showBonus && bonus > 0 ? (
				<span className="crowd-streak__bonus">+{bonus} coins</span>
			) : null}
		</div>
	);
};

const BestBadges = ({ newBest }: { newBest: BestFlags }) => {
	if (!newBest.stage && !newBest.score) return null;
	return (
		<div className="crowd-best-badges">
			{newBest.stage ? (
				<span className="crowd-best-badge">NEW BEST STAGE</span>
			) : null}
			{newBest.score ? (
				<span className="crowd-best-badge">NEW BEST SCORE</span>
			) : null}
		</div>
	);
};

const ResetProgressControl = ({ onReset }: { onReset: () => void }) => {
	const [confirming, setConfirming] = useState(false);
	const triggerRef = useRef<HTMLButtonElement | null>(null);
	const confirmRef = useRef<HTMLButtonElement | null>(null);
	const focusTargetRef = useRef<"trigger" | "confirm" | null>(null);
	useEffect(() => {
		if (focusTargetRef.current === "confirm") confirmRef.current?.focus();
		if (focusTargetRef.current === "trigger") triggerRef.current?.focus();
		focusTargetRef.current = null;
	}, [confirming]);
	const cancelOnEscape = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		focusTargetRef.current = "trigger";
		setConfirming(false);
	};
	if (!confirming) {
		return (
			<div className="crowd-reset">
				<button
					ref={triggerRef}
					type="button"
					className="crowd-reset__trigger"
					onClick={() => {
						focusTargetRef.current = "confirm";
						setConfirming(true);
					}}
				>
					Reset progress
				</button>
			</div>
		);
	}
	return (
		<div className="crowd-reset crowd-reset--confirm">
			<button
				ref={confirmRef}
				type="button"
				className="crowd-reset__confirm"
				onKeyDown={cancelOnEscape}
				onClick={() => {
					onReset();
					focusTargetRef.current = "trigger";
					setConfirming(false);
				}}
			>
				Confirm reset?
			</button>
			<button
				type="button"
				className="crowd-reset__cancel"
				onKeyDown={cancelOnEscape}
				onClick={() => {
					focusTargetRef.current = "trigger";
					setConfirming(false);
				}}
			>
				Cancel
			</button>
		</div>
	);
};

const ReadyOverlay = ({
	bestStage,
	highScore,
	coins,
	levels,
	winStreak,
	badges,
	treeUnlocked,
	treeTotal,
	onOpenTree,
	bounties,
	onStart,
	onContinue,
	onBuyUpgrade,
	onResetProgress,
}: {
	bestStage: number;
	highScore: number;
	coins: number;
	levels: MetaUpgradeLevels;
	winStreak: number;
	badges: BadgeUnlocked;
	treeUnlocked: number;
	treeTotal: number;
	onOpenTree: () => void;
	bounties: readonly Bounty[];
	onStart: () => void;
	onContinue: () => void;
	onBuyUpgrade: (id: MetaUpgradeId) => void;
	onResetProgress: () => void;
}) => {
	const previewStage = bestStage >= 2 ? bestStage : 1;
	const previewBiome = biomeForStage(previewStage);
	return (
		<>
			<p className="crowd-card__eyebrow">Auto-shooter lane run</p>
			<h1 id="crowd-overlay-title">Crowd Runner</h1>
			<p className="crowd-card__body">
				Steer a growing squad down the lane, shoot gates before you pass them
				and topple the stage boss.
			</p>
			<div
				className="crowd-biome-chip"
				style={{ borderColor: previewBiome.accent }}
			>
				<span
					className="crowd-biome-chip__dot"
					style={{ background: previewBiome.accent }}
					aria-hidden="true"
				/>
				<span>
					Stage {previewStage} · {previewBiome.name}
				</span>
			</div>
			<StreakBadge streak={winStreak} />
			<ScoreStats bestStage={bestStage} highScore={highScore} />
			<BountyPanel bounties={bounties} />
			<OverlayAction
				label="Play"
				hint={
					<>
						Press <kbd>Space</kbd> or <kbd>Enter</kbd> · <kbd>M</kbd> mutes
						sound
					</>
				}
				onClick={onStart}
				secondaryLabel={
					bestStage >= 2 ? `Continue Stage ${bestStage}` : undefined
				}
				onSecondary={bestStage >= 2 ? onContinue : undefined}
			/>
			<TreeButton
				unlocked={treeUnlocked}
				total={treeTotal}
				onOpen={onOpenTree}
			/>
			<MetaUpgradePanel
				coins={coins}
				levels={levels}
				onBuyUpgrade={onBuyUpgrade}
			/>
			<BadgeStrip unlocked={badges} />
			<ul className="crowd-guide">
				<li>
					<strong>Steer</strong>
					Drag, <kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd>
				</li>
				<li>
					<strong>Auto-fire</strong>
					Your squad shoots continuously
				</li>
				<li>
					<strong>Gates</strong>
					Shoot gates to raise their value, then pass through
				</li>
				<li>
					<strong>Crates</strong>
					Smash crates and golden cores to evolve your weapon
				</li>
				<li>
					<strong>Fever</strong>
					Chain kills and upgrades to trigger Overdrive
				</li>
				<li>
					<strong>Boss</strong>
					Clear the boss at the end of every stage
				</li>
			</ul>
			<ResetProgressControl onReset={onResetProgress} />
		</>
	);
};

const ScoreStats = ({
	bestStage,
	highScore,
	score,
	squad,
	newBestScore = false,
}: {
	bestStage: number;
	highScore: number;
	score?: number;
	squad?: number;
	newBestScore?: boolean;
}) => (
	<div className="crowd-card__score">
		{score !== undefined ? (
			<span className="crowd-card__stat">
				Score <b>{score}</b>
			</span>
		) : null}
		{squad !== undefined ? (
			<span className="crowd-card__stat">
				Squad <b>{squad}</b>
			</span>
		) : null}
		<span className="crowd-card__stat">
			Best stage <b>{bestStage}</b>
		</span>
		<span
			className={
				newBestScore
					? "crowd-card__stat crowd-card__stat--best crowd-card__stat--best-beaten"
					: "crowd-card__stat crowd-card__stat--best"
			}
		>
			High score <b>{highScore}</b>
		</span>
	</div>
);

const WonOverlay = ({
	hud,
	bestStage,
	highScore,
	coins,
	levels,
	winStreak,
	newBest,
	treeUnlocked,
	treeTotal,
	onOpenTree,
	goalHint,
	onNextStage,
	onBuyUpgrade,
}: {
	hud: HudState;
	bestStage: number;
	highScore: number;
	coins: number;
	levels: MetaUpgradeLevels;
	winStreak: number;
	newBest: BestFlags;
	treeUnlocked: number;
	treeTotal: number;
	onOpenTree: () => void;
	goalHint: string;
	onNextStage: () => void;
	onBuyUpgrade: (id: MetaUpgradeId) => void;
}) => (
	<>
		<p className="crowd-card__eyebrow">
			Stage {hud.stage} cleared · {hud.biome}
		</p>
		<h2 id="crowd-overlay-title">Stage boss down!</h2>
		<p className="crowd-card__body">
			The lane belongs to your squad. Keep your upgrades and push into the next
			stage.
		</p>
		<BestBadges newBest={newBest} />
		<StreakBadge streak={winStreak} showBonus />
		<ScoreStats
			score={hud.score}
			squad={hud.squad}
			bestStage={bestStage}
			highScore={highScore}
			newBestScore={newBest.score}
		/>
		<RunSummary hud={hud} />
		<GoalHint hint={goalHint} />
		<OverlayAction
			label="Next Stage"
			hint={
				<>
					Press <kbd>Enter</kbd> or <kbd>Space</kbd> · <kbd>R</kbd> restarts run
				</>
			}
			onClick={onNextStage}
		/>
		<TreeButton unlocked={treeUnlocked} total={treeTotal} onOpen={onOpenTree} />
		<MetaUpgradePanel
			coins={coins}
			levels={levels}
			onBuyUpgrade={onBuyUpgrade}
		/>
	</>
);

const LostOverlay = ({
	hud,
	bestStage,
	highScore,
	coins,
	levels,
	newBest,
	treeUnlocked,
	treeTotal,
	onOpenTree,
	goalHint,
	onRestart,
	onBuyUpgrade,
}: {
	hud: HudState;
	bestStage: number;
	highScore: number;
	coins: number;
	levels: MetaUpgradeLevels;
	newBest: BestFlags;
	treeUnlocked: number;
	treeTotal: number;
	onOpenTree: () => void;
	goalHint: string;
	onRestart: () => void;
	onBuyUpgrade: (id: MetaUpgradeId) => void;
}) => (
	<>
		<p className="crowd-card__eyebrow">
			Stage {hud.stage} · {hud.biome}
		</p>
		<h2 id="crowd-overlay-title">Squad wiped out</h2>
		<p className="crowd-card__body">
			Strengthen the squad through gates and cores, then go again.
		</p>
		<BestBadges newBest={newBest} />
		<ScoreStats
			score={hud.score}
			bestStage={bestStage}
			highScore={highScore}
			newBestScore={newBest.score}
		/>
		<RunSummary hud={hud} />
		<GoalHint hint={goalHint} />
		<OverlayAction
			label="Retry"
			hint={
				<>
					Press <kbd>Enter</kbd> or <kbd>Space</kbd> · <kbd>R</kbd> restarts run
				</>
			}
			onClick={onRestart}
		/>
		<TreeButton unlocked={treeUnlocked} total={treeTotal} onOpen={onOpenTree} />
		<MetaUpgradePanel
			coins={coins}
			levels={levels}
			onBuyUpgrade={onBuyUpgrade}
		/>
	</>
);

export const CrowdFallback = () => (
	<div className="crowd-overlay" role="alert">
		<div className="crowd-card">
			<h1>3D arena unavailable</h1>
			<p className="crowd-card__hint">
				Crowd Runner needs WebGL to draw the lane. Enable hardware acceleration
				or try another browser, then reload.
			</p>
		</div>
	</div>
);

export const CrowdOverlay = ({
	hud,
	bestStage,
	highScore,
	coins,
	levels,
	winStreak,
	newBest,
	badges,
	treeUnlocked,
	treeTotal,
	onOpenTree,
	bounties,
	goalHint,
	onStart,
	onNextStage,
	onRestart,
	onResume,
	onContinue,
	onBuyUpgrade,
	onResetProgress,
}: CrowdOverlayProps) => {
	const dialogRef = useRef<HTMLDialogElement | null>(null);
	const trapFocus = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
		if (event.key !== "Tab") return;
		const dialog = dialogRef.current;
		if (!dialog) return;
		const focusable = dialog.querySelectorAll<HTMLElement>(
			'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
		);
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		if (!first || !last) return;
		const active = document.activeElement;
		if (event.shiftKey) {
			if (active === first || !dialog.contains(active)) {
				event.preventDefault();
				last.focus();
			}
		} else if (active === last || !dialog.contains(active)) {
			event.preventDefault();
			first.focus();
		}
	};
	useEffect(() => {
		if (hud.phase === "playing") return;
		const primary = dialogRef.current?.querySelector<HTMLButtonElement>(
			".crowd-cta--primary",
		);
		primary?.focus();
		return () => {
			if (primary && document.activeElement === primary) primary.blur();
		};
	}, [hud.phase]);
	if (hud.phase === "playing") return null;
	return (
		<dialog
			ref={dialogRef}
			open
			className="crowd-overlay"
			aria-modal="true"
			aria-labelledby="crowd-overlay-title"
			onKeyDown={trapFocus}
		>
			<div className="crowd-card">
				{hud.phase === "paused" ? (
					<PausedOverlay onResume={onResume} onRestart={onRestart} />
				) : null}
				{hud.phase === "ready" ? (
					<ReadyOverlay
						bestStage={bestStage}
						highScore={highScore}
						coins={coins}
						levels={levels}
						winStreak={winStreak}
						badges={badges}
						treeUnlocked={treeUnlocked}
						treeTotal={treeTotal}
						onOpenTree={onOpenTree}
						bounties={bounties}
						onStart={onStart}
						onContinue={onContinue}
						onBuyUpgrade={onBuyUpgrade}
						onResetProgress={onResetProgress}
					/>
				) : null}
				{hud.phase === "won" ? (
					<WonOverlay
						hud={hud}
						bestStage={bestStage}
						highScore={highScore}
						coins={coins}
						levels={levels}
						winStreak={winStreak}
						newBest={newBest}
						treeUnlocked={treeUnlocked}
						treeTotal={treeTotal}
						onOpenTree={onOpenTree}
						goalHint={goalHint}
						onNextStage={onNextStage}
						onBuyUpgrade={onBuyUpgrade}
					/>
				) : null}
				{hud.phase === "lost" ? (
					<LostOverlay
						hud={hud}
						bestStage={bestStage}
						highScore={highScore}
						coins={coins}
						levels={levels}
						newBest={newBest}
						treeUnlocked={treeUnlocked}
						treeTotal={treeTotal}
						onOpenTree={onOpenTree}
						goalHint={goalHint}
						onRestart={onRestart}
						onBuyUpgrade={onBuyUpgrade}
					/>
				) : null}
			</div>
		</dialog>
	);
};
