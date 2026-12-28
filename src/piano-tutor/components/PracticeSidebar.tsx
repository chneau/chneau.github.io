import {
	Alert,
	Badge,
	Button,
	Card,
	Divider,
	Group,
	ProgressRoot,
	ProgressSection,
	Stack,
	Switch,
	Text,
	UnstyledButton,
} from "@mantine/core";
import { ArrowRight, Check, Mic, Plug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadMicCalibration } from "../mic-calibration";
import {
	type HandMode,
	handIntroHint,
	hasBothHands,
	noteInHand,
	noteName,
	type PhraseRange,
	type Piece,
	rangeForKey,
	rangeHasHand,
	singleHandInRange,
} from "../pieces";
import {
	type DailyGoalProgress,
	dailyGoalProgress,
	dayStreak,
	type PracticeLog,
	type PracticeRun,
	recentDays,
	recentRuns,
	runsOnDay,
	whenLabel,
} from "../practice-log";
import {
	allRangesLearned,
	LEARNED_THRESHOLD,
	type PieceProgress,
	sectionBestFor,
	sectionBestForHand,
	sectionLearned,
	starRatingFor,
	suggestNextRange,
} from "../progress";
import { type TrickyCounts, topTricky } from "../tricky";
import type { MicrophoneController } from "../useMicrophone";
import type { MidiController } from "../useMidiInput";
import { BarRangeControl } from "./BarRangeControl";
import { ConfirmButton } from "./ConfirmButton";
import { MicCheckModal } from "./MicCheckModal";
import { StarRating } from "./StarRating";

const MicMeter = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	const [note, setNote] = useState<number | null>(null);
	useEffect(() => {
		if (microphone.status !== "listening") return;
		let raf = 0;
		let last = Number.NaN;
		const loop = () => {
			const pitch = microphone.pitchRef.current;
			const next = pitch ? pitch.nearestMidi : null;
			const marker = next ?? -1;
			if (marker !== last) {
				last = marker;
				setNote(next);
			}
			raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(raf);
	}, [microphone.status, microphone.pitchRef]);

	if (microphone.status !== "listening") return null;
	return (
		<div className="pt-micmeter" aria-live="polite">
			<span className="pt-micmeter__dot" aria-hidden="true" />
			<span>{note === null ? "Listening…" : `I hear ${noteName(note)}`}</span>
		</div>
	);
};

const MidiStatus = ({ midi }: { readonly midi: MidiController }) => {
	if (midi.status === "unsupported") {
		return (
			<Text size="xs" c="dimmed">
				MIDI keyboards work in Chrome and Edge. The on-screen keys work
				everywhere.
			</Text>
		);
	}
	if (midi.status === "error") {
		return (
			<Alert color="red" p="xs">
				{midi.error}
				<Group mt="xs">
					<Button size="xs" variant="light" onClick={midi.connect}>
						Try again
					</Button>
				</Group>
			</Alert>
		);
	}
	if (midi.status === "connecting") {
		return (
			<Group gap="xs" align="center">
				<Text size="xs" c="dimmed" role="status" aria-live="polite">
					Waiting for MIDI access…
				</Text>
				<Button
					size="xs"
					variant="subtle"
					aria-label="Cancel MIDI request"
					onClick={midi.cancel}
				>
					Cancel
				</Button>
			</Group>
		);
	}
	if (midi.status === "ready") {
		return midi.deviceNames.length > 0 ? (
			<Text size="sm" role="status" aria-live="polite">
				Connected: <strong>{midi.deviceNames.join(", ")}</strong>
			</Text>
		) : (
			<Text size="xs" c="dimmed" role="status" aria-live="polite">
				No keyboard detected yet — it will appear here automatically.
			</Text>
		);
	}
	return (
		<Button
			variant="light"
			size="xs"
			leftSection={<Plug size={14} />}
			onClick={midi.connect}
		>
			Connect a MIDI keyboard
		</Button>
	);
};

const MicStatusNote = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	if (microphone.status === "requesting") {
		return (
			<Group gap="xs" mt="xs" align="center">
				<Text size="xs" c="dimmed" role="status" aria-live="polite">
					Waiting for permission…
				</Text>
				<Button size="xs" variant="subtle" onClick={microphone.stop}>
					Cancel
				</Button>
			</Group>
		);
	}
	if (microphone.status === "error" && microphone.error) {
		return (
			<Alert color="red" mt="xs" p="xs">
				{microphone.error}
				<Group mt="xs">
					<Button size="xs" variant="light" onClick={microphone.start}>
						Try again
					</Button>
				</Group>
			</Alert>
		);
	}
	return null;
};

type ProgressCardProps = {
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly fullPiece: Piece;
	readonly progress: PieceProgress;
	readonly hand: HandMode;
	readonly progressValue: number;
	readonly stepsDone: number;
	readonly stepsTotal: number;
	readonly accuracy: number | null;
	readonly streak: number;
	readonly mistakes: number;
	readonly onRangeChange: (key: string) => void;
	readonly onReset: () => void;
};

const progressSummary = (
	progress: PieceProgress,
	rangeKey: string,
	hand: HandMode,
	best: number,
	learned: boolean,
	onlyHand: Exclude<HandMode, "both"> | null,
): string => {
	if (hand === "both" && best === 0) {
		const rightLearned =
			sectionBestFor(progress, rangeKey, "right") >= LEARNED_THRESHOLD;
		const leftLearned =
			sectionBestFor(progress, rangeKey, "left") >= LEARNED_THRESHOLD;
		if (rightLearned && leftLearned) {
			return "Both hands learned separately — play them together for a both-hands best.";
		}
		if (learned && onlyHand) {
			return `Learned with the ${onlyHand} hand — play it in Both hands to set a both-hands best.`;
		}
		if (rightLearned) {
			return "Right hand learned — learn the left hand too to finish this section.";
		}
		if (leftLearned) {
			return "Left hand learned — learn the right hand too to finish this section.";
		}
		return `Finish this section at ${LEARNED_THRESHOLD}% or more to learn it.`;
	}
	if (best === 0) {
		const bothBest = sectionBestFor(progress, rangeKey, "both");
		if (hand !== "both" && bothBest > 0) {
			return `Best with both hands: ${bothBest}% — finish this section to set a ${hand}-hand best.`;
		}
		return `Finish this section at ${LEARNED_THRESHOLD}% or more to learn it.`;
	}
	const scope = hand === "both" ? "" : ` (${hand} hand)`;
	return `Best for this section${scope}: ${best}%${learned ? " — learned" : ` — reach ${LEARNED_THRESHOLD}% to learn it.`}`;
};

const ProgressCard = ({
	range,
	ranges,
	fullPiece,
	progress,
	hand,
	progressValue,
	stepsDone,
	stepsTotal,
	accuracy,
	streak,
	mistakes,
	onRangeChange,
	onReset,
}: ProgressCardProps) => {
	const onlyHandOf = (entry: PhraseRange) =>
		singleHandInRange(fullPiece, entry);
	const onlyHand = onlyHandOf(range);
	const sectionBest = sectionBestForHand(progress, range.key, hand, onlyHand);
	const learned = sectionLearned(progress, range.key, hand, onlyHand);
	const playableRanges = ranges.filter(
		(entry) =>
			entry.key !== "all" &&
			(hand === "both" || rangeHasHand(fullPiece, entry, hand)),
	);
	const nextUp = learned
		? suggestNextRange(playableRanges, progress, hand, onlyHandOf)
		: undefined;
	const everythingLearned =
		learned && allRangesLearned(playableRanges, progress, hand, onlyHandOf);
	const hasHistory =
		progress.plays > 0 || Object.keys(progress.sections).length > 0;
	const [resetDone, setResetDone] = useState(false);
	const headingRef = useRef<HTMLParagraphElement | null>(null);
	return (
		<Card withBorder padding="md">
			<Group justify="space-between" align="center">
				<Text fw={600} ref={headingRef} tabIndex={-1}>
					This section
				</Text>
				<Badge variant="light">
					{range.label}
					{hand === "both" ? "" : ` · ${hand} hand`}
				</Badge>
			</Group>
			<span className="sr-only" role="status" aria-live="polite">
				{resetDone && !hasHistory ? "Progress for this song cleared." : ""}
			</span>
			<Group justify="space-between" align="center" mt="sm">
				<Text size="xs" c="dimmed">
					Run progress
				</Text>
				<Text size="xs" c="dimmed">
					{stepsDone} of {stepsTotal} steps
				</Text>
			</Group>
			<ProgressRoot size="lg" radius="xl" mt={4}>
				<ProgressSection
					value={progressValue}
					withAria={false}
					role="progressbar"
					aria-label="Run progress"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={progressValue}
					aria-valuetext={`${stepsDone} of ${stepsTotal} steps`}
				/>
			</ProgressRoot>
			<div className="pt-stats">
				<div>
					<span>Accuracy</span>
					<strong>{accuracy === null ? "—" : `${accuracy}%`}</strong>
				</div>
				<div>
					<span>Best streak</span>
					<strong>{Math.max(progress.bestStreak, streak)}</strong>
				</div>
				<div>
					<span>Mistakes</span>
					<strong>{mistakes}</strong>
				</div>
			</div>
			<Text size="xs" c="dimmed" mt="xs">
				{progressSummary(
					progress,
					range.key,
					hand,
					sectionBest,
					learned,
					onlyHand,
				)}
			</Text>
			{nextUp ? (
				<Button
					size="xs"
					variant="light"
					fullWidth
					mt="sm"
					rightSection={<ArrowRight size={14} />}
					onClick={() => onRangeChange(nextUp.key)}
				>
					Next up: {nextUp.label}
				</Button>
			) : null}
			{everythingLearned && !nextUp ? (
				<Text size="xs" c="green" fw={600} mt="xs">
					Every section is learned — replay any of them to keep them fresh.
				</Text>
			) : null}
			{hasHistory ? (
				<ConfirmButton
					label="Reset this song's progress"
					confirmLabel="Tap again to clear best, log, tricky notes, sheet cursor, ear stats and loop speed"
					onConfirm={() => {
						headingRef.current?.focus();
						setResetDone(true);
						onReset();
					}}
					size="xs"
					fullWidth
					mt="xs"
				/>
			) : null}
		</Card>
	);
};

type SectionListProps = {
	readonly ranges: readonly PhraseRange[];
	readonly allRanges: readonly PhraseRange[];
	readonly fullPiece: Piece;
	readonly activeRange: PhraseRange;
	readonly activeKey: string;
	readonly progress: PieceProgress;
	readonly hand: HandMode;
	readonly onRangeChange: (key: string) => void;
};

const SectionList = ({
	ranges,
	allRanges,
	fullPiece,
	activeRange,
	activeKey,
	progress,
	hand,
	onRangeChange,
}: SectionListProps) => {
	const listRef = useRef<HTMLDivElement>(null);
	const hint = handIntroHint(fullPiece, allRanges, hand);
	const bothHands = hasBothHands(fullPiece);
	const customActive = !ranges.some((entry) => entry.key === activeKey)
		? activeRange
		: null;
	const entries = customActive
		? [
				...ranges.filter((entry) => entry.key !== "all"),
				customActive,
				...ranges.filter((entry) => entry.key === "all"),
			]
		: ranges;
	useEffect(() => {
		const container = listRef.current;
		const activeEl = container?.querySelector<HTMLElement>(
			".pt-section.is-active",
		);
		if (!container || !activeEl) return;
		const containerRect = container.getBoundingClientRect();
		const activeRect = activeEl.getBoundingClientRect();
		if (activeRect.top < containerRect.top) {
			container.scrollTop -= containerRect.top - activeRect.top;
		} else if (activeRect.bottom > containerRect.bottom) {
			container.scrollTop += activeRect.bottom - containerRect.bottom;
		}
	}, [activeKey, ranges]);
	return (
		<Card withBorder padding="md" className="pt-sections-card">
			<Group justify="space-between" align="center" mb="xs">
				<Group gap={6} align="center">
					<Text fw={600}>Sections</Text>
					{hand !== "both" ? (
						<Text size="xs" c="dimmed">
							{hand} hand
						</Text>
					) : null}
				</Group>
				<Badge variant="light">
					{entries.filter((entry) => entry.key !== "all").length}
				</Badge>
			</Group>
			<div className="pt-sections" ref={listRef}>
				{entries.map((entry) => {
					const onlyHand = singleHandInRange(fullPiece, entry);
					const best = sectionBestForHand(progress, entry.key, hand, onlyHand);
					const active = entry.key === activeKey;
					const learned = sectionLearned(progress, entry.key, hand, onlyHand);
					const bothBest =
						best === 0 && hand !== "both"
							? sectionBestFor(progress, entry.key, "both")
							: 0;
					const stars = starRatingFor(best > 0 ? best : bothBest);
					const partialHand =
						hand === "both" && !learned
							? sectionBestFor(progress, entry.key, "right") >=
									LEARNED_THRESHOLD &&
								sectionBestFor(progress, entry.key, "left") < LEARNED_THRESHOLD
								? "right"
								: sectionBestFor(progress, entry.key, "left") >=
											LEARNED_THRESHOLD &&
										sectionBestFor(progress, entry.key, "right") <
											LEARNED_THRESHOLD
									? "left"
									: null
							: null;
					return (
						<button
							key={entry.key}
							type="button"
							className={`pt-section${active ? " is-active" : ""}`}
							aria-pressed={active}
							onClick={() => onRangeChange(entry.key)}
						>
							<span className="pt-section__label">
								{entry.label}
								{hand === "both" && bothHands && onlyHand ? (
									<span className="pt-section__tag">{onlyHand} hand only</span>
								) : null}
							</span>
							<span className="pt-section__meta">
								{partialHand ? (
									<>
										<span
											title={`${partialHand} hand learned`}
											aria-hidden="true"
										>
											{partialHand === "right" ? "R" : "L"} ✓
										</span>
										<span className="sr-only">{partialHand} hand learned</span>
									</>
								) : null}
								{learned ? (
									<>
										<Check size={14} aria-hidden="true" />
										<span className="sr-only">learned</span>
									</>
								) : null}
								{stars > 0 ? <StarRating stars={stars} size={11} /> : null}
								{best > 0
									? `${best}%`
									: bothBest > 0
										? `Both ${bothBest}%`
										: active && !learned
											? "Now"
											: ""}
							</span>
						</button>
					);
				})}
			</div>
			<BarRangeControl
				piece={fullPiece}
				range={activeRange}
				onRangeChange={onRangeChange}
			/>
			{hint ? (
				<Text size="xs" c="dimmed" mt="xs" className="pt-sections__hint">
					{hint}
				</Text>
			) : null}
		</Card>
	);
};

const InputsCard = ({
	microphone,
	midi,
}: {
	readonly microphone: MicrophoneController;
	readonly midi: MidiController;
}) => {
	const [checkOpen, setCheckOpen] = useState(false);
	const calibrated = loadMicCalibration() !== null;
	const handleMicToggle = () => {
		const turningOn = microphone.status !== "listening";
		microphone.toggle();
		if (turningOn && !calibrated) setCheckOpen(true);
	};
	const openCheck = () => {
		if (
			microphone.status !== "listening" &&
			microphone.status !== "requesting"
		) {
			microphone.start();
		}
		setCheckOpen(true);
	};
	return (
		<Card withBorder padding="md">
			<Text fw={600} mb="xs">
				Play with
			</Text>
			<Switch
				checked={microphone.status === "listening"}
				disabled={microphone.status === "requesting"}
				onChange={handleMicToggle}
				aria-keyshortcuts="Shift+M"
				label="Microphone"
				description="Listens to your own piano or keyboard in Practice, Cheat sheet and By ear. Best for one note at a time."
			/>
			<MicStatusNote microphone={microphone} />
			<MicMeter microphone={microphone} />
			<Button
				size="xs"
				variant="subtle"
				mt="xs"
				leftSection={<Mic size={14} />}
				onClick={openCheck}
			>
				{calibrated ? "Mic check again" : "Check microphone"}
			</Button>
			{checkOpen ? (
				<MicCheckModal
					onClose={() => setCheckOpen(false)}
					microphone={microphone}
				/>
			) : null}
			<Divider my="sm" />
			<Text size="sm" fw={500} mb={6}>
				MIDI keyboard
			</Text>
			<Text size="xs" c="dimmed" mb="xs">
				Plug one in and play — works in Practice, Cheat sheet and By ear.
			</Text>
			<MidiStatus midi={midi} />
			<Text size="xs" c="dimmed" mt="sm">
				<strong>Shortcuts:</strong> Space play/pause · Esc pause/resume ·
				Shift+L listen · Shift+H hear next · R start again · 1–3 mode · M
				metronome · V sound · Shift+M microphone · Shift+A accompaniment (single
				hand) · Shift+D loop drill · Shift+R restart on slip (Follow) · Shift+S
				sheet strip · N letter names · −/+ speed · 0 reset speed · [ / ] section
				· A–' play notes · Z/X octave.
			</Text>
			<Text size="xs" c="dimmed" mt={4}>
				The on-screen keys always work by touch or click.
			</Text>
		</Card>
	);
};

type PracticeRunItemProps = {
	readonly run: PracticeRun;
	readonly pieces: readonly Piece[];
	readonly now: number;
	readonly onOpenRun: (run: PracticeRun) => void;
};

const PracticeRunItem = ({
	run,
	pieces,
	now,
	onOpenRun,
}: PracticeRunItemProps) => {
	const piece = pieces.find((entry) => entry.id === run.pieceId);
	const rangeEntry = piece ? rangeForKey(piece, run.rangeKey) : undefined;
	const handLabel =
		run.hand === "right"
			? "right hand"
			: run.hand === "left"
				? "left hand"
				: "";
	const row = (
		<>
			<span className="pt-log__run-label">
				{piece?.title ?? run.pieceId} · {rangeEntry?.label ?? run.rangeKey}
				{handLabel ? ` · ${handLabel}` : ""}
				<span className="pt-log__run-when">{whenLabel(run.at, now)}</span>
			</span>
			<span
				className={`pt-log__run-score${run.accuracy >= LEARNED_THRESHOLD ? " pt-log__run-score--good" : ""}`}
			>
				{run.accuracy}%
			</span>
		</>
	);
	return (
		<li>
			{piece ? (
				<button
					type="button"
					className="pt-log__run pt-log__runbtn"
					title={`Practise ${piece.title} · ${rangeEntry?.label ?? run.rangeKey}${handLabel ? ` · ${handLabel}` : ""}`}
					onClick={() => onOpenRun(run)}
				>
					{row}
					<ArrowRight size={12} className="pt-log__run-go" aria-hidden="true" />
				</button>
			) : (
				<span className="pt-log__run">{row}</span>
			)}
		</li>
	);
};

const DailyGoalIndicator = ({ goal }: { readonly goal: DailyGoalProgress }) => (
	<div className="pt-goal">
		<Group justify="space-between" align="baseline" gap="xs">
			<Text size="xs" c="dimmed" fw={600}>
				Daily goal
			</Text>
			<Text size="xs" fw={600} c={goal.met ? "green" : undefined}>
				{goal.met
					? `Goal met · ${goal.runs}/${goal.goal} runs`
					: `${goal.runs} of ${goal.goal} runs today`}
			</Text>
		</Group>
		<ProgressRoot size="xs" radius="xl" mt={4}>
			<ProgressSection
				value={goal.percent}
				color={goal.met ? "teal" : "violet"}
				withAria={false}
				role="progressbar"
				aria-label="Daily practice goal"
				aria-valuemin={0}
				aria-valuemax={goal.goal}
				aria-valuenow={Math.min(goal.runs, goal.goal)}
				aria-valuetext={`${goal.runs} of ${goal.goal} runs today${goal.met ? ", goal met" : ""}`}
			/>
		</ProgressRoot>
	</div>
);

type PracticeLogCardProps = {
	readonly log: PracticeLog;
	readonly pieces: readonly Piece[];
	readonly onOpenRun: (run: PracticeRun) => void;
	readonly onClearLog: () => void;
};

const PracticeLogCard = ({
	log,
	pieces,
	onOpenRun,
	onClearLog,
}: PracticeLogCardProps) => {
	const now = Date.now();
	const todayRuns = runsOnDay(log, now);
	const goal = dailyGoalProgress(log, now);
	const streak = dayStreak(log, now);
	const days = recentDays(log, now, 7);
	const allRuns = recentRuns(log, log.length);
	const recent = allRuns.slice(0, 4);
	const older = allRuns.slice(4);
	const [cleared, setCleared] = useState(false);
	const headingRef = useRef<HTMLParagraphElement | null>(null);
	return (
		<Card withBorder padding="md">
			<Group justify="space-between" align="center">
				<Text fw={600} ref={headingRef} tabIndex={-1}>
					Practice log
				</Text>
				<Badge variant="light" color={goal.met ? "green" : undefined}>
					{todayRuns} {todayRuns === 1 ? "run" : "runs"} today
				</Badge>
			</Group>
			<span className="sr-only" role="status" aria-live="polite">
				{cleared && log.length === 0 ? "Practice log cleared." : ""}
			</span>
			<ol
				className="pt-log__days"
				aria-label="Days practised in the last seven days"
			>
				{days.map((day) => (
					<li
						key={day.key}
						title={`${day.key}: ${day.practiced ? "practised" : "not practised"}${day.isToday ? " (today)" : ""}`}
						className={`pt-log__day${day.practiced ? " pt-log__day--on" : ""}${day.isToday ? " pt-log__day--today" : ""}`}
					>
						<span className="pt-log__dot" aria-hidden="true" />
						<span className="pt-log__letter" aria-hidden="true">
							{day.label}
						</span>
						<span className="sr-only">
							{day.key}: {day.practiced ? "practised" : "not practised"}
							{day.isToday ? " (today)" : ""}
						</span>
					</li>
				))}
			</ol>
			{log.length > 0 ? <DailyGoalIndicator goal={goal} /> : null}
			<div className="pt-stats pt-stats--pair">
				<div>
					<span>Day streak</span>
					<strong>{streak}</strong>
				</div>
				<div>
					<span>All-time runs</span>
					<strong>{log.length}</strong>
				</div>
			</div>
			{recent.length > 0 ? (
				<ul className="pt-log__runs" aria-label="Recent practice runs">
					{recent.map((run) => (
						<PracticeRunItem
							key={`${run.at}-${run.pieceId}-${run.rangeKey}-${run.hand ?? "both"}`}
							run={run}
							pieces={pieces}
							now={now}
							onOpenRun={onOpenRun}
						/>
					))}
				</ul>
			) : null}
			{older.length > 0 ? (
				<details className="pt-log__more">
					<summary>
						Show {older.length} older {older.length === 1 ? "run" : "runs"}
					</summary>
					<ul className="pt-log__runs" aria-label="Older practice runs">
						{older.map((run) => (
							<PracticeRunItem
								key={`${run.at}-${run.pieceId}-${run.rangeKey}-${run.hand ?? "both"}`}
								run={run}
								pieces={pieces}
								now={now}
								onOpenRun={onOpenRun}
							/>
						))}
					</ul>
				</details>
			) : null}
			<Text size="xs" c="dimmed" mt="xs">
				{log.length === 0
					? "Finish a section once to start your log."
					: streak > 1
						? `Keep it going — ${streak} days in a row.`
						: "Come back tomorrow to build a streak."}
			</Text>
			{log.length > 0 ? (
				<ConfirmButton
					label="Clear practice log"
					confirmLabel="Tap again to clear every logged run (progress and tricky notes are kept)"
					onConfirm={() => {
						headingRef.current?.focus();
						setCleared(true);
						onClearLog();
					}}
					size="xs"
					fullWidth
					mt="xs"
				/>
			) : null}
		</Card>
	);
};

type TrickyTarget = {
	readonly range: PhraseRange;
	readonly hand: HandMode;
};

const trickyTargetFor = (
	piece: Piece,
	ranges: readonly PhraseRange[],
	midi: number,
	hand: HandMode,
	currentRangeKey: string,
): TrickyTarget | undefined => {
	const candidates = piece.notes
		.filter((entry) => entry.midi === midi)
		.flatMap((note) => {
			const range = ranges.find(
				(entry) =>
					note.start >= entry.startBeat - 0.001 &&
					note.start < entry.endBeat - 0.001,
			);
			return range ? [{ note, range }] : [];
		});
	if (candidates.length === 0) return undefined;
	const here = candidates.filter(
		(entry) => entry.range.key === currentRangeKey,
	);
	const pool = here.length > 0 ? here : candidates;
	const first = pool[0];
	if (!first) return undefined;
	const matching = pool.find((entry) => noteInHand(entry.note, hand));
	const tagged = pool.find(
		(entry) => entry.note.hand === "left" || entry.note.hand === "right",
	);
	const chosen = hand === "both" ? first : (matching ?? tagged ?? first);
	const chosenHand: HandMode =
		hand === "both"
			? "both"
			: chosen.note.hand === "left" || chosen.note.hand === "right"
				? chosen.note.hand
				: hand;
	return { range: chosen.range, hand: chosenHand };
};

const TrickyNotesCard = ({
	counts,
	piece,
	ranges,
	hand,
	rangeKey,
	onClear,
	onOpenEar,
	onHandChange,
	onRangeChange,
}: {
	readonly counts: TrickyCounts;
	readonly piece: Piece;
	readonly ranges: readonly PhraseRange[];
	readonly hand: HandMode;
	readonly rangeKey: string;
	readonly onClear: () => void;
	readonly onOpenEar: () => void;
	readonly onHandChange: (hand: HandMode) => void;
	readonly onRangeChange: (key: string) => void;
}) => {
	const [expandedCounts, setExpandedCounts] = useState<TrickyCounts | null>(
		null,
	);
	const total = Object.entries(counts).filter(
		([key, count]) => Number.isFinite(Number(key)) && count > 0,
	).length;
	const expanded = expandedCounts === counts && total > 5;
	const entries = topTricky(counts, expanded ? total : 5);
	const hidden = Math.max(0, total - entries.length);
	const [cleared, setCleared] = useState(false);
	const headingRef = useRef<HTMLParagraphElement | null>(null);
	return (
		<Card withBorder padding="md">
			<Group justify="space-between" align="center">
				<Text fw={600} ref={headingRef} tabIndex={-1}>
					Tricky notes
				</Text>
				{entries.length > 0 ? (
					<ConfirmButton
						label="Clear"
						confirmLabel="Tap again to clear tricky notes"
						onConfirm={() => {
							headingRef.current?.focus();
							setCleared(true);
							setExpandedCounts(null);
							onClear();
						}}
						size="xs"
					/>
				) : null}
			</Group>
			<span className="sr-only" role="status" aria-live="polite">
				{cleared && entries.length === 0 ? "Tricky notes cleared." : ""}
			</span>
			{entries.length === 0 ? (
				<Text size="xs" c="dimmed" mt={6}>
					Notes you miss or fumble in practice show up here. Play a section
					cleanly and they clear.
				</Text>
			) : (
				<>
					<Group gap={6} mt="xs">
						{entries.map(({ midi, count }) => {
							const badge = (
								<Badge
									variant="light"
									color={count >= 3 ? "red" : count >= 2 ? "yellow" : "gray"}
								>
									{noteName(midi)} ×{count}
								</Badge>
							);
							const target = trickyTargetFor(
								piece,
								ranges,
								midi,
								hand,
								rangeKey,
							);
							if (!target) return <span key={midi}>{badge}</span>;
							return (
								<UnstyledButton
									key={midi}
									className="pt-tricky__jump"
									title={`Practise ${target.range.label}${target.hand === "both" ? "" : ` with the ${target.hand} hand`}`}
									onClick={() => {
										if (target.hand !== hand) onHandChange(target.hand);
										onRangeChange(target.range.key);
									}}
								>
									{badge}
								</UnstyledButton>
							);
						})}
					</Group>
					<Text size="xs" c="dimmed" mt={6}>
						{hidden > 0
							? `Showing the 5 most-fumbled of ${total} tricky notes — tap one to jump to its section.`
							: "Tap a note to jump to its section."}
					</Text>
					{total > 5 ? (
						<Button
							size="xs"
							variant="subtle"
							mt={4}
							aria-expanded={expanded}
							onClick={() => setExpandedCounts(expanded ? null : counts)}
						>
							{expanded ? "Show top 5 only" : `Show all ${total} tricky notes`}
						</Button>
					) : null}
					<Button
						size="xs"
						variant="light"
						fullWidth
						mt="sm"
						rightSection={<ArrowRight size={14} />}
						onClick={onOpenEar}
					>
						Practise these by ear
					</Button>
					<Text size="xs" c="dimmed" mt="xs">
						Play a section cleanly to knock one off each count.
					</Text>
				</>
			)}
		</Card>
	);
};

type PracticeSidebarProps = {
	readonly fullPiece: Piece;
	readonly ranges: readonly PhraseRange[];
	readonly range: PhraseRange;
	readonly hand: HandMode;
	readonly progress: PieceProgress;
	readonly log: PracticeLog;
	readonly pieces: readonly Piece[];
	readonly tricky: TrickyCounts;
	readonly onClearTricky: () => void;
	readonly onClearLog: () => void;
	readonly onResetProgress: () => void;
	readonly onOpenEar: () => void;
	readonly onOpenRun: (run: PracticeRun) => void;
	readonly onHandChange: (hand: HandMode) => void;
	readonly onRangeChange: (key: string) => void;
	readonly microphone: MicrophoneController;
	readonly midi: MidiController;
	readonly progressValue: number;
	readonly stepsDone: number;
	readonly stepsTotal: number;
	readonly accuracy: number | null;
	readonly streak: number;
	readonly mistakes: number;
};

export const PracticeSidebar = ({
	fullPiece,
	ranges,
	range,
	hand,
	progress,
	log,
	pieces,
	tricky,
	onClearTricky,
	onClearLog,
	onResetProgress,
	onOpenEar,
	onOpenRun,
	onHandChange,
	onRangeChange,
	microphone,
	midi,
	progressValue,
	stepsDone,
	stepsTotal,
	accuracy,
	streak,
	mistakes,
}: PracticeSidebarProps) => (
	<aside className="pt-practice__side">
		<Stack gap="sm">
			<ProgressCard
				range={range}
				ranges={
					hand === "both"
						? ranges
						: ranges.filter(
								(entry) =>
									entry.key === "all" || rangeHasHand(fullPiece, entry, hand),
							)
				}
				fullPiece={fullPiece}
				progress={progress}
				hand={hand}
				progressValue={progressValue}
				stepsDone={stepsDone}
				stepsTotal={stepsTotal}
				accuracy={accuracy}
				streak={streak}
				mistakes={mistakes}
				onRangeChange={onRangeChange}
				onReset={onResetProgress}
			/>
			<SectionList
				ranges={
					hand === "both"
						? ranges
						: ranges.filter(
								(entry) =>
									entry.key === "all" || rangeHasHand(fullPiece, entry, hand),
							)
				}
				allRanges={ranges}
				fullPiece={fullPiece}
				activeRange={range}
				activeKey={range.key}
				progress={progress}
				hand={hand}
				onRangeChange={onRangeChange}
			/>
			<TrickyNotesCard
				counts={tricky}
				piece={fullPiece}
				ranges={ranges}
				hand={hand}
				rangeKey={range.key}
				onClear={onClearTricky}
				onOpenEar={onOpenEar}
				onHandChange={onHandChange}
				onRangeChange={onRangeChange}
			/>
			<PracticeLogCard
				log={log}
				pieces={pieces}
				onOpenRun={onOpenRun}
				onClearLog={onClearLog}
			/>
			<InputsCard microphone={microphone} midi={midi} />
		</Stack>
	</aside>
);
