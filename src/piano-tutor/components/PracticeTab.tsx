import {
	ActionIcon,
	Alert,
	Badge,
	Button,
	Group,
	Loader,
	SegmentedControl,
	Select,
	Text,
	Tooltip,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
	BookOpen,
	CaseSensitive,
	Ear,
	Fingerprint,
	Hand,
	Lightbulb,
	Metronome,
	Mic,
	MicOff,
	Pause,
	Play,
	Repeat,
	RotateCcw,
	SlidersHorizontal,
	Undo2,
	Volume2,
	VolumeX,
} from "lucide-react";
import {
	type ComponentProps,
	type ReactNode,
	type RefObject,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { playTone, primeAudio } from "../audio";
import { loadMicCalibration } from "../mic-calibration";
import {
	type HandMode,
	handIntroHint,
	type PhraseRange,
	type Piece,
	type PieceSlice,
	type PracticeStep,
	pulseBeatsOf,
	rangeHasHand,
	singleHandInRange,
} from "../pieces";
import {
	accuracyOf,
	type PracticeMode,
	type PracticeResult,
	type PracticeSnapshot,
} from "../practice-engine";
import type { PracticeLog, PracticeRun } from "../practice-log";
import { HAND_OPTIONS, MODE_OPTIONS, SPEED_OPTIONS } from "../practice-options";
import { hintFor } from "../practice-view";
import {
	LEARNED_THRESHOLD,
	type PieceProgress,
	sectionBestFor,
	sectionBestForHand,
	sectionLearned,
} from "../progress";
import type { TrickyCounts } from "../tricky";
import type { MicrophoneController, MicrophoneStatus } from "../useMicrophone";
import type { MidiController } from "../useMidiInput";
import {
	useLetterNamesShortcut,
	usePracticeViewShortcuts,
} from "../usePracticeViewShortcuts";
import { BarRangeControl } from "./BarRangeControl";
import { MicCheckModal } from "./MicCheckModal";
import {
	type PracticeControlSettings,
	PracticeSettingsDrawer,
} from "./PracticeSettingsDrawer";
import { PracticeSidebar } from "./PracticeSidebar";
import { PracticeStage } from "./PracticeStage";
import { PracticeStatusChips } from "./PracticeStatusChips";
import { type PracticeSession, usePracticeSession } from "./usePracticeSession";

const EMPTY_MIDIS: readonly number[] = [];

let lastAutoRunToken = 0;

type PracticeTabProps = {
	readonly piece: Piece;
	readonly fullPiece: Piece;
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly slice: PieceSlice;
	readonly mode: PracticeMode;
	readonly speed: number;
	readonly baseSpeed: number;
	readonly loopDrill: boolean;
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
	readonly otherHand: "left" | "right" | null;
	readonly otherHandOn: boolean;
	readonly accompaniment: readonly PracticeStep[];
	readonly onToggleOtherHand: () => void;
	readonly autoRunToken: number;
	readonly soundOn: boolean;
	readonly metronomeOn: boolean;
	readonly restartOnWrong: boolean;
	readonly fingerHints: boolean;
	readonly progress: PieceProgress;
	readonly log: PracticeLog;
	readonly pieces: readonly Piece[];
	readonly tricky: TrickyCounts;
	readonly hasNextSection: boolean;
	readonly focusPlayRequest: number;
	readonly onModeChange: (mode: PracticeMode) => void;
	readonly onSpeedChange: (speed: number) => void;
	readonly onRangeChange: (key: string) => void;
	readonly onNextSection: () => void;
	readonly onToggleSound: () => void;
	readonly onToggleMetronome: () => void;
	readonly onToggleLoopDrill: () => void;
	readonly onToggleFollowRestart: () => void;
	readonly onToggleFingerHints: () => void;
	readonly onClearTricky: () => void;
	readonly onClearLog: () => void;
	readonly onResetProgress: () => void;
	readonly onOpenEar: () => void;
	readonly onOpenRun: (run: PracticeRun) => void;
	readonly onFinish: (result: PracticeResult) => void;
	readonly microphone: MicrophoneController;
	readonly midi: MidiController;
};

type ControlsProps = {
	readonly snapshot: PracticeSnapshot;
	readonly mode: PracticeMode;
	readonly speed: number;
	readonly baseSpeed: number;
	readonly loopDrill: boolean;
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
	readonly otherHand: "left" | "right" | null;
	readonly otherHandOn: boolean;
	readonly onToggleOtherHand: () => void;
	readonly showSheet: boolean;
	readonly fingerHints: boolean;
	readonly soundOn: boolean;
	readonly metronomeOn: boolean;
	readonly restartOnWrong: boolean;
	readonly micOn: boolean;
	readonly micStatus: MicrophoneStatus;
	readonly lettersOn: boolean;
	readonly canHear: boolean;
	readonly canPlay: boolean;
	readonly session: PracticeSession;
	readonly playRef: RefObject<HTMLButtonElement | null>;
	readonly onModeChange: (mode: PracticeMode) => void;
	readonly onSpeedChange: (speed: number) => void;
	readonly onToggleMic: () => void;
	readonly onToggleSound: () => void;
	readonly onToggleMetronome: () => void;
	readonly onToggleLoopDrill: () => void;
	readonly onToggleSheet: () => void;
	readonly onToggleLetters: () => void;
	readonly onToggleFollowRestart: () => void;
	readonly onToggleFingerHints: () => void;
	readonly onHear: () => void;
};

type ControlGroupProps = PracticeControlSettings;

type StageAreaProps = ComponentProps<typeof PracticeStage> & {
	readonly hand: HandMode;
	readonly total: number;
};

const StageArea = ({ hand, total, ...stage }: StageAreaProps) =>
	total === 0 ? (
		<Alert color="yellow" variant="light" title="No notes for this hand">
			{hand === "right" ? "Right-hand" : "Left-hand"} notes are silent in{" "}
			{stage.range.label.toLowerCase()}. Pick another section, switch hands, or
			choose Both hands.
		</Alert>
	) : (
		<PracticeStage {...stage} hand={hand} />
	);

const PracticeHint = ({
	empty,
	snapshot,
	range,
	mode,
	restartOnWrong,
	loopDrill,
	speed,
	autoStarting,
}: {
	readonly empty: boolean;
	readonly snapshot: PracticeSnapshot;
	readonly range: PhraseRange;
	readonly mode: PracticeMode;
	readonly restartOnWrong: boolean;
	readonly loopDrill: boolean;
	readonly speed: number;
	readonly autoStarting: boolean;
}) => {
	if (empty) return null;
	if (snapshot.notice) {
		return (
			<Text
				className={`pt-notice pt-notice--${snapshot.noticeTone}`}
				role="status"
				aria-live="polite"
			>
				{snapshot.notice}
			</Text>
		);
	}
	return (
		<Text className="pt-hint" size="sm">
			{autoStarting && loopDrill
				? `Clean pass — next loop ${Math.round(speed * 100)}% — starting…`
				: hintFor(
						snapshot,
						range,
						mode === "follow" && restartOnWrong,
						loopDrill ? speed : undefined,
					)}
		</Text>
	);
};

const mobileRangeLabel = (
	fullPiece: Piece,
	progress: PieceProgress,
	entry: PhraseRange,
	hand: HandMode,
): string => {
	const onlyHand = singleHandInRange(fullPiece, entry);
	const best = sectionBestForHand(progress, entry.key, hand, onlyHand);
	const learned = sectionLearned(progress, entry.key, hand, onlyHand);
	if (learned)
		return best > 0 ? `${entry.label} · ${best}% ✓` : `${entry.label} ✓`;
	if (best > 0) return `${entry.label} · ${best}%`;
	if (hand === "both") {
		const rightLearned =
			sectionBestFor(progress, entry.key, "right") >= LEARNED_THRESHOLD;
		const leftLearned =
			sectionBestFor(progress, entry.key, "left") >= LEARNED_THRESHOLD;
		if (rightLearned !== leftLearned) {
			return `${entry.label} · ${rightLearned ? "R" : "L"} ✓`;
		}
		return entry.label;
	}
	const bothBest = sectionBestFor(progress, entry.key, "both");
	return bothBest > 0 ? `${entry.label} · Both ${bothBest}%` : entry.label;
};

const MobileSectionPicker = ({
	ranges,
	fullPiece,
	range,
	progress,
	hand,
	onRangeChange,
}: {
	readonly ranges: readonly PhraseRange[];
	readonly fullPiece: Piece;
	readonly range: PhraseRange;
	readonly progress: PieceProgress;
	readonly hand: HandMode;
	readonly onRangeChange: (key: string) => void;
}) => {
	const hint = handIntroHint(fullPiece, ranges, hand);
	const options = ranges
		.filter(
			(entry) =>
				hand === "both" ||
				entry.key === "all" ||
				entry.key === range.key ||
				rangeHasHand(fullPiece, entry, hand),
		)
		.map((entry) => ({
			value: entry.key,
			label: mobileRangeLabel(fullPiece, progress, entry, hand),
		}));
	if (!options.some((option) => option.value === range.key)) {
		options.push({
			value: range.key,
			label: mobileRangeLabel(fullPiece, progress, range, hand),
		});
	}
	return (
		<div className="pt-mobile-sections pt-no-print">
			<Select
				aria-label={
					hand === "both" ? "Practice section" : `Practice ${hand}-hand section`
				}
				size="xs"
				allowDeselect={false}
				value={range.key}
				onChange={(value) => {
					if (!value) return;
					onRangeChange(value);
					if (document.activeElement instanceof HTMLElement) {
						document.activeElement.blur();
					}
				}}
				data={options}
			/>
			<BarRangeControl
				piece={fullPiece}
				range={range}
				onRangeChange={onRangeChange}
			/>
			{hint ? (
				<Text size="xs" c="dimmed" mt={4} className="pt-mobile-sections__hint">
					{hint}
				</Text>
			) : null}
		</div>
	);
};

type ToggleButtonProps = {
	readonly active: boolean;
	readonly labelOff: string;
	readonly labelOn: string;
	readonly ariaOff: string;
	readonly ariaOn: string;
	readonly keyShortcut?: string;
	readonly onClick: () => void;
	readonly children: ReactNode;
};

const ToggleButton = ({
	active,
	labelOff,
	labelOn,
	ariaOff,
	ariaOn,
	keyShortcut,
	onClick,
	children,
}: ToggleButtonProps) => (
	<Tooltip label={active ? labelOn : labelOff}>
		<ActionIcon
			size={34}
			variant={active ? "light" : "default"}
			aria-label={active ? ariaOn : ariaOff}
			aria-pressed={active}
			aria-keyshortcuts={keyShortcut}
			onClick={onClick}
		>
			{children}
		</ActionIcon>
	</Tooltip>
);

const micIconFor = (status: MicrophoneStatus, micOn: boolean) => {
	if (status === "requesting") return <Loader size={16} />;
	return micOn ? <Mic size={16} /> : <MicOff size={16} />;
};

const ControlGroup = ({
	mode,
	speed,
	baseSpeed,
	loopDrill,
	hand,
	twoHands,
	onHandChange,
	otherHand,
	otherHandOn,
	onToggleOtherHand,
	showSheet,
	fingerHints,
	soundOn,
	metronomeOn,
	restartOnWrong,
	micOn,
	micStatus,
	lettersOn,
	onModeChange,
	onSpeedChange,
	onToggleMic,
	onToggleSound,
	onToggleMetronome,
	onToggleLoopDrill,
	onToggleSheet,
	onToggleLetters,
	onToggleFollowRestart,
	onToggleFingerHints,
}: ControlGroupProps) => (
	<Group gap="xs" w={{ base: "100%", sm: "auto" }} style={{ flexWrap: "wrap" }}>
		<ToggleButton
			active={loopDrill}
			keyShortcut="Shift+D"
			labelOff="Loop drill off (Shift+D) — a section restarts by hand"
			labelOn="Loop drill on (Shift+D) — repeats the section and raises the tempo 5% after each clean pass"
			ariaOff="Turn loop drill on"
			ariaOn="Turn loop drill off"
			onClick={onToggleLoopDrill}
		>
			<Repeat size={16} />
		</ToggleButton>
		{loopDrill ? (
			<Badge
				size="sm"
				variant="light"
				color="violet"
				title="Clean passes raise the speed by 5%; a slip eases it back down"
			>
				Loop {Math.round(speed * 100)}%
			</Badge>
		) : null}
		<ToggleButton
			active={showSheet}
			keyShortcut="Shift+S"
			labelOff="Sheet strip off (Shift+S) — show the live staff above the roll"
			labelOn="Sheet strip on (Shift+S) — hide the live staff above the roll"
			ariaOff="Show sheet strip"
			ariaOn="Hide sheet strip"
			onClick={onToggleSheet}
		>
			<BookOpen size={16} />
		</ToggleButton>
		<ToggleButton
			active={lettersOn}
			keyShortcut="N"
			labelOff="Letter names off (N) — plain notation under the notes"
			labelOn="Letter names on (N) — letters under every note"
			ariaOff="Show letter names"
			ariaOn="Hide letter names"
			onClick={onToggleLetters}
		>
			<CaseSensitive size={16} />
		</ToggleButton>
		<ToggleButton
			active={fingerHints}
			labelOff="Finger hints off — show finger numbers on the next keys"
			labelOn="Finger hints on — finger numbers appear on the next keys"
			ariaOff="Show finger hints"
			ariaOn="Hide finger hints"
			onClick={onToggleFingerHints}
		>
			<Fingerprint size={16} />
		</ToggleButton>
		{mode === "follow" ? (
			<ToggleButton
				active={restartOnWrong}
				keyShortcut="Shift+R"
				labelOff="Restart on a wrong note: off (Shift+R)"
				labelOn="Restart on a wrong note: on (Shift+R)"
				ariaOff="Turn restart-on-slip on"
				ariaOn="Turn restart-on-slip off"
				onClick={onToggleFollowRestart}
			>
				<Undo2 size={16} />
			</ToggleButton>
		) : null}
		<SegmentedControl
			size="sm"
			data={MODE_OPTIONS}
			value={mode}
			title="Shortcuts: 1 Wait · 2 Follow · 3 Keep time"
			aria-label="Practice mode"
			onChange={(value) =>
				onModeChange(
					value === "tempo" ? "tempo" : value === "follow" ? "follow" : "wait",
				)
			}
		/>
		{twoHands ? (
			<SegmentedControl
				size="sm"
				data={HAND_OPTIONS}
				value={hand}
				title="Practise both hands or one hand at a time"
				aria-label="Hands to play"
				onChange={(value) =>
					onHandChange(
						value === "right" ? "right" : value === "left" ? "left" : "both",
					)
				}
			/>
		) : null}
		{twoHands && otherHand ? (
			<ToggleButton
				active={otherHandOn}
				keyShortcut="Shift+A"
				labelOff={`${otherHand === "left" ? "Left" : "Right"} hand off (Shift+A) — play it yourself`}
				labelOn={`${otherHand === "left" ? "Left" : "Right"} hand plays along (Shift+A) — the app plays it for you`}
				ariaOff={`Play the ${otherHand} hand along`}
				ariaOn={`Turn ${otherHand}-hand accompaniment off`}
				onClick={onToggleOtherHand}
			>
				<Hand size={16} />
			</ToggleButton>
		) : null}
		<SegmentedControl
			size="sm"
			data={SPEED_OPTIONS}
			value={String(baseSpeed)}
			title="Shortcuts: − slower · + faster · 0 resets to 100%"
			aria-label="Speed"
			onChange={(value) => onSpeedChange(Number(value))}
		/>
		{mode === "tempo" ? (
			<ToggleButton
				active={metronomeOn}
				labelOff="Metronome off — click every beat (M)"
				labelOn="Metronome on — a click every beat (M)"
				ariaOff="Turn metronome on"
				ariaOn="Turn metronome off"
				keyShortcut="M"
				onClick={onToggleMetronome}
			>
				<Metronome size={16} />
			</ToggleButton>
		) : null}
		<ToggleButton
			active={micOn}
			keyShortcut="Shift+M"
			labelOff={
				micStatus === "requesting"
					? "Waiting for microphone permission (Shift+M) — press to cancel"
					: "Microphone off (Shift+M) — press to listen to your piano"
			}
			labelOn="Microphone on (Shift+M) — listening to your piano"
			ariaOff={
				micStatus === "requesting"
					? "Cancel microphone request"
					: "Turn microphone on"
			}
			ariaOn="Turn microphone off"
			onClick={onToggleMic}
		>
			{micIconFor(micStatus, micOn)}
		</ToggleButton>
		<ToggleButton
			active={soundOn}
			labelOff="Sound off (V)"
			labelOn="Sound on (V)"
			ariaOff="Turn sound on"
			ariaOn="Turn sound off"
			keyShortcut="V"
			onClick={onToggleSound}
		>
			{soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
		</ToggleButton>
	</Group>
);

const PracticeControls = ({
	snapshot,
	mode,
	speed,
	baseSpeed,
	loopDrill,
	hand,
	twoHands,
	onHandChange,
	otherHand,
	otherHandOn,
	onToggleOtherHand,
	showSheet,
	fingerHints,
	soundOn,
	metronomeOn,
	restartOnWrong,
	micOn,
	micStatus,
	lettersOn,
	canHear,
	canPlay,
	session,
	playRef,
	onModeChange,
	onSpeedChange,
	onToggleMic,
	onToggleSound,
	onToggleMetronome,
	onToggleLoopDrill,
	onToggleSheet,
	onToggleLetters,
	onToggleFollowRestart,
	onToggleFingerHints,
	onHear,
}: ControlsProps) => {
	const [settingsOpen, setSettingsOpen] = useState(false);
	const narrow = useMediaQuery("(max-width: 640px)") ?? false;
	const closeSettings = () => setSettingsOpen(false);
	const openSettings = () => setSettingsOpen(true);
	const playing = snapshot.status === "playing";
	const playLabel = playing
		? "Pause"
		: snapshot.status === "paused"
			? "Resume"
			: "Play";
	const controlProps: ControlGroupProps = {
		mode,
		speed,
		baseSpeed,
		loopDrill,
		hand,
		twoHands,
		onHandChange,
		otherHand,
		otherHandOn,
		onToggleOtherHand,
		showSheet,
		fingerHints,
		soundOn,
		metronomeOn,
		restartOnWrong,
		micOn,
		micStatus,
		lettersOn,
		onModeChange,
		onSpeedChange,
		onToggleMic: () => {
			closeSettings();
			onToggleMic();
		},
		onToggleSound,
		onToggleMetronome,
		onToggleLoopDrill,
		onToggleSheet,
		onToggleLetters,
		onToggleFollowRestart,
		onToggleFingerHints,
	};
	return (
		<>
			<div className="pt-toolbar">
				<Group
					gap="xs"
					wrap={narrow ? "nowrap" : "wrap"}
					className="pt-controls"
				>
					<Group gap={6} wrap="nowrap" className="pt-controls__primary">
						<Button
							ref={playRef}
							size="md"
							disabled={!canPlay}
							title={`${playLabel} (Space)`}
							aria-keyshortcuts="Space"
							leftSection={playing ? <Pause size={18} /> : <Play size={18} />}
							onClick={session.toggle}
							className="pt-controls__play"
						>
							{playLabel}
						</Button>
						<Button
							size="md"
							variant="light"
							disabled={!canPlay}
							title="Listen to the section (Shift+L)"
							aria-keyshortcuts="Shift+L"
							leftSection={<Volume2 size={18} />}
							onClick={session.playDemo}
						>
							Listen
						</Button>
						<Tooltip label="Start again (R)">
							<ActionIcon
								size={42}
								variant="default"
								aria-label="Start again"
								aria-keyshortcuts="R"
								onClick={session.restart}
							>
								<RotateCcw size={18} />
							</ActionIcon>
						</Tooltip>
						<Tooltip label="Hear the note you need next (Shift+H)">
							<ActionIcon
								size={42}
								variant="default"
								aria-label="Hear the current note"
								aria-keyshortcuts="Shift+H"
								disabled={!canHear}
								onClick={onHear}
							>
								<Ear size={18} />
							</ActionIcon>
						</Tooltip>
						{narrow ? (
							<Tooltip
								label={
									loopDrill
										? "Practice settings — loop drill on"
										: "Practice settings"
								}
							>
								<ActionIcon
									size={42}
									variant={loopDrill ? "light" : "default"}
									aria-label="Practice settings"
									aria-haspopup="dialog"
									aria-expanded={settingsOpen}
									onClick={openSettings}
								>
									<SlidersHorizontal size={18} />
								</ActionIcon>
							</Tooltip>
						) : null}
					</Group>
					{narrow ? null : <ControlGroup {...controlProps} />}
				</Group>
				{narrow ? (
					<PracticeStatusChips settings={controlProps} onOpen={openSettings} />
				) : null}
			</div>
			{narrow ? (
				<PracticeSettingsDrawer
					opened={settingsOpen}
					onClose={closeSettings}
					settings={controlProps}
				/>
			) : null}
		</>
	);
};

const PracticeIntro = ({ onDismiss }: { readonly onDismiss: () => void }) => (
	<Alert
		variant="light"
		color="violet"
		className="pt-intro"
		title="New here? Three easy steps"
		withCloseButton
		closeButtonLabel="Dismiss getting started tips"
		onClose={onDismiss}
		icon={<Lightbulb size={18} />}
	>
		<ol className="pt-intro__steps">
			<li>
				Press <strong>Listen</strong> to hear the section once.
			</li>
			<li>
				Press <strong>Play</strong> in <em>Wait for me</em> and play the glowing
				key — the notes wait for you.
			</li>
			<li>
				Try <em>Follow me</em> to let the roll move with your own playing, or{" "}
				<em>Keep time</em> for a steady beat — and <strong>By ear</strong> for a
				quiz.
			</li>
		</ol>
	</Alert>
);

export const PracticeTab = ({
	piece,
	fullPiece,
	range,
	ranges,
	slice,
	mode,
	speed,
	baseSpeed,
	loopDrill,
	hand,
	twoHands,
	onHandChange,
	otherHand,
	otherHandOn,
	accompaniment,
	onToggleOtherHand,
	autoRunToken,
	soundOn,
	metronomeOn,
	restartOnWrong,
	fingerHints,
	progress,
	log,
	pieces,
	tricky,
	hasNextSection,
	focusPlayRequest,
	onModeChange,
	onSpeedChange,
	onRangeChange,
	onNextSection,
	onToggleSound,
	onToggleMetronome,
	onToggleLoopDrill,
	onToggleFollowRestart,
	onToggleFingerHints,
	onClearTricky,
	onClearLog,
	onResetProgress,
	onOpenEar,
	onOpenRun,
	onFinish,
	microphone,
	midi,
}: PracticeTabProps) => {
	const [introDone, setIntroDone] = usePersistentState<boolean>(
		"piano-tutor:intro-done",
		false,
	);
	const [sheetOn, setSheetOn] = usePersistentState<boolean>(
		"piano-tutor:stage-sheet",
		true,
	);
	const [showLetters, setShowLetters] = usePersistentState<boolean>(
		"piano-tutor:sheet-letters",
		true,
	);
	const session = usePracticeSession({
		steps: slice.steps,
		bpm: piece.bpm,
		speed,
		mode,
		lengthBeats: slice.lengthBeats,
		beatsPerBar: piece.beatsPerBar,
		pulseBeats: pulseBeatsOf(piece.meter),
		accompaniment: otherHandOn ? accompaniment : undefined,
		metronome: metronomeOn,
		restartOnWrong,
		onFinish,
	});
	const { snapshot } = session;
	const playRef = useRef<HTMLButtonElement | null>(null);
	const [autoStarting, setAutoStarting] = useState(false);

	useEffect(() => {
		if (focusPlayRequest > 0) playRef.current?.focus();
	}, [focusPlayRequest]);

	useEffect(() => {
		if (snapshot.status === "playing" && !introDone) setIntroDone(true);
	}, [snapshot.status, introDone, setIntroDone]);

	useEffect(() => {
		if (
			!loopDrill ||
			snapshot.status !== "finished" ||
			snapshot.runKind !== "practice"
		) {
			return;
		}
		const timer = window.setTimeout(() => session.restart(), 1400);
		return () => window.clearTimeout(timer);
	}, [loopDrill, snapshot.status, snapshot.runKind, session.restart]);

	useEffect(() => {
		if (
			!loopDrill ||
			snapshot.status !== "finished" ||
			autoRunToken === 0 ||
			autoRunToken === lastAutoRunToken
		) {
			return;
		}
		lastAutoRunToken = autoRunToken;
		setAutoStarting(true);
		const timer = window.setTimeout(() => {
			setAutoStarting(false);
			session.toggle();
		}, 1000);
		return () => {
			window.clearTimeout(timer);
			setAutoStarting(false);
		};
	}, [autoRunToken, loopDrill, snapshot.status, session.toggle]);

	const expected = useMemo(() => {
		if (snapshot.status === "finished") return EMPTY_MIDIS;
		const step = slice.steps[snapshot.stepIndex];
		return step ? step.midis : EMPTY_MIDIS;
	}, [slice, snapshot.status, snapshot.stepIndex]);

	const [micCheckOpen, setMicCheckOpen] = useState(false);
	const handleToolbarMicToggle = () => {
		const turningOn =
			microphone.status === "off" || microphone.status === "error";
		microphone.toggle();
		if (turningOn && loadMicCalibration() === null) setMicCheckOpen(true);
	};
	const hearNote = () => {
		if (expected.length === 0) return;
		primeAudio();
		for (const midi of expected) playTone(midi, 1);
	};
	usePracticeViewShortcuts(setSheetOn, hearNote, handleToolbarMicToggle);
	useLetterNamesShortcut(setShowLetters);

	const attempted = snapshot.hits + snapshot.misses + snapshot.wrong;
	const accuracy = attempted === 0 ? null : accuracyOf(snapshot);
	const total = slice.steps.length;
	const onlyHand = singleHandInRange(fullPiece, range);
	const learnedSection = sectionLearned(progress, range.key, hand, onlyHand);
	const bestSection = sectionBestForHand(progress, range.key, hand, onlyHand);
	const allSectionsLearned = useMemo(() => {
		const phrases = ranges.filter(
			(entry) =>
				entry.key !== "all" &&
				(hand === "both" || rangeHasHand(fullPiece, entry, hand)),
		);
		return (
			phrases.length > 0 &&
			phrases.every((entry) =>
				sectionLearned(
					progress,
					entry.key,
					hand,
					singleHandInRange(fullPiece, entry),
				),
			)
		);
	}, [ranges, fullPiece, progress, hand]);

	const stepsDone = total === 0 ? 0 : Math.min(snapshot.stepIndex, total);
	const progressValue = total === 0 ? 0 : (100 * stepsDone) / total;

	return (
		<div className="pt-practice">
			<div className="pt-practice__main">
				{introDone ? null : (
					<PracticeIntro onDismiss={() => setIntroDone(true)} />
				)}
				<MobileSectionPicker
					ranges={ranges}
					fullPiece={fullPiece}
					range={range}
					progress={progress}
					hand={hand}
					onRangeChange={onRangeChange}
				/>
				<PracticeControls
					snapshot={snapshot}
					mode={mode}
					speed={speed}
					baseSpeed={baseSpeed}
					loopDrill={loopDrill}
					hand={hand}
					twoHands={twoHands}
					onHandChange={onHandChange}
					otherHand={otherHand}
					otherHandOn={otherHandOn}
					onToggleOtherHand={onToggleOtherHand}
					showSheet={sheetOn}
					fingerHints={fingerHints}
					soundOn={soundOn}
					metronomeOn={metronomeOn}
					restartOnWrong={restartOnWrong}
					micOn={microphone.status === "listening"}
					micStatus={microphone.status}
					lettersOn={showLetters}
					canHear={expected.length > 0}
					canPlay={total > 0}
					session={session}
					playRef={playRef}
					onModeChange={onModeChange}
					onSpeedChange={onSpeedChange}
					onToggleMic={handleToolbarMicToggle}
					onToggleSound={onToggleSound}
					onToggleLetters={() => setShowLetters(!showLetters)}
					onHear={hearNote}
					onToggleMetronome={onToggleMetronome}
					onToggleLoopDrill={onToggleLoopDrill}
					onToggleSheet={() => setSheetOn(!sheetOn)}
					onToggleFollowRestart={onToggleFollowRestart}
					onToggleFingerHints={onToggleFingerHints}
				/>
				<StageArea
					hand={hand}
					total={total}
					piece={piece}
					range={range}
					slice={slice}
					session={session}
					expected={expected}
					tricky={tricky}
					hasNextSection={hasNextSection}
					allSectionsLearned={allSectionsLearned}
					sectionLearned={learnedSection}
					sectionBest={bestSection}
					hidePracticeResult={loopDrill}
					loopSpeed={loopDrill ? speed : null}
					tempoBpm={Math.round(piece.bpm * speed)}
					showSheet={sheetOn}
					showLetters={showLetters}
					fingerHints={fingerHints}
					onNextSection={onNextSection}
				/>
				<PracticeHint
					empty={total === 0}
					snapshot={snapshot}
					range={range}
					mode={mode}
					restartOnWrong={restartOnWrong}
					loopDrill={loopDrill}
					speed={speed}
					autoStarting={autoStarting}
				/>
			</div>
			<PracticeSidebar
				fullPiece={fullPiece}
				ranges={ranges}
				range={range}
				hand={hand}
				progress={progress}
				log={log}
				pieces={pieces}
				tricky={tricky}
				onClearTricky={onClearTricky}
				onClearLog={onClearLog}
				onResetProgress={onResetProgress}
				onOpenEar={onOpenEar}
				onOpenRun={onOpenRun}
				onHandChange={onHandChange}
				onRangeChange={onRangeChange}
				microphone={microphone}
				midi={midi}
				progressValue={progressValue}
				stepsDone={stepsDone}
				stepsTotal={total}
				accuracy={accuracy}
				streak={snapshot.streak}
				mistakes={snapshot.wrong + snapshot.misses}
			/>
			{micCheckOpen ? (
				<MicCheckModal
					microphone={microphone}
					onClose={() => setMicCheckOpen(false)}
				/>
			) : null}
		</div>
	);
};
