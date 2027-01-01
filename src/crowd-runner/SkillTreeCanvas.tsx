import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef, useState } from "react";
import { SKILL_NODES, type SkillNode } from "./skill-tree";
import { SKILL_BRANCH_COLORS, SKILL_BRANCH_LABELS } from "./skill-tree-style";

type SkillEdge = {
	from: string;
	to: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	branch: SkillNode["branch"];
};

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.8;

const clampZoom = (value: number) =>
	Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

const SKILL_EDGES = SKILL_NODES.flatMap((node) =>
	node.requires.flatMap((requirement) => {
		const source = SKILL_NODES.find(
			(candidate) => candidate.id === requirement,
		);
		if (!source) return [];
		const edge: SkillEdge = {
			from: source.id,
			to: node.id,
			x1: source.x,
			y1: source.y,
			x2: node.x,
			y2: node.y,
			branch: node.branch,
		};
		return [edge];
	}),
);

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

export type SkillTreeCanvasProps = {
	unlockedSet: ReadonlySet<string>;
	reachableSet: ReadonlySet<string>;
	selectedId: string;
	onSelect: (id: string) => void;
};

export const SkillTreeCanvas = ({
	unlockedSet,
	reachableSet,
	selectedId,
	onSelect,
}: SkillTreeCanvasProps) => {
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		panX: number;
		panY: number;
	} | null>(null);
	const [pan, setPan] = useState({ x: 0, y: 0 });
	const [zoom, setZoom] = useState(1);
	const [hoveredId, setHoveredId] = useState<string | null>(null);
	const activeEdgeNodeId = hoveredId ?? selectedId;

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

	const resetView = () => {
		setZoom(1);
		setPan({ x: 0, y: 0 });
	};

	return (
		<div className="crowd-skill-canvas">
			<div className="crowd-skill-zoom">
				<button
					type="button"
					aria-label="Zoom out"
					onClick={() => setZoom((current) => clampZoom(current - 0.15))}
				>
					−
				</button>
				<button
					type="button"
					className="crowd-skill-zoom__reset"
					onClick={resetView}
				>
					Reset View
				</button>
				<button
					type="button"
					aria-label="Zoom in"
					onClick={() => setZoom((current) => clampZoom(current + 0.15))}
				>
					+
				</button>
			</div>
			<svg
				className="crowd-skill-svg"
				viewBox="-380 -360 760 470"
				onWheel={(event) =>
					setZoom((current) =>
						clampZoom(current * (event.deltaY < 0 ? 1.1 : 0.9)),
					)
				}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={endDrag}
				onPointerCancel={endDrag}
				onLostPointerCapture={() => {
					dragRef.current = null;
				}}
			>
				<title>Passive skill tree graph</title>
				<g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
					{SKILL_EDGES.map((edge) => {
						const edgeState = unlockedSet.has(edge.to)
							? "unlocked"
							: unlockedSet.has(edge.from) && reachableSet.has(edge.to)
								? "reachable"
								: "locked";
						const edgeActive =
							edge.from === activeEdgeNodeId || edge.to === activeEdgeNodeId;
						return (
							<line
								key={`${edge.from}-${edge.to}`}
								className={`crowd-skill-edge crowd-skill-edge--${edgeState}${edgeActive ? " crowd-skill-edge--active" : ""}`}
								x1={edge.x1}
								y1={edge.y1}
								x2={edge.x2}
								y2={edge.y2}
								style={{ color: SKILL_BRANCH_COLORS[edge.branch] }}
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
								style={{ color: SKILL_BRANCH_COLORS[node.branch] }}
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
										aria-label={`${node.label}, ${node.tier}, ${SKILL_BRANCH_LABELS[node.branch]}`}
										aria-pressed={selectedId === node.id}
										onPointerEnter={() => setHoveredId(node.id)}
										onPointerLeave={() => setHoveredId(null)}
										onFocus={() => setHoveredId(node.id)}
										onBlur={() => setHoveredId(null)}
										onClick={() => onSelect(node.id)}
									/>
								</foreignObject>
							</g>
						);
					})}
				</g>
			</svg>
			<p className="crowd-skill-hint">
				Drag to pan · Scroll to zoom · Select a node
			</p>
		</div>
	);
};
