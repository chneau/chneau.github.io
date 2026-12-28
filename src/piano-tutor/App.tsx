import { Box, Stack, Tabs } from "@mantine/core";
import { BookOpen, Ear, Eye, Piano, Play } from "lucide-react";
import {
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import {
	AppNav,
	Footer,
	type ShortcutGroup,
	SkipLink,
	useThemeMode,
} from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { setSoundEnabled } from "./audio";
import { EarPanel } from "./components/EarTab";
import { HeroHeader } from "./components/HeroHeader";
import { PracticeTab } from "./components/PracticeTab";
import { SheetTab } from "./components/SheetTab";
import { SightReadingTab } from "./components/SightReadingTab";
import { SongPicker } from "./components/SongPicker";
import type { CustomSong } from "./custom-song";
import { NoteInputProvider, useNoteInput } from "./note-input";
import {
	type HandMode,
	type PhraseRange,
	type Piece,
	rangeHasHand,
	singleHandInRange,
} from "./pieces";
import type { PracticeMode } from "./practice-engine";
import { dayStreak } from "./practice-log";
import { SPEED_OPTIONS } from "./practice-options";
import { EMPTY_PROGRESS, type ProgressMap, sectionLearned } from "./progress";
import { isTypingTarget } from "./typing-target";
import { selectionUrl } from "./url-state";
import { useLoopDrill } from "./useLoopDrill";
import { useMicrophone } from "./useMicrophone";
import { useMidiInput } from "./useMidiInput";
import { usePianoActions } from "./usePianoActions";
import { usePieceSelection } from "./usePieceSelection";
import { usePracticeRecording } from "./usePracticeRecording";
import { usePracticeShortcuts } from "./usePracticeShortcuts";
import { useSectionShortcuts } from "./useSectionShortcuts";

type TabKey = "practice" | "sheet" | "ear" | "sight";

const SPEEDS = SPEED_OPTIONS.map((option) => Number(option.value));

const handPhrasesFor = (
	phrases: readonly PhraseRange[],
	piece: Piece,
	hand: HandMode,
): readonly PhraseRange[] =>
	hand === "both"
		? phrases
		: phrases.filter(
				(entry) => entry.key === "all" || rangeHasHand(piece, entry, hand),
			);

const pageTitleFor = (
	title: string,
	range: PhraseRange,
	hand: HandMode,
): string => {
	const handLabel =
		hand === "right" ? " · Right hand" : hand === "left" ? " · Left hand" : "";
	const sectionLabel = range.key === "all" ? "" : ` · ${range.label}`;
	return `${title}${sectionLabel}${handLabel} — Piano Tutor`;
};

const SHORTCUT_GROUPS: ShortcutGroup[] = [
	{
		title: "Practice tab",
		shortcuts: [
			{ keys: ["Space"], description: "Play or pause" },
			{ keys: ["Esc"], description: "Pause or resume" },
			{ keys: ["Shift", "L"], description: "Listen to the section" },
			{ keys: ["Shift", "H"], description: "Hear the note you need next" },
			{ keys: ["R"], description: "Start again" },
			{ keys: ["["], description: "Previous section" },
			{ keys: ["]"], description: "Next section" },
			{ keys: ["A–'"], description: "Play notes from the computer keyboard" },
			{ keys: ["Z", "X"], description: "Shift the typing octave down / up" },
			{ keys: ["1", "2", "3"], description: "Wait / Follow / Keep time" },
			{ keys: ["M"], description: "Metronome on / off in Keep time" },
			{ keys: ["V"], description: "Sound on / off" },
			{ keys: ["Shift", "M"], description: "Microphone on / off" },
			{ keys: ["Shift", "D"], description: "Loop drill on / off" },
			{ keys: ["Shift", "R"], description: "Restart on a slip in Follow" },
			{
				keys: ["Shift", "A"],
				description: "Accompaniment hand on / off (single-hand practice)",
			},
			{ keys: ["Shift", "S"], description: "Sheet strip on / off" },
			{ keys: ["N"], description: "Letter names on / off" },
			{ keys: ["−", "+"], description: "Slower / faster speed" },
			{ keys: ["0"], description: "Reset speed to 100%" },
		],
	},
	{
		title: "Cheat sheet tab",
		shortcuts: [
			{
				keys: ["R"],
				description: "Restart follow from the top (follow on)",
			},
			{ keys: ["N"], description: "Letter names on / off" },
			{
				keys: ["Shift", "H"],
				description: "Hear the next notes (follow on)",
			},
			{ keys: ["A–'"], description: "Play notes from the computer keyboard" },
			{ keys: ["Z", "X"], description: "Shift the typing octave down / up" },
		],
	},
	{
		title: "By ear tab",
		shortcuts: [
			{
				keys: ["A–'"],
				description: "Answer on the active card with the computer keyboard",
			},
			{
				keys: ["Z", "X"],
				description: "Shift the typing octave down / up",
			},
		],
	},
	{
		title: "Sight reading tab",
		shortcuts: [
			{
				keys: ["A–'"],
				description: "Play notes from the computer keyboard",
			},
			{
				keys: ["Z", "X"],
				description: "Shift the typing octave down / up",
			},
		],
	},
];

const pointerControlFor = (target: EventTarget): HTMLElement | null =>
	target instanceof Element
		? (target.closest<HTMLElement>(
				"button, input, label, [role='radio'], [role='tab'], [role='button']",
			) ?? null)
		: null;

const releasePointerFocus = (event: ReactPointerEvent<HTMLDivElement>) => {
	if (event.pointerType === "mouse" && event.button !== 0) return;
	const control = pointerControlFor(event.target);
	const associated =
		control instanceof HTMLLabelElement ? control.control : null;
	window.setTimeout(() => {
		const active = document.activeElement;
		if (!(active instanceof HTMLElement)) return;
		if (!active.closest(".pt-page") || isTypingTarget(active)) return;
		if (
			control !== null &&
			(active === control || control.contains(active) || active === associated)
		) {
			active.blur();
		}
	}, 0);
};

const isTabKey = (value: string | null): value is TabKey =>
	value === "practice" ||
	value === "sheet" ||
	value === "ear" ||
	value === "sight";

const PAGE_FOOTER = (
	<Footer
		left="Piano Tutor · audio and microphone stay on your device"
		right={
			<a
				href="https://github.com/chneau/chneau.github.io"
				target="_blank"
				rel="noreferrer"
			>
				Source on GitHub
			</a>
		}
	/>
);

const PianoTutorTabList = () => (
	<Tabs.List className="pt-no-print">
		<Tabs.Tab value="practice" leftSection={<Play size={13} />}>
			Practice
		</Tabs.Tab>
		<Tabs.Tab value="sheet" leftSection={<BookOpen size={13} />}>
			Cheat sheet
		</Tabs.Tab>
		<Tabs.Tab value="ear" leftSection={<Ear size={13} />}>
			By ear
		</Tabs.Tab>
		<Tabs.Tab value="sight" leftSection={<Eye size={13} />}>
			Sight read
		</Tabs.Tab>
	</Tabs.List>
);

type HeroSectionProps = {
	readonly piece: Piece;
	readonly phrasesCount: number;
	readonly learnedSections: number;
	readonly learnableSections: number;
	readonly hand: HandMode;
	readonly streak: number;
	readonly pieces: readonly Piece[];
	readonly progress: ProgressMap;
	readonly customSong: CustomSong | null;
	readonly shareUrl: string;
	readonly onPieceChange: (value: string | null) => void;
	readonly onCustomSave: (song: CustomSong) => void;
	readonly onCustomRemove: () => void;
};

const HeroSection = ({
	piece,
	phrasesCount,
	learnedSections,
	learnableSections,
	hand,
	streak,
	pieces,
	progress,
	customSong,
	shareUrl,
	onPieceChange,
	onCustomSave,
	onCustomRemove,
}: HeroSectionProps) => (
	<header className="pt-hero pt-no-print">
		<HeroHeader
			piece={piece}
			phrasesCount={phrasesCount}
			progress={progress[piece.id] ?? EMPTY_PROGRESS}
			learnedSections={learnedSections}
			learnableSections={learnableSections}
			hand={hand}
			streak={streak}
		/>
		<SongPicker
			pieces={pieces}
			piece={piece}
			hand={hand}
			progress={progress}
			customSong={customSong}
			shareUrl={shareUrl}
			onPieceChange={onPieceChange}
			onCustomSave={onCustomSave}
			onCustomRemove={onCustomRemove}
		/>
	</header>
);

const usePracticePreferences = () => {
	const [mode, setMode] = usePersistentState<PracticeMode>(
		"piano-tutor:mode",
		"wait",
	);
	const [speed, setSpeed] = usePersistentState<number>("piano-tutor:speed", 1);
	const [soundOn, setSoundOn] = usePersistentState("piano-tutor:sound", true);
	const [metronomeOn, setMetronomeOn] = usePersistentState<boolean>(
		"piano-tutor:metronome",
		false,
	);
	const [fingerHints, setFingerHints] = usePersistentState<boolean>(
		"piano-tutor:finger-hints",
		false,
	);
	const [followRestart, setFollowRestart] = usePersistentState<boolean>(
		"piano-tutor:follow-restart",
		true,
	);
	useEffect(() => {
		setSoundEnabled(soundOn);
	}, [soundOn]);
	return {
		mode,
		setMode,
		speed,
		setSpeed,
		soundOn,
		setSoundOn,
		metronomeOn,
		setMetronomeOn,
		fingerHints,
		setFingerHints,
		followRestart,
		setFollowRestart,
	};
};

export const App = () => (
	<NoteInputProvider>
		<PianoTutorPage />
	</NoteInputProvider>
);

const PianoTutorPage = () => {
	const noteInput = useNoteInput();
	const {
		mode,
		setMode,
		speed,
		setSpeed,
		soundOn,
		setSoundOn,
		metronomeOn,
		setMetronomeOn,
		fingerHints,
		setFingerHints,
		followRestart,
		setFollowRestart,
	} = usePracticePreferences();
	const [storedTab, setTab] = usePersistentState("piano-tutor:tab", "practice");
	const tab: TabKey = isTabKey(storedTab) ? storedTab : "practice";
	const [focusPlayRequest, setFocusPlayRequest] = useState(0);
	const theme = useThemeMode();
	const {
		pieces,
		piece,
		customSong,
		phrases,
		ranges,
		range,
		slice,
		practicePiece,
		twoHands,
		hand,
		otherHand,
		otherHandOn,
		accompaniment,
		changeHand,
		toggleOtherHand,
		nextRangeKey,
		selectPiece,
		selectRange,
		openRun,
		saveCustom,
		removeCustom,
	} = usePieceSelection();
	const currentSpeed = SPEEDS.includes(speed) ? speed : 1;
	const loopDrill = useLoopDrill(currentSpeed);
	const toggleAccompaniment = () => {
		loopDrill.reset();
		toggleOtherHand();
	};
	const sliceMidis = useMemo(
		() => slice.steps.flatMap((step) => step.midis),
		[slice],
	);
	const recording = usePracticeRecording(sliceMidis);
	const pieceProgress = recording.progress[piece.id] ?? EMPTY_PROGRESS;
	const learnablePhrases = useMemo(
		() => handPhrasesFor(phrases, piece, hand),
		[phrases, hand, piece],
	);
	const learnedSections = learnablePhrases.filter((entry) =>
		sectionLearned(
			pieceProgress,
			entry.key,
			hand,
			singleHandInRange(piece, entry),
		),
	).length;
	const streak = dayStreak(recording.log, Date.now());

	useEffect(() => {
		document.title = pageTitleFor(piece.title, range, hand);
	}, [piece.title, range, hand]);

	const microphone = useMicrophone();
	const midi = useMidiInput(
		useCallback((note: number) => noteInput.emit(note, "midi"), [noteInput]),
	);

	useEffect(
		() =>
			microphone.subscribe((note) => {
				noteInput.emit(note, "microphone");
			}),
		[microphone.subscribe, noteInput],
	);

	const {
		handlePieceChange,
		handleCustomSave,
		handleCustomRemove,
		handleStrike,
		handleRangeChange,
		handleHandChange,
		handlePracticeRange,
		handleResetProgress,
		handleOpenEar,
		handleOpenRun,
		handleSectionShortcut,
	} = usePianoActions({
		selectPiece,
		saveCustom,
		removeCustom,
		resetPiece: recording.resetPiece,
		resetLoop: loopDrill.reset,
		selectRange,
		activePieceId: piece.id,
		activePieceRevision: piece.revision ?? 0,
		changeHand,
		openRun,
		setFocusPlayRequest,
		setTab,
	});

	const rangeKeys = useMemo(
		() => handPhrasesFor(ranges, piece, hand).map((entry) => entry.key),
		[ranges, hand, piece],
	);
	useSectionShortcuts({
		enabled: tab === "practice",
		keys: rangeKeys,
		activeKey: range.key,
		onSelect: handleSectionShortcut,
	});

	usePracticeShortcuts({
		tab,
		speed: currentSpeed,
		speeds: SPEEDS,
		onMode: setMode,
		onSpeed: setSpeed,
		onResetLoop: loopDrill.reset,
		onToggleMetronome:
			mode === "tempo" ? () => setMetronomeOn((on) => !on) : undefined,
		onToggleSound: () => setSoundOn((on) => !on),
		onToggleLoopDrill: loopDrill.toggle,
		onToggleFollowRestart:
			mode === "follow" ? () => setFollowRestart((on) => !on) : undefined,
		onToggleAccompaniment: otherHand ? toggleAccompaniment : undefined,
	});

	return (
		<Box className="pt-page" onPointerUp={releasePointerFocus}>
			<SkipLink />
			<AppNav
				icon={<Piano size={22} />}
				title="Piano Tutor"
				subtitle="Learn songs by playing"
				shortcuts={SHORTCUT_GROUPS}
				theme={{ dark: theme.dark, onToggle: theme.toggle }}
			/>
			<main id="main" className="pt-main">
				<Box
					className="pt-shell"
					maw={1280}
					mx="auto"
					px={{ base: "sm", sm: "md", lg: "xl" }}
					py={{ base: 8, sm: "md" }}
				>
					<Stack gap="md" className="pt-page__stack">
						<HeroSection
							piece={piece}
							phrasesCount={phrases.length}
							learnedSections={learnedSections}
							learnableSections={learnablePhrases.length}
							hand={hand}
							streak={streak}
							pieces={pieces}
							progress={recording.progress}
							customSong={customSong}
							shareUrl={selectionUrl(piece.id, range.key, hand)}
							onPieceChange={handlePieceChange}
							onCustomSave={handleCustomSave}
							onCustomRemove={handleCustomRemove}
						/>

						<Tabs
							value={tab}
							onChange={(value) => {
								if (isTabKey(value)) setTab(value);
							}}
							keepMounted={false}
							className="pt-tabs"
						>
							<PianoTutorTabList />

							<Tabs.Panel value="practice" pt={{ base: 8, sm: "md" }}>
								<PracticeTab
									key={`${piece.id}|${piece.revision ?? 0}|${range.key}|${hand}|${otherHandOn ? "duo" : "solo"}|${mode}`}
									piece={practicePiece}
									fullPiece={piece}
									hand={hand}
									twoHands={twoHands}
									onHandChange={handleHandChange}
									otherHand={otherHand}
									otherHandOn={otherHandOn}
									accompaniment={accompaniment}
									onToggleOtherHand={toggleAccompaniment}
									range={range}
									ranges={ranges}
									slice={slice}
									mode={mode}
									speed={loopDrill.speed}
									baseSpeed={currentSpeed}
									loopDrill={loopDrill.enabled}
									autoRunToken={loopDrill.autoRunToken}
									soundOn={soundOn}
									metronomeOn={metronomeOn}
									restartOnWrong={followRestart}
									fingerHints={fingerHints}
									progress={pieceProgress}
									log={recording.log}
									pieces={pieces}
									tricky={recording.trickyFor(piece.id)}
									hasNextSection={nextRangeKey !== null}
									focusPlayRequest={focusPlayRequest}
									onModeChange={(next) => {
										loopDrill.reset();
										setMode(next);
									}}
									onSpeedChange={(next) => {
										loopDrill.reset();
										setSpeed(next);
									}}
									onRangeChange={handleRangeChange}
									onNextSection={() => {
										if (!nextRangeKey) return;
										setFocusPlayRequest((count) => count + 1);
										selectRange(nextRangeKey);
										loopDrill.reset();
									}}
									onToggleSound={() => setSoundOn(!soundOn)}
									onToggleMetronome={() => setMetronomeOn(!metronomeOn)}
									onToggleLoopDrill={loopDrill.toggle}
									onToggleFollowRestart={() => {
										loopDrill.reset();
										setFollowRestart(!followRestart);
									}}
									onToggleFingerHints={() => setFingerHints(!fingerHints)}
									onClearTricky={() => recording.clearTricky(piece.id)}
									onClearLog={recording.clearLog}
									onResetProgress={handleResetProgress}
									onOpenEar={handleOpenEar}
									onOpenRun={handleOpenRun}
									onFinish={(result) => {
										recording.recordFinish(piece.id, range.key, result, hand);
										loopDrill.handlePass(result);
									}}
									microphone={microphone}
									midi={midi}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="sheet" pt={{ base: 8, sm: "md" }}>
								<SheetTab
									key={`${piece.id}|${piece.revision ?? 0}`}
									piece={piece}
									range={range}
									ranges={ranges}
									tricky={recording.trickyFor(piece.id)}
									sectionProgress={pieceProgress}
									microphone={microphone}
									hand={hand}
									twoHands={twoHands}
									onHandChange={handleHandChange}
									onPracticeRange={handlePracticeRange}
									onRangeChange={handleRangeChange}
									onStrike={handleStrike}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="ear" pt={{ base: 8, sm: "md" }}>
								<EarPanel
									piece={piece}
									microphone={microphone}
									tricky={recording.trickyFor(piece.id)}
									hand={hand}
									twoHands={twoHands}
									onHandChange={changeHand}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="sight" pt={{ base: 8, sm: "md" }}>
								<SightReadingTab fingerHints={fingerHints} />
							</Tabs.Panel>
						</Tabs>
					</Stack>
				</Box>
			</main>
			{PAGE_FOOTER}
		</Box>
	);
};
