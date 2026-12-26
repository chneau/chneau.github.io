import { Box, Stack, Tabs } from "@mantine/core";
import { BookOpen, Ear, Piano, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
	AppNav,
	Footer,
	type ShortcutGroup,
	SkipLink,
	useThemeMode,
} from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { playTone, primeAudio, setSoundEnabled } from "./audio";
import { EarTab } from "./components/EarTab";
import { HeroHeader } from "./components/HeroHeader";
import { PracticeTab } from "./components/PracticeTab";
import { SheetTab } from "./components/SheetTab";
import { SongPicker } from "./components/SongPicker";
import type { CustomSong } from "./custom-song";
import { NoteInputProvider, useNoteInput } from "./note-input";
import type { PracticeMode } from "./practice-engine";
import { EMPTY_PROGRESS, LEARNED_THRESHOLD } from "./progress";
import { isTypingTarget } from "./typing-target";
import { useLoopDrill } from "./useLoopDrill";
import { useMicrophone } from "./useMicrophone";
import { useMidiInput } from "./useMidiInput";
import { usePieceSelection } from "./usePieceSelection";
import { usePracticeRecording } from "./usePracticeRecording";
import { useSectionShortcuts } from "./useSectionShortcuts";

type TabKey = "practice" | "sheet" | "ear";

const SPEEDS = [0.5, 0.75, 1, 1.25];

const SHORTCUT_GROUPS: ShortcutGroup[] = [
	{
		title: "Practice tab",
		shortcuts: [
			{ keys: ["Space"], description: "Play or pause" },
			{ keys: ["L"], description: "Listen to the section" },
			{ keys: ["R"], description: "Start again" },
			{ keys: ["["], description: "Previous section" },
			{ keys: ["]"], description: "Next section" },
			{ keys: ["A–'"], description: "Play notes from the computer keyboard" },
			{ keys: ["Z", "X"], description: "Shift the typing octave down / up" },
			{ keys: ["1", "2", "3"], description: "Wait / Follow / Keep time" },
			{ keys: ["−", "+"], description: "Slower / faster speed" },
		],
	},
];

const isTabKey = (value: string | null): value is TabKey =>
	value === "practice" || value === "sheet" || value === "ear";

export const App = () => (
	<NoteInputProvider>
		<PianoTutorPage />
	</NoteInputProvider>
);

const PianoTutorPage = () => {
	const noteInput = useNoteInput();
	const [mode, setMode] = usePersistentState<PracticeMode>(
		"piano-tutor:mode",
		"wait",
	);
	const [speed, setSpeed] = usePersistentState<number>("piano-tutor:speed", 1);
	const [soundOn, setSoundOn] = usePersistentState<boolean>(
		"piano-tutor:sound",
		true,
	);
	const [metronomeOn, setMetronomeOn] = usePersistentState<boolean>(
		"piano-tutor:metronome",
		false,
	);

	const [followRestart, setFollowRestart] = usePersistentState<boolean>(
		"piano-tutor:follow-restart",
		true,
	);
	const [storedTab, setTab] = usePersistentState<string>(
		"piano-tutor:tab",
		"practice",
	);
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
		nextRangeKey,
		selectPiece,
		selectRange,
		saveCustom,
		removeCustom,
	} = usePieceSelection();
	const currentSpeed = SPEEDS.includes(speed) ? speed : 1;
	const loopDrill = useLoopDrill(currentSpeed);
	const practiceSpeed = loopDrill.speed;
	const sliceMidis = useMemo(
		() => slice.steps.flatMap((step) => step.midis),
		[slice],
	);
	const recording = usePracticeRecording(sliceMidis);
	const pieceProgress = recording.progress[piece.id] ?? EMPTY_PROGRESS;
	const learnedSections = phrases.filter(
		(entry) => (pieceProgress.sections[entry.key] ?? 0) >= LEARNED_THRESHOLD,
	).length;

	useEffect(() => {
		setSoundEnabled(soundOn);
	}, [soundOn]);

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

	const handlePieceChange = (value: string | null) => {
		selectPiece(value);
		loopDrill.reset();
	};

	const handleCustomSave = (song: CustomSong) => {
		saveCustom(song);
		loopDrill.reset();
	};

	const handleCustomRemove = () => {
		removeCustom();
		loopDrill.reset();
	};

	const handleStrike = useCallback((note: number) => {
		primeAudio();
		playTone(note, 0.7, { soft: true });
	}, []);

	const handleRangeChange = (key: string) => {
		if (key !== range.key) setFocusPlayRequest((count) => count + 1);
		selectRange(key);
		loopDrill.reset();
	};

	const handlePracticeRange = (key: string) => {
		setFocusPlayRequest((count) => count + 1);
		selectRange(key);
		loopDrill.reset();
		setTab("practice");
	};

	const rangeKeys = useMemo(() => ranges.map((entry) => entry.key), [ranges]);
	const handleSectionShortcut = useCallback(
		(key: string) => {
			setFocusPlayRequest((count) => count + 1);
			selectRange(key);
			loopDrill.reset();
		},
		[selectRange, loopDrill],
	);
	useSectionShortcuts({
		enabled: tab === "practice",
		keys: rangeKeys,
		activeKey: range.key,
		onSelect: handleSectionShortcut,
	});

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (tab !== "practice") return;
			if (isTypingTarget(event.target)) return;
			if (document.querySelector("dialog[open], [role='dialog']")) return;
			if (event.key === "1" || event.key === "2" || event.key === "3") {
				event.preventDefault();
				loopDrill.reset();
				setMode(
					event.key === "1" ? "wait" : event.key === "2" ? "follow" : "tempo",
				);
				return;
			}
			const slower = event.key === "-" || event.key === "_";
			const faster = event.key === "=" || event.key === "+";
			if (!slower && !faster) return;
			const index = SPEEDS.indexOf(currentSpeed);
			const delta = faster ? 1 : -1;
			const next =
				SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, index + delta))];
			if (next === undefined || next === currentSpeed) return;
			event.preventDefault();
			loopDrill.reset();
			setSpeed(next);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [tab, currentSpeed, loopDrill.reset, setMode, setSpeed]);

	return (
		<Box className="pt-page">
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
					maw={1280}
					mx="auto"
					px={{ base: "sm", sm: "md", lg: "xl" }}
					py="md"
				>
					<Stack gap="md">
						<header className="pt-hero pt-no-print">
							<HeroHeader
								piece={piece}
								phrasesCount={phrases.length}
								bestAccuracy={pieceProgress.bestAccuracy}
								learnedSections={learnedSections}
							/>
							<SongPicker
								pieces={pieces}
								piece={piece}
								progress={recording.progress}
								customSong={customSong}
								onPieceChange={handlePieceChange}
								onCustomSave={handleCustomSave}
								onCustomRemove={handleCustomRemove}
							/>
						</header>

						<Tabs
							value={tab}
							onChange={(value) => {
								if (isTabKey(value)) setTab(value);
							}}
							keepMounted={false}
							className="pt-tabs"
						>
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
							</Tabs.List>

							<Tabs.Panel value="practice" pt="md">
								<PracticeTab
									key={`${piece.id}|${range.key}|${practiceSpeed}|${mode}|${metronomeOn ? "tick" : "silent"}|${followRestart ? "strict" : "loose"}`}
									piece={piece}
									range={range}
									ranges={ranges}
									slice={slice}
									mode={mode}
									speed={practiceSpeed}
									baseSpeed={currentSpeed}
									loopDrill={loopDrill.enabled}
									autoRunToken={loopDrill.autoRunToken}
									soundOn={soundOn}
									metronomeOn={metronomeOn}
									restartOnWrong={followRestart}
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
									onClearTricky={() => recording.clearTricky(piece.id)}
									onOpenEar={() => setTab("ear")}
									onFinish={(result) => {
										recording.recordFinish(piece.id, range.key, result);
										loopDrill.handlePass(result);
									}}
									microphone={microphone}
									midi={midi}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="sheet" pt="md">
								<SheetTab
									key={piece.id}
									piece={piece}
									range={range}
									ranges={ranges}
									tricky={recording.trickyFor(piece.id)}
									microphone={microphone}
									onPracticeRange={handlePracticeRange}
									onStrike={handleStrike}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="ear" pt="md">
								<EarTab
									piece={piece}
									microphone={microphone}
									tricky={recording.trickyFor(piece.id)}
								/>
							</Tabs.Panel>
						</Tabs>
					</Stack>
				</Box>
			</main>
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
		</Box>
	);
};
