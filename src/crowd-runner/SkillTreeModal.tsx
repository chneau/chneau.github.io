import { X } from "lucide-react";
import type {
	KeyboardEvent as ReactKeyboardEvent,
	PointerEvent as ReactPointerEvent,
} from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	canUnlockSkillNode,
	SKILL_BY_ID,
	SKILL_NODES,
	type SkillNode,
	totalSkillCost,
} from "./skill-tree";

type SkillEdge = {
	from: string;
	to: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	branch: SkillNode["branch"];
};

const BRANCH_COLORS: Record<SkillNode["branch"], string> = {
	core: "#ffe27a",
	squad: "#39e08a",
	ballistics: "#7fe3ff",
	fortune: "#c084fc",
};

const BRANCH_LABELS: Record<SkillNode["branch"], string> = {
	core: "Core",
	squad: "Squad",
	ballistics: "Ballistics",
	fortune: "Fortune",
};

const SKILL_NODE_MAP = new Map(SKILL_NODES.map((node) => [node.id, node]));

const SKILL_EDGES: SkillEdge[] = [];
for (const node of SKILL_NODES) {
	for (const requirement of node.requires) {
		const source = SKILL_NODE_MAP.get(requirement);
		if (!source) continue;
		SKILL_EDGES.push({
			from: source.id,
			to: node.id,
			x1: source.x,
			y1: source.y,
			x2: node.x,
			y2: node.y,
			branch: node.branch,
		});
	}
}

const NodeShape = ({ node }: { node: SkillNode }) => {
	if (node.tier === "notable") {
		return (
			<polygon
				className="crowd-skill-node__shape"
				points="0,-18 18,0 0,18 -18,0"
			/>
		);
	}
	if (node.tier === "keystone") {
		return (
			<polygon
				className="crowd-skill-node__shape"
				points="0,-20 17,-10 17,10 0,20 -17,10 -17,-10"
			/>
		);
	}
	return (
		<circle
			className="crowd-skill-node__shape"
			r={node.tier === "start" ? 17 : 11}
		/>
	);
};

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
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		panX: number;
		panY: number;
	} | null>(null);
	const [pan, setPan] = useState({ x: 0, y: 0 });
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

	const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
		if (event.button !== 0 && event.pointerType === "mouse") return;
		if (
			event.target instanceof Element &&
			event.target.closest("[data-skill-node]")
		) {
			return;
		}
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			panX: pan.x,
			panY: pan.y,
		};
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			dragRef.current = null;
		}
	};

	const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		setPan({
			x: drag.panX + (event.clientX - drag.startX),
			y: drag.panY + (event.clientY - drag.startY),
		});
	};

	const endDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		dragRef.current = null;
		try {
			event.currentTarget.releasePointerCapture(event.pointerId);
		} catch {}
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
				<div className="crowd-skill-body">
					<div className="crowd-skill-canvas">
						<svg
							className="crowd-skill-svg"
							viewBox="-380 -360 760 470"
							onPointerDown={onPointerDown}
							onPointerMove={onPointerMove}
							onPointerUp={endDrag}
							onPointerCancel={endDrag}
							onLostPointerCapture={() => {
								dragRef.current = null;
							}}
						>
							<title>Passive skill tree graph</title>
							<g transform={`translate(${pan.x} ${pan.y})`}>
								{SKILL_EDGES.map((edge) => {
									const edgeState = unlockedSet.has(edge.to)
										? "unlocked"
										: unlockedSet.has(edge.from) && reachableSet.has(edge.to)
											? "reachable"
											: "locked";
									return (
										<line
											key={`${edge.from}-${edge.to}`}
											className={`crowd-skill-edge crowd-skill-edge--${edgeState}`}
											x1={edge.x1}
											y1={edge.y1}
											x2={edge.x2}
											y2={edge.y2}
											style={{ color: BRANCH_COLORS[edge.branch] }}
										/>
									);
								})}
								{SKILL_NODES.map((node) => {
									const isUnlocked = unlockedSet.has(node.id);
									const isReachable = reachableSet.has(node.id);
									const nodeState = isUnlocked
										? "unlocked"
										: isReachable
											? "reachable"
											: "locked";
									const selectedClass =
										selectedId === node.id ? " crowd-skill-node--selected" : "";
									return (
										<g
											key={node.id}
											className={`crowd-skill-node crowd-skill-node--${node.tier} crowd-skill-node--${nodeState}${selectedClass}`}
											style={{ color: BRANCH_COLORS[node.branch] }}
											transform={`translate(${node.x} ${node.y})`}
										>
											<title>
												{node.label} — {node.description}
											</title>
											<NodeShape node={node} />
											{node.tier === "notable" || node.tier === "keystone" ? (
												<text className="crowd-skill-node__label" y={30}>
													{node.label}
												</text>
											) : null}
											<foreignObject x={-26} y={-26} width={52} height={52}>
												<button
													type="button"
													className="crowd-skill-node-hit"
													data-skill-node={node.id}
													aria-label={`${node.label}, ${node.tier}, ${BRANCH_LABELS[node.branch]}`}
													aria-pressed={selectedId === node.id}
													onClick={() => setSelectedId(node.id)}
												/>
											</foreignObject>
										</g>
									);
								})}
							</g>
						</svg>
						<p className="crowd-skill-hint">Drag to pan · Select a node</p>
					</div>
					<aside className="crowd-skill-inspector" aria-live="polite">
						{selected ? (
							<>
								<div className="crowd-skill-inspector__badges">
									<span className="crowd-skill-tier">{selected.tier}</span>
									<span
										className="crowd-skill-branch"
										style={{ color: BRANCH_COLORS[selected.branch] }}
									>
										{BRANCH_LABELS[selected.branch]}
									</span>
								</div>
								<h3>{selected.label}</h3>
								<p className="crowd-skill-effect">{selected.description}</p>
								<p className="crowd-skill-cost">
									Coin cost:{" "}
									<strong>
										{selected.cost === 0 ? "Free" : selected.cost}
									</strong>
								</p>
								<button
									type="button"
									className="crowd-skill-action"
									disabled={
										selectedUnlocked ||
										!selectedReachable ||
										!selectedAffordable
									}
									onClick={() => onUnlock(selected.id)}
								>
									{selectedUnlocked
										? "Unlocked"
										: selectedReachable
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
				</div>
			</div>
		</dialog>
	);
};
