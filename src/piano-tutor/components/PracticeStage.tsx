import { Badge, Button, Group, Text } from "@mantine/core";
import { Play } from "lucide-react";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { fingerHintsForSteps } from "../fingering";
import {
	beatCountLabel,
	groupSteps,
	type HandMode,
	noteName,
	octaveOf,
	type PhraseRange,
	type Piece,
	type PieceSlice,
	type PracticeStep,
	pitchLetter,
	pulseBeatsOf,
} from "../pieces";
import {
	accuracyOf,
	type PracticeEngine,
	type PracticeSnapshot,
	type TimingCounts,
} from "../practice-engine";
import {
	activeStepOf,
	captionFor,
	leadNoteOf,
	loopHint,
} from "../practice-view";
import { LEARNED_THRESHOLD, starRatingFor } from "../progress";
import { type TrickyCounts, trickyMidis } from "../tricky";
import { StageSheet } from "./EngravedSheet";
import { Keyboard } from "./Keyboard";
import { StageCanvas } from "./StageCanvas";
import { StarRating } from "./StarRating";
import type { PracticeSession } from "./usePracticeSession";

const focusableIn = (dialog: HTMLDialogElement): readonly HTMLElement[] =>
	Array.from(
		dialog.querySelectorAll<HTMLElement>(
			'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
		),
	);

const OverlayDialog = ({
	titleId,
	children,
}: {
	readonly titleId: string;
	readonly children: ReactNode;
}) => {
	const dialogRef = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		const active = document.activeElement;
		const opener =
			active instanceof HTMLElement && active !== document.body
				? active
				: document.querySelector<HTMLElement>(".pt-controls__play");
		dialog.scrollTop = 0;
		dialog.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
		return () => {
			if (!opener?.isConnected) return;
			window.requestAnimationFrame(() => {
				if (opener.isConnected) opener.focus();
			});
		};
	}, []);
	const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
		if (event.key !== "Tab") return;
		const items = focusableIn(event.currentTarget);
		const first = items[0];
		const last = items[items.length - 1];
		if (!first || !last) return;
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	};
	return (
		<div className="pt-overlay">
			<dialog
				open
				ref={dialogRef}
				className="pt-overlay__card"
				aria-modal="true"
				aria-labelledby={titleId}
				onKeyDown={onKeyDown}
			>
				{children}
			</dialog>
		</div>
	);
};

const PausedOverlay = ({ onResume }: { readonly onResume: () => void }) => (
	<OverlayDialog titleId="pt-paused-title">
		<Text id="pt-paused-title" fw={700} fz="lg">
			Paused
		</Text>
		<Text size="sm" c="dimmed">
			Your place is kept — press Space, Esc or Carry on to keep going.
		</Text>
		<Button
			mt="md"
			onClick={onResume}
			aria-keyshortcuts="Space Escape"
			leftSection={<Play size={16} />}
		>
			Carry on
		</Button>
	</OverlayDialog>
);

const DemoFinishedOverlay = ({
	range,
	onPlay,
	onListen,
}: {
	readonly range: PhraseRange;
	readonly onPlay: () => void;
	readonly onListen: () => void;
}) => (
	<OverlayDialog titleId="pt-demo-title">
		<Text id="pt-demo-title" fw={700} fz="lg">
			That was{" "}
			{range.label === "Whole piece"
				? "the whole piece"
				: range.label.toLowerCase()}
		</Text>
		<Text size="sm" c="dimmed" mt={4}>
			Now play it yourself — the notes are the same.
		</Text>
		<Group justify="center" mt="md" gap="xs">
			<Button
				onClick={onPlay}
				title="Play it yourself (Space)"
				aria-keyshortcuts="Space"
				leftSection={<Play size={16} />}
			>
				Play it yourself
			</Button>
			<Button
				variant="light"
				onClick={onListen}
				title="Listen again (Shift+L)"
				aria-keyshortcuts="Shift+L"
			>
				Listen again
			</Button>
		</Group>
	</OverlayDialog>
);

const TimingBadges = ({ timing }: { readonly timing: TimingCounts }) => {
	if (timing.onTime + timing.early + timing.late === 0) return null;
	return (
		<>
			<Badge variant="light" color="teal">
				{timing.onTime} on time
			</Badge>
			{timing.early > 0 ? (
				<Badge variant="light" color="yellow">
					{timing.early} early
				</Badge>
			) : null}
			{timing.late > 0 ? (
				<Badge variant="light" color="orange">
					{timing.late} late
				</Badge>
			) : null}
		</>
	);
};

const handScopeLabel = (hand: HandMode): string =>
	hand === "right" ? "Right hand" : hand === "left" ? "Left hand" : "";

const PracticeFinishedOverlay = ({
	range,
	hand,
	snapshot,
	accuracy,
	total,
	hasNextSection,
	allSectionsLearned,
	sectionLearned,
	sectionBest,
	onPlayAgain,
	onNextSection,
	onListen,
}: {
	readonly range: PhraseRange;
	readonly hand: HandMode;
	readonly snapshot: PracticeSnapshot;
	readonly accuracy: number;
	readonly total: number;
	readonly hasNextSection: boolean;
	readonly allSectionsLearned: boolean;
	readonly sectionLearned: boolean;
	readonly sectionBest: number;
	readonly onPlayAgain: () => void;
	readonly onNextSection: () => void;
	readonly onListen: () => void;
}) => (
	<OverlayDialog titleId="pt-finished-title">
		<Text id="pt-finished-title" fw={700} fz="lg">
			{range.label}
			{handScopeLabel(hand) ? ` · ${handScopeLabel(hand)}` : ""} complete
		</Text>
		<Text className="pt-overlay__score">{accuracy}%</Text>
		<Text size="xs" c="dimmed" tt="uppercase" fw={600}>
			accuracy
		</Text>
		<div className="pt-overlay__rating">
			<StarRating
				stars={starRatingFor(Math.max(sectionBest, accuracy))}
				size={22}
				visibleLabel
			/>
		</div>
		<Group justify="center" gap={6} mt="sm">
			<Badge variant="light" color="green">
				{snapshot.hits} / {total} complete
			</Badge>
			{snapshot.wrong > 0 ? (
				<Badge variant="light" color="yellow">
					{snapshot.wrong} extra
				</Badge>
			) : null}
			{snapshot.misses > 0 ? (
				<Badge variant="light" color="red">
					{snapshot.misses} missed
				</Badge>
			) : null}
			<Badge variant="light" color="violet">
				Best this run {snapshot.bestStreak}
			</Badge>
			<TimingBadges timing={snapshot.timing} />
		</Group>
		{allSectionsLearned ? (
			<Text size="xs" c="green" fw={600} mt="sm">
				All sections learned — replay any to keep them fresh.
			</Text>
		) : sectionLearned ? (
			<Text size="sm" c="green" fw={600} mt="sm">
				Section learned — best {sectionBest}% here.
			</Text>
		) : (
			<Text size="xs" c="dimmed" fw={600} mt="sm">
				Best {sectionBest}% · reach {LEARNED_THRESHOLD}% to learn this section.
			</Text>
		)}
		<Group justify="center" mt="md" gap="xs">
			<Button
				onClick={onPlayAgain}
				title="Play again (Space or R)"
				aria-keyshortcuts="Space R"
				leftSection={<Play size={16} />}
			>
				Play again
			</Button>
			{hasNextSection ? (
				<Button
					variant="light"
					onClick={onNextSection}
					title="Go to the next section (])"
					aria-keyshortcuts="]"
				>
					Next section →
				</Button>
			) : null}
			<Button
				variant="subtle"
				onClick={onListen}
				title="Listen to the section (Shift+L)"
				aria-keyshortcuts="Shift+L"
			>
				Listen
			</Button>
		</Group>
	</OverlayDialog>
);

const BeatDots = ({
	engine,
	beatsPerBar,
	meter,
	active,
}: {
	readonly engine: PracticeEngine;
	readonly beatsPerBar: number;
	readonly meter?: string;
	readonly active: boolean;
}) => {
	const pulseBeats = pulseBeatsOf(meter);
	const pulseCount = Math.max(1, Math.round(beatsPerBar / pulseBeats));
	const [beat, setBeat] = useState(-1);
	useEffect(() => {
		if (!active) return;
		let raf = 0;
		const loop = () => {
			const playing = engine.getStatus() === "playing";
			const beats = engine.getTimeBeats();
			const next = playing
				? ((Math.floor(beats / pulseBeats) % pulseCount) + pulseCount) %
					pulseCount
				: -1;
			setBeat((previous) => (previous === next ? previous : next));
			raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(raf);
	}, [active, engine, pulseBeats, pulseCount]);
	if (!active) return null;
	return (
		<span className="pt-beats" aria-hidden="true">
			{Array.from({ length: pulseCount }, (_, index) => (
				<span
					key={index}
					className={`pt-beats__dot${index === beat ? " pt-beats__dot--on" : ""}${index === 0 ? " pt-beats__dot--first" : ""}`}
				/>
			))}
		</span>
	);
};

type NowStripProps = {
	readonly piece: Piece;
	readonly slice: PieceSlice;
	readonly snapshot: PracticeSnapshot;
	readonly activeStep: PracticeStep | undefined;
	readonly tricky: TrickyCounts;
	readonly engine: PracticeEngine;
	readonly total: number;
	readonly loopSpeed: number | null;
	readonly tempoBpm: number;
};

const focusLabelFor = (
	activeStep: PracticeStep | undefined,
	leadDuration: number,
	snapshot: PracticeSnapshot,
	loopSpeed: number | null,
): string => {
	if (activeStep) {
		const unit = leadDuration <= 1 + 1e-6 ? "beat" : "beats";
		return `hold ${beatCountLabel(leadDuration)} ${unit}`;
	}
	if (loopSpeed !== null && snapshot.status === "finished") {
		return loopHint(snapshot, loopSpeed);
	}
	return "Section finished";
};

const ChordRun = ({
	midis,
	max,
}: {
	readonly midis: readonly number[];
	readonly max: number;
}) => {
	const shown = midis.slice(0, max);
	const hidden = midis.length - shown.length;
	return (
		<>
			{shown.map((midi, index) => (
				<span key={midi} className="pt-now__chord-token">
					{index > 0 ? (
						<span className="pt-now__chord-dot" aria-hidden="true">
							·
						</span>
					) : null}
					{pitchLetter(midi)}
					<small>{octaveOf(midi)}</small>
				</span>
			))}
			{hidden > 0 ? (
				<span className="pt-now__chord-more">+{hidden}</span>
			) : null}
		</>
	);
};

const LeadNote = ({ step }: { readonly step: PracticeStep }) => {
	if (step.midis.length === 0) return null;
	if (step.midis.length === 1) {
		const midi = step.midis[0] ?? 60;
		return (
			<span className="pt-now__note">
				{pitchLetter(midi)}
				<small>{octaveOf(midi)}</small>
			</span>
		);
	}
	const names = step.midis.map(noteName);
	return (
		<span className="pt-now__note pt-now__note--chord">
			<span className="sr-only">{names.join(", ")}</span>
			<span className="pt-now__chord pt-now__chord--full" aria-hidden="true">
				<ChordRun midis={step.midis} max={step.midis.length} />
			</span>
			<span className="pt-now__chord pt-now__chord--wide" aria-hidden="true">
				<ChordRun midis={step.midis} max={4} />
			</span>
			<span className="pt-now__chord pt-now__chord--narrow" aria-hidden="true">
				<ChordRun midis={step.midis} max={2} />
			</span>
		</span>
	);
};

const NowStrip = ({
	piece,
	slice,
	snapshot,
	activeStep,
	tricky,
	engine,
	total,
	loopSpeed,
	tempoBpm,
}: NowStripProps) => {
	const lead = leadNoteOf(activeStep);
	const leadMidi = lead?.midi;
	const leadDuration = lead?.duration ?? 0;
	const trickyCount =
		leadMidi === undefined ? 0 : (tricky[String(leadMidi)] ?? 0);
	const activeBar = activeStep
		? Math.floor((slice.originBeat + activeStep.beat) / piece.beatsPerBar) + 1
		: null;
	const focusLabel = focusLabelFor(
		activeStep,
		leadDuration,
		snapshot,
		loopSpeed,
	);
	return (
		<div className="pt-now">
			<div className="pt-now__left">
				<span className="pt-now__caption" role="status" aria-live="polite">
					{captionFor(snapshot)}
				</span>
				{activeStep ? <LeadNote step={activeStep} /> : null}
				<span className="pt-now__hint">{focusLabel}</span>
				{leadMidi !== undefined && trickyCount > 0 ? (
					<span
						className="pt-now__tricky"
						title={`You missed or fumbled ${noteName(leadMidi)} ${trickyCount}× in practice`}
					>
						tricky ×{trickyCount}
					</span>
				) : null}
			</div>
			<div className="pt-now__side">
				<BeatDots
					engine={engine}
					beatsPerBar={piece.beatsPerBar}
					meter={piece.meter}
					active={snapshot.runKind === "demo" || snapshot.mode === "tempo"}
				/>
				{tempoBpm !== piece.bpm ? <span>{tempoBpm} BPM</span> : null}
				{activeBar !== null ? (
					<span>
						Bar {activeBar}
						<span className="pt-now__bar-of"> of </span>
						<span className="pt-now__bar-slash">/</span>
						{piece.bars}
					</span>
				) : null}
				<span>
					{Math.min(snapshot.stepIndex + 1, total)}
					<span className="pt-now__step-of"> / </span>
					<span className="pt-now__step-slash">/</span>
					{total}
				</span>
			</div>
		</div>
	);
};

const sheetCursor = (
	showSheet: boolean,
	snapshot: PracticeSnapshot,
	sectionStart: number,
	stepCount: number,
): { readonly done: number; readonly highlight: number | null } => {
	if (!showSheet) return { done: 0, highlight: null };
	if (snapshot.status === "finished") {
		return { done: sectionStart + stepCount, highlight: null };
	}
	const played =
		snapshot.runKind === "demo"
			? Math.max(0, snapshot.stepIndex - 1)
			: Math.min(snapshot.stepIndex, Math.max(0, stepCount - 1));
	return {
		done: sectionStart + Math.min(snapshot.stepIndex, stepCount),
		highlight: sectionStart + played,
	};
};

type PracticeStageProps = {
	readonly piece: Piece;
	readonly hand: HandMode;
	readonly range: PhraseRange;
	readonly slice: PieceSlice;
	readonly session: PracticeSession;
	readonly expected: readonly number[];
	readonly tricky: TrickyCounts;
	readonly hasNextSection: boolean;
	readonly allSectionsLearned: boolean;
	readonly sectionLearned: boolean;
	readonly sectionBest: number;
	readonly hidePracticeResult: boolean;
	readonly loopSpeed: number | null;
	readonly tempoBpm: number;
	readonly showSheet: boolean;
	readonly showLetters: boolean;
	readonly fingerHints: boolean;
	readonly onNextSection: () => void;
};

export const PracticeStage = ({
	piece,
	hand,
	range,
	slice,
	session,
	expected,
	tricky,
	hasNextSection,
	allSectionsLearned,
	sectionLearned,
	sectionBest,
	hidePracticeResult,
	loopSpeed,
	tempoBpm,
	showSheet,
	showLetters,
	fingerHints,
	onNextSection,
}: PracticeStageProps) => {
	const { engine, snapshot, flash, toggle, playDemo, strike } = session;
	const total = slice.steps.length;
	const activeStep = activeStepOf(slice.steps, snapshot);
	const attempted = snapshot.hits + snapshot.misses + snapshot.wrong;
	const accuracy = attempted === 0 ? 0 : accuracyOf(snapshot);

	const sectionStart = useMemo(() => {
		const first = slice.steps[0];
		if (!first) return 0;
		const absolute = slice.originBeat + first.beat;
		return groupSteps(piece.notes).filter(
			(step) => step.beat < absolute - 0.001,
		).length;
	}, [piece.notes, slice]);
	const sheet = sheetCursor(
		showSheet,
		snapshot,
		sectionStart,
		slice.steps.length,
	);
	const trickySet = useMemo(() => trickyMidis(tricky), [tricky]);
	const section = useMemo(
		() => ({
			firstBar: slice.range.startBar,
			lastBar: slice.range.endBar,
		}),
		[slice.range.startBar, slice.range.endBar],
	);
	const sectionRange = useMemo<readonly [number, number]>(() => {
		const midis = slice.steps.flatMap((step) => step.midis);
		if (midis.length === 0) return piece.range;
		return [Math.min(...midis), Math.max(...midis)];
	}, [slice, piece.range]);
	const usedMidis = useMemo(
		() =>
			[...new Set(slice.steps.flatMap((step) => step.midis))].sort(
				(left, right) => left - right,
			),
		[slice],
	);
	const stepFingerHints = useMemo(
		() => (fingerHints ? fingerHintsForSteps(slice.steps) : []),
		[fingerHints, slice.steps],
	);
	const currentFingerHints =
		snapshot.status === "finished"
			? undefined
			: stepFingerHints[snapshot.stepIndex];

	return (
		<div className="pt-stagewrap">
			<NowStrip
				piece={piece}
				slice={slice}
				snapshot={snapshot}
				activeStep={activeStep}
				tricky={tricky}
				engine={engine}
				total={total}
				loopSpeed={loopSpeed}
				tempoBpm={tempoBpm}
			/>
			{showSheet ? (
				<div className="pt-sheetstage">
					<StageSheet
						piece={piece}
						section={section}
						highlightIndex={sheet.highlight}
						doneCount={sheet.done}
						wrong={flash?.verdict === "wrong"}
						tricky={trickySet}
						showLetters={showLetters}
						tempoBpm={tempoBpm}
					/>
					{snapshot.countIn > 0 ? (
						<span className="pt-countin" aria-hidden="true">
							{snapshot.countIn}
						</span>
					) : null}
				</div>
			) : null}
			<StageCanvas
				slice={slice}
				low={sectionRange[0]}
				high={sectionRange[1]}
				beatsPerBar={piece.beatsPerBar}
				engine={engine}
				timing={snapshot.timing}
				sectionLabel={`${range.label}${hand === "both" ? "" : ` · ${hand} hand`}`}
				keepTime={snapshot.mode === "tempo" && snapshot.runKind !== "demo"}
			/>
			<Keyboard
				low={sectionRange[0]}
				high={sectionRange[1]}
				label={`Piano keys for ${piece.title} — ${range.label}${hand === "both" ? "" : ` · ${hand} hand`}`}
				used={usedMidis}
				expected={expected}
				fingerHints={currentFingerHints}
				flash={flash}
				onStrike={strike}
			/>
			{snapshot.status === "paused" ? (
				<PausedOverlay onResume={toggle} />
			) : null}
			{snapshot.status === "finished" ? (
				snapshot.runKind === "demo" ? (
					<DemoFinishedOverlay
						range={range}
						onPlay={toggle}
						onListen={playDemo}
					/>
				) : hidePracticeResult ? null : (
					<PracticeFinishedOverlay
						range={range}
						hand={hand}
						snapshot={snapshot}
						accuracy={accuracy}
						total={total}
						hasNextSection={hasNextSection}
						allSectionsLearned={allSectionsLearned}
						sectionLearned={sectionLearned}
						sectionBest={sectionBest}
						onPlayAgain={toggle}
						onNextSection={onNextSection}
						onListen={playDemo}
					/>
				)
			) : null}
		</div>
	);
};
