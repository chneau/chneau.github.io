import { X } from "lucide-react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SkillTreeCanvas } from "./SkillTreeCanvas";
import {
	canUnlockSkillNode,
	computeSkillBonuses,
	SKILL_BY_ID,
	SKILL_NODES,
	type SkillBonuses,
	type SkillNode,
	totalSkillCost,
} from "./skill-tree";
import { SKILL_BRANCH_COLORS, SKILL_BRANCH_LABELS } from "./skill-tree-style";

const formatMultiplier = (multiplier: number) => {
	const delta = Math.round((multiplier - 1) * 100);
	return `${delta >= 0 ? "+" : ""}${delta}%`;
};

const formatBonusItems = (bonuses: SkillBonuses) => {
	const items: string[] = [];
	if (bonuses.startSquad > 0 || bonuses.startSquadMult !== 1) {
		if (bonuses.startSquad > 0 && bonuses.startSquadMult !== 1) {
			items.push(
				`+${bonuses.startSquad} / ${formatMultiplier(bonuses.startSquadMult)} Squad`,
			);
		} else if (bonuses.startSquad > 0) {
			items.push(`+${bonuses.startSquad} Squad`);
		} else {
			items.push(`${formatMultiplier(bonuses.startSquadMult)} Squad`);
		}
	}
	if (bonuses.damageMult !== 1) {
		items.push(`${formatMultiplier(bonuses.damageMult)} DMG`);
	}
	if (bonuses.fireRateMult !== 1) {
		items.push(`${formatMultiplier(bonuses.fireRateMult)} Rate`);
	}
	if (bonuses.critChance !== 0) {
		items.push(`${formatMultiplier(1 + bonuses.critChance)} Crit`);
	}
	if (bonuses.coinMult !== 1) {
		items.push(`${formatMultiplier(bonuses.coinMult)} Coins`);
	}
	if (bonuses.comboWindowMult !== 1) {
		items.push(`${formatMultiplier(bonuses.comboWindowMult)} Combo`);
	}
	if (bonuses.overdriveDurationMult !== 1) {
		items.push(`${formatMultiplier(bonuses.overdriveDurationMult)} Overdrive`);
	}
	if (bonuses.startShield) items.push("Shield");
	return items;
};

const SkillTreeBonuses = ({ items }: { items: string[] }) => (
	<div className="crowd-skill-bonuses">
		<span className="crowd-skill-bonuses__label">Active Bonuses</span>
		{items.length > 0 ? (
			<ul className="crowd-skill-bonuses__list">
				{items.map((item) => (
					<li key={item} className="crowd-skill-bonus-pill">
						{item}
					</li>
				))}
			</ul>
		) : (
			<span className="crowd-skill-bonuses__empty">No active bonuses yet</span>
		)}
	</div>
);

type SkillTreeInspectorProps = {
	selected: SkillNode | undefined;
	unlocked: boolean;
	reachable: boolean;
	affordable: boolean;
	refund: number;
	onUnlock: (id: string) => void;
	onRespec: () => void;
};

const SkillTreeInspector = ({
	selected,
	unlocked,
	reachable,
	affordable,
	refund,
	onUnlock,
	onRespec,
}: SkillTreeInspectorProps) => (
	<aside className="crowd-skill-inspector" aria-live="polite">
		{selected ? (
			<>
				<div className="crowd-skill-inspector__badges">
					<span className="crowd-skill-tier">{selected.tier}</span>
					<span
						className="crowd-skill-branch"
						style={{ color: SKILL_BRANCH_COLORS[selected.branch] }}
					>
						{SKILL_BRANCH_LABELS[selected.branch]}
					</span>
				</div>
				<h3>{selected.label}</h3>
				<p className="crowd-skill-effect">{selected.description}</p>
				<p className="crowd-skill-cost">
					Coin cost:{" "}
					<strong>{selected.cost === 0 ? "Free" : selected.cost}</strong>
				</p>
				<button
					type="button"
					className="crowd-skill-action"
					disabled={unlocked || !reachable || !affordable}
					onClick={() => onUnlock(selected.id)}
				>
					{unlocked
						? "Unlocked"
						: reachable
							? `Unlock (${selected.cost} coins)`
							: "Locked"}
				</button>
				<button
					type="button"
					className="crowd-skill-respec"
					disabled={refund <= 0}
					onClick={onRespec}
				>
					Respec (+{refund} coins)
				</button>
			</>
		) : (
			<p className="crowd-skill-effect">Select a node to inspect it.</p>
		)}
	</aside>
);

export type SkillTreeModalProps = {
	unlocked: readonly string[];
	coins: number;
	onUnlock: (id: string) => void;
	onRespec: () => void;
	onClose: () => void;
};

export const SkillTreeModal = ({
	unlocked,
	coins,
	onUnlock,
	onRespec,
	onClose,
}: SkillTreeModalProps) => {
	const dialogRef = useRef<HTMLDialogElement | null>(null);
	const closeRef = useRef<HTMLButtonElement | null>(null);
	const [selectedId, setSelectedId] = useState("origin");
	const unlockedSet = useMemo(() => new Set(unlocked), [unlocked]);
	const reachableSet = useMemo(() => {
		const reachable = new Set<string>();
		for (const node of SKILL_NODES) {
			if (canUnlockSkillNode(node.id, unlocked)) reachable.add(node.id);
		}
		return reachable;
	}, [unlocked]);
	const refund = useMemo(() => totalSkillCost(unlocked), [unlocked]);
	const selected = SKILL_BY_ID[selectedId];
	const bonuses = useMemo(() => computeSkillBonuses(unlocked), [unlocked]);
	const bonusItems = useMemo(() => formatBonusItems(bonuses), [bonuses]);

	useEffect(() => {
		closeRef.current?.focus();
	}, []);

	const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
		event.stopPropagation();
		if (event.key === "Escape") {
			event.preventDefault();
			onClose();
			return;
		}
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

	const selectedUnlocked = selected ? unlockedSet.has(selected.id) : false;
	const selectedReachable = selected ? reachableSet.has(selected.id) : false;
	const selectedAffordable = selected ? coins >= selected.cost : false;

	return (
		<dialog
			ref={dialogRef}
			open
			className="crowd-skill-modal"
			aria-modal="true"
			aria-labelledby="crowd-skill-title"
			onKeyDown={onKeyDown}
		>
			<div className="crowd-skill-panel">
				<header className="crowd-skill-head">
					<div>
						<p className="crowd-card__eyebrow">Persistent progression</p>
						<h2 id="crowd-skill-title">Passive Skill Tree</h2>
					</div>
					<div className="crowd-skill-head__meta">
						<span className="crowd-skill-coins">
							<span className="crowd-coin" aria-hidden="true" /> {coins} coins
						</span>
						<button
							ref={closeRef}
							type="button"
							className="crowd-skill-close"
							aria-label="Close passive tree"
							onClick={onClose}
						>
							<X size={18} strokeWidth={2.4} />
						</button>
					</div>
				</header>
				<SkillTreeBonuses items={bonusItems} />
				<div className="crowd-skill-body">
					<SkillTreeCanvas
						unlockedSet={unlockedSet}
						reachableSet={reachableSet}
						selectedId={selectedId}
						onSelect={setSelectedId}
					/>
					<SkillTreeInspector
						selected={selected}
						unlocked={selectedUnlocked}
						reachable={selectedReachable}
						affordable={selectedAffordable}
						refund={refund}
						onUnlock={onUnlock}
						onRespec={onRespec}
					/>
				</div>
			</div>
		</dialog>
	);
};
