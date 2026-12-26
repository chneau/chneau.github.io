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
import { playChime, playTone, primeAudio, setSoundEnabled } from "./audio";
import { EarTab } from "./components/EarTab";
import { HeroHeader } from "./components/HeroHeader";
import { PracticeTab } from "./components/PracticeTab";
import { SheetTab } from "./components/SheetTab";
import { SongPicker } from "./components/SongPicker";
import {
	buildCustomPiece,
	CUSTOM_PIECE_ID,
	type CustomSong,
	clearCustomSong,
	loadCustomSong,
	saveCustomSong,
} from "./custom-song";
import { NoteInputProvider, useNoteInput } from "./note-input";
import {
	type PhraseRange,
	PIECES,
	type Piece,
	phrasesOf,
	rangesOf,
	sliceOf,
	wholeRange,
} from "./pieces";
import type { PracticeMode, PracticeResult } from "./practice-engine";
import { appendRun, EMPTY_LOG, type PracticeLog } from "./practice-log";
import { EMPTY_PROGRESS, type ProgressMap, recordPractice } from "./progress";
import {
	clearTrickyFor,
	EMPTY_TRICKY,
	recordTricky,
	type TrickyMap,
} from "./tricky";
import { useMicrophone } from "./useMicrophone";
import { useMidiInput } from "./useMidiInput";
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
	const [pieceId, setPieceId] = usePersistentState<string>(
		"piano-tutor:piece",
		PIECES[0].id,
	);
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
	const [repeatOn, setRepeatOn] = usePersistentState<boolean>(
		"piano-tutor:repeat",
		false,
	);
	const [progress, setProgress] = usePersistentState<ProgressMap>(
		"piano-tutor:progress",
		{},
	);
	const [log, setLog] = usePersistentState<PracticeLog>(
		"piano-tutor:log",
		EMPTY_LOG,
	);
	const [tricky, setTricky] = usePersistentState<TrickyMap>(
		"piano-tutor:tricky",
		{},
	);
	const [tab, setTab] = useState<TabKey>("practice");
	const [focusPlayRequest, setFocusPlayRequest] = useState(0);
	const [rangeKey, setRangeKey] = usePersistentState<string>(
		"piano-tutor:range",
		"phrase-0",
	);
	const [customSong, setCustomSong] = useState<CustomSong | null>(() =>
		loadCustomSong(),
	);
	const theme = useThemeMode();

	const pieces = useMemo(
		() =>
			customSong ? [...PIECES, buildCustomPiece(customSong)] : [...PIECES],
		[customSong],
	);
	const piece = useMemo(
		() => pieces.find((entry) => entry.id === pieceId) ?? (PIECES[0] as Piece),
		[pieces, pieceId],
	);
	const currentSpeed = SPEEDS.includes(speed) ? speed : 1;
	const phrases = useMemo(() => phrasesOf(piece), [piece]);
	const ranges = useMemo(() => rangesOf(piece), [piece]);
	const range = useMemo<PhraseRange>(
		() =>
			ranges.find((entry) => entry.key === rangeKey) ??
			ranges[0] ??
			wholeRange(piece),
		[ranges, rangeKey, piece],
	);
	const slice = useMemo(() => sliceOf(piece, range), [piece, range]);
	const nextRangeKey = useMemo(() => {
		const index = phrases.findIndex((entry) => entry.key === range.key);
		const next = index >= 0 ? phrases[index + 1] : undefined;
		return next?.key ?? null;
	}, [phrases, range]);
	const pieceProgress = progress[piece.id] ?? EMPTY_PROGRESS;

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

	const recordFinish = useCallback(
		(targetPieceId: string, targetRangeKey: string, result: PracticeResult) => {
			if (result.runKind !== "practice") return;
			setProgress((previous) =>
				recordPractice(previous, targetPieceId, targetRangeKey, result),
			);
			setLog((previous) =>
				appendRun(previous, {
					at: Date.now(),
					pieceId: targetPieceId,
					rangeKey: targetRangeKey,
					accuracy: result.accuracy,
				}),
			);
			setTricky((previous) =>
				recordTricky(previous, targetPieceId, result.tricky),
			);
			if (result.accuracy >= 80) playChime();
		},
		[setProgress, setLog, setTricky],
	);

	const handlePieceChange = (value: string | null) => {
		if (!value) return;
		setPieceId(value);
		setRangeKey("phrase-0");
	};

	const handleCustomSave = (song: CustomSong) => {
		saveCustomSong(song);
		setCustomSong(song);
		setPieceId(CUSTOM_PIECE_ID);
		setRangeKey("phrase-0");
	};

	const handleCustomRemove = () => {
		clearCustomSong();
		setCustomSong(null);
		if (pieceId === CUSTOM_PIECE_ID) {
			setPieceId(PIECES[0].id);
			setRangeKey("phrase-0");
		}
	};

	const handleStrike = useCallback((note: number) => {
		primeAudio();
		playTone(note, 0.7, { soft: true });
	}, []);

	const handleRangeChange = (key: string) => {
		if (key !== range.key) setFocusPlayRequest((count) => count + 1);
		setRangeKey(key);
	};

	const handlePracticeRange = (key: string) => {
		setFocusPlayRequest((count) => count + 1);
		setRangeKey(key);
		setTab("practice");
	};

	const rangeKeys = useMemo(() => ranges.map((entry) => entry.key), [ranges]);
	const handleSectionShortcut = useCallback(
		(key: string) => {
			setFocusPlayRequest((count) => count + 1);
			setRangeKey(key);
		},
		[setRangeKey],
	);
	useSectionShortcuts({
		enabled: tab === "practice",
		keys: rangeKeys,
		activeKey: range.key,
		onSelect: handleSectionShortcut,
	});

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
							/>
							<SongPicker
								pieces={pieces}
								piece={piece}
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
									key={`${piece.id}|${range.key}|${currentSpeed}|${mode}|${metronomeOn ? "tick" : "silent"}`}
									piece={piece}
									range={range}
									ranges={ranges}
									slice={slice}
									mode={mode}
									speed={currentSpeed}
									soundOn={soundOn}
									metronomeOn={metronomeOn}
									repeatOn={repeatOn}
									progress={pieceProgress}
									log={log}
									pieces={pieces}
									tricky={tricky[piece.id] ?? EMPTY_TRICKY}
									hasNextSection={nextRangeKey !== null}
									focusPlayRequest={focusPlayRequest}
									onModeChange={setMode}
									onSpeedChange={setSpeed}
									onRangeChange={handleRangeChange}
									onNextSection={() => {
										if (!nextRangeKey) return;
										setFocusPlayRequest((count) => count + 1);
										setRangeKey(nextRangeKey);
									}}
									onToggleSound={() => setSoundOn(!soundOn)}
									onToggleMetronome={() => setMetronomeOn(!metronomeOn)}
									onToggleRepeat={() => setRepeatOn(!repeatOn)}
									onClearTricky={() =>
										setTricky((previous) => clearTrickyFor(previous, piece.id))
									}
									onOpenEar={() => setTab("ear")}
									onFinish={(result) =>
										recordFinish(piece.id, range.key, result)
									}
									microphone={microphone}
									midi={midi}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="sheet" pt="md">
								<SheetTab
									piece={piece}
									range={range}
									ranges={ranges}
									tricky={tricky[piece.id] ?? EMPTY_TRICKY}
									onPracticeRange={handlePracticeRange}
									onStrike={handleStrike}
								/>
							</Tabs.Panel>

							<Tabs.Panel value="ear" pt="md">
								<EarTab
									piece={piece}
									microphone={microphone}
									tricky={tricky[piece.id] ?? EMPTY_TRICKY}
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
