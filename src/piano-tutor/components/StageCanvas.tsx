import { useEffect, useId, useMemo, useRef } from "react";
import { prefersReducedMotion } from "../../shared";
import {
	type Hand,
	type KeyboardLayout,
	keyboardLayout,
	type PieceSlice,
	pitchLetter,
} from "../pieces";
import type {
	PracticeEngine,
	StepStatus,
	TimingCounts,
	TimingVerdict,
} from "../practice-engine";

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const HAND_LEGEND_FONT = `600 10px ${FONT_STACK}`;
const TIMING_LEGEND_FONT = `600 9px ${FONT_STACK}`;
const VISIBLE_BEATS = 6;
const HIT_MARGIN = 14;
const RIPPLE_MS = 420;
const RIPPLE_COLOR = {
	onTime: "70, 207, 149",
	early: "255, 184, 77",
	late: "255, 184, 77",
	miss: "255, 107, 122",
} as const;

type StrikeRipple = {
	readonly midis: readonly number[];
	readonly kind: "hit" | "miss";
	readonly timing: TimingVerdict | null;
	readonly startedAt: number;
};

type StageEffects = {
	statuses: StepStatus[];
	ripples: StrikeRipple[];
};

const rippleColor = (ripple: StrikeRipple): string => {
	if (ripple.kind === "miss") return RIPPLE_COLOR.miss;
	if (ripple.timing === "early") return RIPPLE_COLOR.early;
	if (ripple.timing === "late") return RIPPLE_COLOR.late;
	return RIPPLE_COLOR.onTime;
};

const rippleDirection = (ripple: StrikeRipple): -1 | 0 | 1 => {
	if (ripple.kind !== "hit") return 0;
	if (ripple.timing === "early") return -1;
	if (ripple.timing === "late") return 1;
	return 0;
};

const drawChevron = (
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	direction: -1 | 1,
	halfWidth: number,
	halfHeight: number,
) => {
	ctx.beginPath();
	if (direction < 0) {
		ctx.moveTo(cx - halfWidth, cy + halfHeight);
		ctx.lineTo(cx, cy - halfHeight);
		ctx.lineTo(cx + halfWidth, cy + halfHeight);
	} else {
		ctx.moveTo(cx - halfWidth, cy - halfHeight);
		ctx.lineTo(cx, cy + halfHeight);
		ctx.lineTo(cx + halfWidth, cy - halfHeight);
	}
	ctx.stroke();
};

const drawRippleChevron = (
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	direction: -1 | 1,
	rgb: string,
	alpha: number,
) => {
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.strokeStyle = `rgba(10, 11, 16, ${0.6 * alpha})`;
	ctx.lineWidth = 5.2;
	drawChevron(ctx, cx, cy, direction, 7, 3.8);
	ctx.strokeStyle = `rgba(${rgb}, ${0.95 * alpha})`;
	ctx.lineWidth = 3;
	drawChevron(ctx, cx, cy, direction, 7, 3.8);
};

const trackStrikeRipples = (
	slice: PieceSlice,
	statuses: readonly StepStatus[],
	timings: readonly (TimingVerdict | null)[],
	effects: StageEffects,
	now: number,
) => {
	for (let index = 0; index < statuses.length; index++) {
		const current = statuses[index] ?? "pending";
		const previous = effects.statuses[index] ?? "pending";
		if (current === previous) continue;
		if (current !== "hit" && current !== "missed") continue;
		const step = slice.steps[index];
		if (!step || step.midis.length === 0) continue;
		effects.ripples.push({
			midis: step.midis,
			kind: current === "hit" ? "hit" : "miss",
			timing: current === "hit" ? (timings[index] ?? null) : null,
			startedAt: now,
		});
	}
	effects.statuses = Array.from(statuses);
	for (let index = effects.ripples.length - 1; index >= 0; index--) {
		const ripple = effects.ripples[index];
		if (ripple && now - ripple.startedAt > RIPPLE_MS) {
			effects.ripples.splice(index, 1);
		}
	}
};

const paintStrikeRipples = (
	ctx: CanvasRenderingContext2D,
	width: number,
	hitY: number,
	layout: KeyboardLayout,
	ripples: readonly StrikeRipple[],
	now: number,
	reducedMotion: boolean,
) => {
	if (ripples.length === 0) return;
	ctx.save();
	for (const ripple of ripples) {
		const progress = Math.max(
			0,
			Math.min(1, (now - ripple.startedAt) / RIPPLE_MS),
		);
		const rgb = rippleColor(ripple);
		const direction = rippleDirection(ripple);
		for (const midi of ripple.midis) {
			const lane = layout.lanes.get(midi);
			if (!lane) continue;
			const cx = (lane.x + lane.width / 2) * width;
			const laneW = Math.max(10, lane.width * width);
			if (reducedMotion) {
				ctx.fillStyle = `rgba(${rgb}, 0.85)`;
				ctx.beginPath();
				ctx.roundRect(cx - laneW * 0.7, hitY - 3, laneW * 1.4, 6, 3);
				ctx.fill();
				if (direction !== 0) {
					drawRippleChevron(
						ctx,
						cx,
						direction < 0 ? hitY - 20 : hitY + 7,
						direction,
						rgb,
						1,
					);
				}
				continue;
			}
			const eased = 1 - (1 - progress) * (1 - progress);
			const alpha = 1 - progress;
			const spread = laneW * 0.4 + 26 * eased;
			ctx.fillStyle = `rgba(${rgb}, ${0.55 * alpha})`;
			ctx.beginPath();
			ctx.roundRect(cx - laneW * 0.75, hitY - 1.5, laneW * 1.5, 3, 1.5);
			ctx.fill();
			ctx.strokeStyle = `rgba(${rgb}, ${0.9 * alpha})`;
			ctx.lineWidth = 2.5;
			ctx.beginPath();
			ctx.ellipse(
				cx,
				hitY,
				Math.max(6, laneW * 0.55) + spread,
				4 + 14 * eased,
				0,
				0,
				Math.PI * 2,
			);
			ctx.stroke();
			ctx.fillStyle = `rgba(${rgb}, ${0.3 * alpha})`;
			ctx.beginPath();
			ctx.ellipse(
				cx,
				hitY,
				Math.max(6, laneW * 0.45) + spread * 0.5,
				3 + 8 * eased,
				0,
				0,
				Math.PI * 2,
			);
			ctx.fill();
			if (direction !== 0) {
				drawRippleChevron(
					ctx,
					cx,
					direction < 0 ? hitY - 20 - 6 * eased : hitY + 7,
					direction,
					rgb,
					alpha,
				);
			}
		}
	}
	ctx.restore();
};

type NotePaint = {
	readonly fill: string;
	readonly ink: string;
	readonly glow: number;
	readonly alpha: number;
	readonly outline?: string;
};

const HAND_STYLE: Readonly<
	Record<
		Hand,
		{ readonly fill: string; readonly ink: string; readonly label: string }
	>
> = {
	right: { fill: "#c9b0ff", ink: "#17122a", label: "Right" },
	left: { fill: "#7ed7ff", ink: "#06202a", label: "Left" },
};

const notePaint = (
	status: StepStatus,
	hand: Hand,
	emphasize: boolean,
	pulse: number,
): NotePaint => {
	if (status === "hit" || status === "auto") {
		return {
			fill: "#46cf95",
			ink: "#062017",
			glow: 0,
			alpha: status === "auto" ? 0.86 : 1,
		};
	}
	if (status === "missed") {
		return { fill: "#ff6b7a", ink: "#2a070c", glow: 0, alpha: 0.9 };
	}
	const style = HAND_STYLE[hand];
	if (emphasize) {
		return {
			fill: "#ffd166",
			ink: "#221804",
			glow: 14 + 8 * pulse,
			alpha: 1,
			outline: style.fill,
		};
	}
	return {
		fill: style.fill,
		ink: style.ink,
		glow: 0,
		alpha: 1,
	};
};

type HandLegend = {
	readonly rightWidth: number;
	readonly leftWidth: number;
};

const handLegendCache = new WeakMap<CanvasRenderingContext2D, HandLegend>();

const handLegendFor = (ctx: CanvasRenderingContext2D): HandLegend => {
	const cached = handLegendCache.get(ctx);
	if (cached) return cached;
	const entry: HandLegend = {
		rightWidth: ctx.measureText(HAND_STYLE.right.label).width,
		leftWidth: ctx.measureText(HAND_STYLE.left.label).width,
	};
	handLegendCache.set(ctx, entry);
	return entry;
};

const paintHandLegendEntry = (
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	swatch: number,
	labelGap: number,
	gap: number,
	hand: Hand,
	textWidth: number,
): number => {
	const style = HAND_STYLE[hand];
	ctx.fillStyle = style.fill;
	ctx.beginPath();
	ctx.arc(cx + swatch / 2, cy, swatch / 2, 0, Math.PI * 2);
	ctx.fill();
	let nextX = cx + swatch + labelGap;
	ctx.fillStyle = "#eceaf7";
	ctx.fillText(style.label, nextX, cy);
	nextX += textWidth + gap;
	return nextX;
};

const paintHandLegend = (
	ctx: CanvasRenderingContext2D,
	width: number,
): number => {
	ctx.save();
	ctx.font = HAND_LEGEND_FONT;
	const legend = handLegendFor(ctx);
	const padX = 8;
	const gap = 8;
	const swatch = 7;
	const labelGap = 5;
	const height = 22;
	const contentWidth =
		2 * (swatch + labelGap) + legend.rightWidth + legend.leftWidth + gap;
	const boxWidth = padX * 2 + contentWidth;
	if (boxWidth + 16 > width) {
		ctx.restore();
		return 0;
	}
	const x = 8;
	const y = 8;
	ctx.fillStyle = "rgba(11, 12, 18, 0.8)";
	ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.roundRect(x + 0.5, y + 0.5, boxWidth, height, 11);
	ctx.fill();
	ctx.stroke();
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	const cy = y + height / 2 + 0.5;
	let cx = x + padX;
	cx = paintHandLegendEntry(
		ctx,
		cx,
		cy,
		swatch,
		labelGap,
		gap,
		"right",
		legend.rightWidth,
	);
	paintHandLegendEntry(
		ctx,
		cx,
		cy,
		swatch,
		labelGap,
		gap,
		"left",
		legend.leftWidth,
	);
	ctx.restore();
	return boxWidth;
};

type TimingLegend = {
	readonly onTime: number;
	readonly early: number;
	readonly late: number;
	readonly onTimeLabel: string;
	readonly earlyLabel: string;
	readonly lateLabel: string;
	readonly onTimeWidth: number;
	readonly earlyWidth: number;
	readonly lateWidth: number;
};

const TIMING_LEGEND_COLOR = {
	onTime: `rgb(${RIPPLE_COLOR.onTime})`,
	early: `rgb(${RIPPLE_COLOR.early})`,
	late: `rgb(${RIPPLE_COLOR.late})`,
} as const;

const timingLegendCache = new WeakMap<CanvasRenderingContext2D, TimingLegend>();

const timingLegendFor = (
	ctx: CanvasRenderingContext2D,
	timing: TimingCounts,
): TimingLegend => {
	const cached = timingLegendCache.get(ctx);
	if (
		cached &&
		cached.onTime === timing.onTime &&
		cached.early === timing.early &&
		cached.late === timing.late
	) {
		return cached;
	}
	const onTimeLabel = `${timing.onTime} on time`;
	const earlyLabel = `${timing.early} early`;
	const lateLabel = `${timing.late} late`;
	const entry: TimingLegend = {
		onTime: timing.onTime,
		early: timing.early,
		late: timing.late,
		onTimeLabel,
		earlyLabel,
		lateLabel,
		onTimeWidth: ctx.measureText(onTimeLabel).width,
		earlyWidth: ctx.measureText(earlyLabel).width,
		lateWidth: ctx.measureText(lateLabel).width,
	};
	timingLegendCache.set(ctx, entry);
	return entry;
};

const paintTimingLegendEntry = (
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	iconWidth: number,
	labelGap: number,
	gap: number,
	label: string,
	textWidth: number,
	color: string,
	direction: -1 | 0 | 1,
): number => {
	ctx.strokeStyle = color;
	ctx.lineWidth = 1.8;
	const iconCx = cx + iconWidth / 2;
	if (direction === 0) {
		ctx.beginPath();
		ctx.ellipse(iconCx, cy, iconWidth / 2 - 0.5, 2.3, 0, 0, Math.PI * 2);
		ctx.stroke();
	} else {
		drawChevron(ctx, iconCx, cy, direction, 3, 2.2);
	}
	let nextX = cx + iconWidth + labelGap;
	ctx.fillStyle = "#eceaf7";
	ctx.fillText(label, nextX, cy);
	nextX += textWidth + gap;
	return nextX;
};

const paintTimingLegend = (
	ctx: CanvasRenderingContext2D,
	width: number,
	handLegendWidth: number,
	timing: TimingCounts,
) => {
	ctx.save();
	ctx.font = TIMING_LEGEND_FONT;
	const legend = timingLegendFor(ctx, timing);
	const padX = 6;
	const gap = 6;
	const iconWidth = 7;
	const labelGap = 4;
	const height = 22;
	const contentWidth =
		3 * (iconWidth + labelGap) +
		legend.onTimeWidth +
		legend.earlyWidth +
		legend.lateWidth +
		gap * 2;
	const boxWidth = padX * 2 + contentWidth;
	if (boxWidth + 16 > width) {
		ctx.restore();
		return;
	}
	const x = width - 8 - boxWidth;
	const y = handLegendWidth > 0 && x < 8 + handLegendWidth + 6 ? 8 + 22 + 4 : 8;
	ctx.fillStyle = "rgba(11, 12, 18, 0.8)";
	ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.roundRect(x + 0.5, y + 0.5, boxWidth, height, 11);
	ctx.fill();
	ctx.stroke();
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	const cy = y + height / 2 + 0.5;
	let cx = x + padX;
	cx = paintTimingLegendEntry(
		ctx,
		cx,
		cy,
		iconWidth,
		labelGap,
		gap,
		legend.onTimeLabel,
		legend.onTimeWidth,
		TIMING_LEGEND_COLOR.onTime,
		0,
	);
	cx = paintTimingLegendEntry(
		ctx,
		cx,
		cy,
		iconWidth,
		labelGap,
		gap,
		legend.earlyLabel,
		legend.earlyWidth,
		TIMING_LEGEND_COLOR.early,
		-1,
	);
	paintTimingLegendEntry(
		ctx,
		cx,
		cy,
		iconWidth,
		labelGap,
		gap,
		legend.lateLabel,
		legend.lateWidth,
		TIMING_LEGEND_COLOR.late,
		1,
	);
	ctx.restore();
};

const paintStage = (
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	slice: PieceSlice,
	layout: KeyboardLayout,
	engine: PracticeEngine,
	reducedMotion: boolean,
	beatsPerBar: number,
	showLegend: boolean,
	effects: StageEffects,
) => {
	const timeBeats = engine.getTimeBeats();
	const status = engine.getStatus();
	const mode = engine.getMode();
	const runKind = engine.getRunKind();
	const stepIndex = engine.getStepIndex();
	const statuses = engine.getStepStatuses();
	const timings = engine.getStepTimings();
	const waiting = engine.isWaiting();
	const now = performance.now();
	trackStrikeRipples(slice, statuses, timings, effects, now);
	const hitY = height - HIT_MARGIN;
	const pxPerBeat = hitY / VISIBLE_BEATS;

	const background = ctx.createLinearGradient(0, 0, 0, height);
	background.addColorStop(0, "#14151c");
	background.addColorStop(1, "#1c1f28");
	ctx.fillStyle = background;
	ctx.fillRect(0, 0, width, height);

	for (const key of layout.white) {
		const x = Math.round(key.x * width) + 0.5;
		ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, height);
		ctx.stroke();
	}

	if (beatsPerBar > 0) {
		ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
		ctx.lineWidth = 1;
		const firstBeat = Math.max(0, Math.floor(timeBeats) - 1);
		const lastBeat = Math.ceil(timeBeats + VISIBLE_BEATS) + 1;
		for (let beat = firstBeat; beat <= lastBeat; beat++) {
			if (beat > slice.lengthBeats + 1e-6) break;
			if (((beat % beatsPerBar) + beatsPerBar) % beatsPerBar === 0) continue;
			const y = hitY - (beat - timeBeats) * pxPerBeat;
			if (y < 0 || y > hitY - 3) continue;
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(width, y);
			ctx.stroke();
		}
	}

	ctx.font = `600 11px ${FONT_STACK}`;
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	for (const line of slice.barLines) {
		const y = hitY - (line.beat - timeBeats) * pxPerBeat;
		if (y < 16 || y > hitY - 3) continue;
		ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(width, y);
		ctx.stroke();
		ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
		ctx.fillText(`Bar ${line.bar}`, 8, y - 5);
	}

	const glow = ctx.createLinearGradient(0, hitY - 72, 0, hitY);
	glow.addColorStop(0, "rgba(255, 209, 102, 0)");
	glow.addColorStop(1, "rgba(255, 209, 102, 0.16)");
	ctx.fillStyle = glow;
	ctx.fillRect(0, hitY - 72, width, 72);
	ctx.fillStyle = "#ffd166";
	ctx.fillRect(0, hitY - 1, width, 2.5);

	const expectedIndex = status === "finished" ? -1 : stepIndex;
	const pulse = reducedMotion
		? 0.5
		: 0.5 + 0.5 * Math.sin(performance.now() / 170);

	for (let index = 0; index < slice.steps.length; index++) {
		const step = slice.steps[index];
		if (!step) continue;
		const stepStatus: StepStatus = statuses[index] ?? "pending";
		const yBottom = hitY - (step.beat - timeBeats) * pxPerBeat;
		const blockHeight = Math.max(12, step.duration * pxPerBeat);
		const yTop = yBottom - blockHeight;
		if (yBottom < -8 || yTop > height + 8) continue;
		const approaching = step.beat - timeBeats;
		const emphasize =
			index === expectedIndex &&
			status !== "finished" &&
			(status === "idle" ||
				status === "paused" ||
				(status === "playing" &&
					((mode === "wait" && runKind === "practice" && waiting) ||
						(mode === "follow" &&
							runKind === "practice" &&
							(waiting || (approaching <= 0.9 && approaching >= -0.4))) ||
						(mode === "tempo" && approaching <= 0.9 && approaching >= -0.4))) ||
				(runKind === "demo" && approaching <= 0.9 && approaching >= -0.1));
		const noteBlockHeight = (duration: number) =>
			Math.max(12, duration * pxPerBeat);
		for (const [midiIndex, midi] of step.midis.entries()) {
			const lane = layout.lanes.get(midi);
			if (!lane) continue;
			const x = lane.x * width + 1.5;
			const blockWidth = lane.width * width - 3;
			const radius = Math.min(9, blockWidth * 0.3, blockHeight * 0.35);
			const paint = notePaint(
				stepStatus,
				step.hands[midiIndex] ?? "right",
				emphasize,
				pulse,
			);
			ctx.save();
			ctx.globalAlpha = paint.alpha;
			ctx.fillStyle = paint.fill;
			if (paint.glow > 0) {
				ctx.shadowColor = `rgba(255, 209, 102, ${0.35 + 0.35 * pulse})`;
				ctx.shadowBlur = paint.glow;
			}
			const bodyTop =
				yBottom - noteBlockHeight(step.durations[midiIndex] ?? step.duration);
			ctx.beginPath();
			ctx.roundRect(
				x,
				bodyTop,
				blockWidth,
				noteBlockHeight(step.durations[midiIndex] ?? step.duration),
				radius,
			);
			ctx.fill();
			if (paint.outline) {
				ctx.shadowBlur = 0;
				ctx.strokeStyle = paint.outline;
				ctx.lineWidth = 2.5;
				ctx.stroke();
			}
			ctx.restore();

			if (
				blockWidth >= 13 &&
				noteBlockHeight(step.durations[midiIndex] ?? step.duration) >= 12 &&
				yBottom > 12
			) {
				const fontSize = Math.max(
					9,
					Math.min(
						15,
						blockWidth * 0.52,
						noteBlockHeight(step.durations[midiIndex] ?? step.duration) * 0.6,
					),
				);
				const labelY = Math.min(
					height - 10,
					Math.max(
						10,
						bodyTop +
							noteBlockHeight(step.durations[midiIndex] ?? step.duration) / 2,
					),
				);
				ctx.fillStyle = paint.ink;
				ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(pitchLetter(midi), x + blockWidth / 2, labelY);
			}
		}
	}

	paintStrikeRipples(
		ctx,
		width,
		hitY,
		layout,
		effects.ripples,
		now,
		reducedMotion,
	);
	const handLegendWidth = showLegend ? paintHandLegend(ctx, width) : 0;
	if (mode === "tempo" && runKind !== "demo") {
		paintTimingLegend(ctx, width, handLegendWidth, engine.getTiming());
	}

	if (status === "playing" && timeBeats < 0) {
		const remaining = Math.ceil(-timeBeats);
		ctx.save();
		ctx.fillStyle = "rgba(8, 9, 13, 0.45)";
		ctx.fillRect(0, 0, width, height);
		ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
		ctx.font = `700 76px ${FONT_STACK}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(String(remaining), width / 2, height / 2 - 14);
		ctx.font = `500 14px ${FONT_STACK}`;
		ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
		ctx.fillText(
			runKind === "demo" ? "Listen — starting now" : "Get ready — count-in",
			width / 2,
			height / 2 + 48,
		);
		ctx.restore();
	}
};

type StageCanvasProps = {
	readonly slice: PieceSlice;
	readonly low: number;
	readonly high: number;
	readonly beatsPerBar: number;
	readonly engine: PracticeEngine;
	readonly timing: TimingCounts;
	readonly sectionLabel?: string;
	readonly keepTime?: boolean;
};

export const StageCanvas = ({
	slice,
	low,
	high,
	beatsPerBar,
	engine,
	timing,
	sectionLabel,
	keepTime = false,
}: StageCanvasProps) => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const timingId = useId();
	const layout = useMemo(() => keyboardLayout(low, high), [low, high]);
	const hasBothHands = useMemo(() => {
		let left = false;
		let right = false;
		for (const step of slice.steps) {
			for (const hand of step.hands) {
				if (hand === "left") left = true;
				else right = true;
			}
		}
		return left && right;
	}, [slice]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		let width = 0;
		let height = 0;
		let dpr = 1;

		const resize = () => {
			const rect = canvas.getBoundingClientRect();
			dpr = Math.min(2, window.devicePixelRatio || 1);
			width = rect.width;
			height = rect.height;
			canvas.width = Math.max(1, Math.round(width * dpr));
			canvas.height = Math.max(1, Math.round(height * dpr));
		};
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		resize();

		let reducedMotion = prefersReducedMotion();
		const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		const onMotionChange = (event: MediaQueryListEvent) => {
			reducedMotion = event.matches;
		};
		motionQuery.addEventListener("change", onMotionChange);
		const effects: StageEffects = { statuses: [], ripples: [] };
		let raf = 0;
		const loop = () => {
			if (width > 0 && height > 0) {
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				paintStage(
					ctx,
					width,
					height,
					slice,
					layout,
					engine,
					reducedMotion,
					beatsPerBar,
					hasBothHands,
					effects,
				);
			}
			raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
			motionQuery.removeEventListener("change", onMotionChange);
		};
	}, [slice, layout, engine, beatsPerBar, hasBothHands]);

	return (
		<>
			<canvas
				ref={canvasRef}
				className="pt-canvas"
				role="img"
				aria-describedby={keepTime ? timingId : undefined}
				aria-label={`Falling notes for ${sectionLabel ?? "the current section"}${
					hasBothHands
						? ". Violet notes are the right hand; blue notes are the left hand"
						: ""
				}${
					keepTime
						? ". In Keep time: a green ellipse means an on-time hit, an amber upward chevron means early, and an amber downward chevron means late"
						: ""
				}`}
			/>
			{keepTime ? (
				<span id={timingId} className="sr-only">
					Timing so far: {timing.onTime} on time, {timing.early} early,{" "}
					{timing.late} late.
				</span>
			) : null}
		</>
	);
};
