import {
	ActionIcon,
	Alert,
	Badge,
	Button,
	Card,
	Divider,
	Group,
	Progress,
	SegmentedControl,
	Stack,
	Switch,
	Text,
	Tooltip,
} from "@mantine/core";
import {
	Check,
	Pause,
	Play,
	Plug,
	RotateCcw,
	Volume2,
	VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playTone, primeAudio } from "../audio";
import {
	beatCountLabel,
	noteName,
	octaveOf,
	type PhraseRange,
	type Piece,
	type PieceSlice,
	pitchLetter,
} from "../pieces";
import {
	accuracyOf,
	createPracticeEngine,
	type PracticeEngine,
	type PracticeMode,
	type PracticeResult,
	type PracticeSnapshot,
} from "../practice-engine";
import { LEARNED_THRESHOLD, type PieceProgress } from "../progress";
import type { MicrophoneController } from "../useMicrophone";
import type { MidiController } from "../useMidiInput";
import { Keyboard, type KeyFlash } from "./Keyboard";
import { StageCanvas } from "./StageCanvas";

type PracticeTabProps = {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly slice: PieceSlice;
	readonly mode: PracticeMode;
	readonly speed: number;
	readonly soundOn: boolean;
	readonly progress: PieceProgress;
	readonly hasNextSection: boolean;
	readonly onModeChange: (mode: PracticeMode) => void;
	readonly onSpeedChange: (speed: number) => void;
	readonly onRangeChange: (key: string) => void;
	readonly onNextSection: () => void;
	readonly onToggleSound: () => void;
	readonly onFinish: (result: PracticeResult) => void;
	readonly subscribeInput: (listener: (midi: number) => void) => () => void;
	readonly microphone: MicrophoneController;
	readonly midi: MidiController;
};

const MODE_OPTIONS = [
	{ label: "Wait for me", value: "wait" },
	{ label: "Keep time", value: "tempo" },
];

const SPEED_OPTIONS = [
	{ label: "½×", value: "0.5" },
	{ label: "¾×", value: "0.75" },
	{ label: "1×", value: "1" },
	{ label: "1¼×", value: "1.25" },
];

const EMPTY_MIDIS: readonly number[] = [];

const initialSnapshot = (
	steps: PieceSlice["steps"],
	mode: PracticeMode,
): PracticeSnapshot => ({
	status: "idle",
	runKind: "practice",
	mode,
	stepIndex: 0,
	stepStatuses: steps.map(() => "pending"),
	hits: 0,
	misses: 0,
	wrong: 0,
	streak: 0,
	bestStreak: 0,
	waiting: false,
	notice: null,
	noticeTone: "info",
});

const captionFor = (snapshot: PracticeSnapshot): string => {
	if (snapshot.status === "idle") return "Ready";
	if (snapshot.status === "paused") return "Paused";
	if (snapshot.status === "finished") return "Done";
	if (snapshot.runKind === "demo") return "Listen";
	if (snapshot.mode === "wait")
		return snapshot.waiting ? "Your turn" : "Get ready";
	return "Keep time";
};

const hintFor = (snapshot: PracticeSnapshot, range: PhraseRange): string => {
	if (snapshot.status === "idle")
		return "Press Play, then play the glowing key — on your piano, on the keys below, or with the microphone.";
	if (snapshot.status === "paused") return "Press Play to carry on from here.";
	if (snapshot.status === "finished")
		return `${range.label} finished. Play again or move on to the next section.`;
	if (snapshot.runKind === "demo")
		return "Watch and listen — notes turn green as they are played.";
	if (snapshot.mode === "wait")
		return snapshot.waiting
			? "Play the glowing key. The notes wait for you."
			: "Watch the next note come down — it will wait at the line.";
	return "Follow the falling notes and play each one as it crosses the line.";
};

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

const MidiBlock = ({ midi }: { readonly midi: MidiController }) => {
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
			</Alert>
		);
	}
	if (midi.status === "ready") {
		return midi.deviceNames.length > 0 ? (
			<Text size="sm">
				Connected: <strong>{midi.deviceNames.join(", ")}</strong>
			</Text>
		) : (
			<Text size="xs" c="dimmed">
				No keyboard detected yet — plug one in and it will appear here
				automatically.
			</Text>
		);
	}
	return (
		<Button
			variant="light"
			size="xs"
			leftSection={<Plug size={14} />}
			loading={midi.status === "connecting"}
			onClick={midi.connect}
		>
			Connect a MIDI keyboard
		</Button>
	);
};

export const PracticeTab = ({
	piece,
	range,
	ranges,
	slice,
	mode,
	speed,
	soundOn,
	progress,
	hasNextSection,
	onModeChange,
	onSpeedChange,
	onRangeChange,
	onNextSection,
	onToggleSound,
	onFinish,
	subscribeInput,
	microphone,
	midi,
}: PracticeTabProps) => {
	const [snapshot, setSnapshot] = useState<PracticeSnapshot>(() =>
		initialSnapshot(slice.steps, mode),
	);
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);

	const [engine] = useState<PracticeEngine>(() =>
		createPracticeEngine(
			{
				steps: slice.steps,
				bpm: piece.bpm,
				speed,
				mode,
				lengthBeats: slice.lengthBeats,
			},
			{
				onSnapshot: setSnapshot,
				onVerdict: (note, verdict) => {
					nonceRef.current += 1;
					setFlash({ midi: note, verdict, nonce: nonceRef.current });
				},
				onFinish,
			},
		),
	);

	useEffect(() => () => engine.dispose(), [engine]);

	useEffect(
		() =>
			subscribeInput((note) => {
				engine.press(note);
			}),
		[subscribeInput, engine],
	);

	useEffect(() => {
		if (!flash) return;
		const timer = window.setTimeout(() => setFlash(null), 260);
		return () => window.clearTimeout(timer);
	}, [flash]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.isContentEditable ||
					["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
			) {
				return;
			}
			if (event.code === "Space") {
				event.preventDefault();
				primeAudio();
				engine.toggle();
				return;
			}
			const key = event.key.toLowerCase();
			if (key === "l") {
				primeAudio();
				engine.listen();
			} else if (key === "r") {
				primeAudio();
				engine.restart();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [engine]);

	const strike = useCallback(
		(note: number) => {
			primeAudio();
			playTone(note, 0.75, { soft: true });
			const verdict = engine.press(note);
			if (!verdict) {
				nonceRef.current += 1;
				setFlash({ midi: note, verdict: "neutral", nonce: nonceRef.current });
			}
		},
		[engine],
	);

	const togglePlay = () => {
		primeAudio();
		engine.toggle();
	};

	const listen = () => {
		primeAudio();
		engine.listen();
	};

	const restart = () => {
		primeAudio();
		engine.restart();
	};

	const activeStep =
		snapshot.status === "finished" || snapshot.status === "idle"
			? snapshot.status === "idle"
				? slice.steps[0]
				: undefined
			: slice.steps[snapshot.stepIndex];
	const expected = useMemo(
		() =>
			activeStep && snapshot.status !== "finished"
				? activeStep.midis
				: EMPTY_MIDIS,
		[activeStep, snapshot.status],
	);

	const attempted = snapshot.hits + snapshot.misses + snapshot.wrong;
	const accuracy = attempted === 0 ? null : accuracyOf(snapshot);
	const total = slice.steps.length;
	const progressValue =
		total === 0
			? 0
			: Math.min(100, (100 * Math.min(snapshot.stepIndex, total)) / total);
	const sectionBest = progress.sections[range.key];
	const isDemo = snapshot.runKind === "demo";
	const playing = snapshot.status === "playing";
	const activeBar = activeStep
		? Math.floor((slice.originBeat + activeStep.beat) / piece.beatsPerBar) + 1
		: null;
	const leadMidi = activeStep?.midis[0];
	const extraNotes = activeStep ? activeStep.midis.length - 1 : 0;
	const accuracyValue = accuracy ?? 0;
	const focusLabel = activeStep
		? `hold ${beatCountLabel(activeStep.duration)} beat${activeStep.duration === 1 ? "" : "s"}`
		: "Section finished";

	return (
		<div className="pt-practice">
			<div className="pt-practice__main">
				<Group gap="xs" wrap="wrap" className="pt-controls">
					<Button
						size="md"
						leftSection={playing ? <Pause size={18} /> : <Play size={18} />}
						onClick={togglePlay}
						className="pt-controls__play"
					>
						{playing
							? "Pause"
							: snapshot.status === "paused"
								? "Resume"
								: "Play"}
					</Button>
					<Button
						size="md"
						variant="light"
						leftSection={<Volume2 size={18} />}
						onClick={listen}
					>
						Listen
					</Button>
					<Tooltip label="Start again (R)">
						<ActionIcon
							size={42}
							variant="default"
							aria-label="Start again"
							onClick={restart}
						>
							<RotateCcw size={18} />
						</ActionIcon>
					</Tooltip>
					<Group
						gap="xs"
						w={{ base: "100%", sm: "auto" }}
						ml={{ base: 0, sm: "auto" }}
						style={{ flexWrap: "wrap" }}
					>
						<SegmentedControl
							size="sm"
							data={MODE_OPTIONS}
							value={mode}
							aria-label="Practice mode"
							onChange={(value) =>
								onModeChange(value === "tempo" ? "tempo" : "wait")
							}
						/>
						<SegmentedControl
							size="sm"
							data={SPEED_OPTIONS}
							value={String(speed)}
							aria-label="Speed"
							onChange={(value) => onSpeedChange(Number(value))}
						/>
						<Tooltip label={soundOn ? "Sound on" : "Sound off"}>
							<ActionIcon
								size={34}
								variant={soundOn ? "light" : "default"}
								aria-label={soundOn ? "Turn sound off" : "Turn sound on"}
								onClick={onToggleSound}
							>
								{soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
							</ActionIcon>
						</Tooltip>
					</Group>
				</Group>

				<div className="pt-stagewrap">
					<div className="pt-now">
						<div className="pt-now__left">
							<span className="pt-now__caption">{captionFor(snapshot)}</span>
							{leadMidi !== undefined ? (
								<span className="pt-now__note">
									{pitchLetter(leadMidi)}
									<small>{octaveOf(leadMidi)}</small>
									{extraNotes > 0 ? ` +${extraNotes}` : ""}
								</span>
							) : null}
							<span className="pt-now__hint">{focusLabel}</span>
						</div>
						<div className="pt-now__side">
							{activeBar !== null ? (
								<span>
									Bar {activeBar} of {piece.bars}
								</span>
							) : null}
							<span>
								{Math.min(snapshot.stepIndex + 1, total)} / {total}
							</span>
						</div>
					</div>
					<StageCanvas
						slice={slice}
						low={piece.range[0]}
						high={piece.range[1]}
						engine={engine}
					/>
					<Keyboard
						low={piece.range[0]}
						high={piece.range[1]}
						label={`Piano keys for ${piece.title}`}
						expected={expected}
						flash={flash}
						onStrike={strike}
					/>
					{snapshot.status === "paused" ? (
						<div className="pt-overlay">
							<div className="pt-overlay__card">
								<Text fw={700} fz="lg">
									Paused
								</Text>
								<Text size="sm" c="dimmed">
									Your place is kept.
								</Text>
								<Button
									mt="md"
									onClick={togglePlay}
									leftSection={<Play size={16} />}
								>
									Carry on
								</Button>
							</div>
						</div>
					) : null}
					{snapshot.status === "finished" ? (
						<div className="pt-overlay">
							<div className="pt-overlay__card">
								{isDemo ? (
									<>
										<Text fw={700} fz="lg">
											That is {range.label.toLowerCase()}
										</Text>
										<Text size="sm" c="dimmed" mt={4}>
											Now play it yourself — the notes are the same.
										</Text>
										<Group justify="center" mt="md" gap="xs">
											<Button
												onClick={togglePlay}
												leftSection={<Play size={16} />}
											>
												Play it yourself
											</Button>
											<Button variant="light" onClick={listen}>
												Listen again
											</Button>
										</Group>
									</>
								) : (
									<>
										<Text fw={700} fz="lg">
											{range.label} complete
										</Text>
										<Text className="pt-overlay__score">{accuracyValue}%</Text>
										<Text size="xs" c="dimmed" tt="uppercase" fw={600}>
											accuracy
										</Text>
										<Group justify="center" gap={6} mt="sm">
											<Badge variant="light" color="green">
												{snapshot.hits} / {total} notes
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
												Best streak {snapshot.bestStreak}
											</Badge>
										</Group>
										<Group justify="center" mt="md" gap="xs">
											<Button
												onClick={togglePlay}
												leftSection={<Play size={16} />}
											>
												Play again
											</Button>
											{hasNextSection ? (
												<Button variant="light" onClick={onNextSection}>
													Next section →
												</Button>
											) : null}
											<Button variant="subtle" onClick={listen}>
												Listen
											</Button>
										</Group>
									</>
								)}
							</div>
						</div>
					) : null}
				</div>

				{snapshot.notice ? (
					<Text
						className={`pt-notice pt-notice--${snapshot.noticeTone}`}
						role="status"
						aria-live="polite"
					>
						{snapshot.notice}
					</Text>
				) : (
					<Text className="pt-hint" size="sm">
						{hintFor(snapshot, range)}
					</Text>
				)}
			</div>

			<aside className="pt-practice__side">
				<Stack gap="sm">
					<Card withBorder padding="md">
						<Group justify="space-between" align="center">
							<Text fw={600}>This section</Text>
							<Badge variant="light">{range.label}</Badge>
						</Group>
						<Progress
							value={progressValue}
							size="lg"
							radius="xl"
							mt="sm"
							aria-label="Section progress"
						/>
						<div className="pt-stats">
							<div>
								<span>Accuracy</span>
								<strong>{accuracy === null ? "—" : `${accuracy}%`}</strong>
							</div>
							<div>
								<span>Streak</span>
								<strong>{snapshot.streak}</strong>
							</div>
							<div>
								<span>Mistakes</span>
								<strong>{snapshot.wrong + snapshot.misses}</strong>
							</div>
						</div>
						<Text size="xs" c="dimmed" mt="xs">
							{sectionBest === undefined
								? "Finish this section to set a best score."
								: `Best for this section: ${sectionBest}%${
										sectionBest >= LEARNED_THRESHOLD ? " — learned" : ""
									}`}
						</Text>
					</Card>

					<Card withBorder padding="md">
						<Text fw={600} mb="xs">
							Sections
						</Text>
						<div className="pt-sections">
							{ranges.map((entry) => {
								const best = progress.sections[entry.key];
								const active = entry.key === range.key;
								const learned = (best ?? 0) >= LEARNED_THRESHOLD;
								return (
									<button
										key={entry.key}
										type="button"
										className={`pt-section${active ? " is-active" : ""}`}
										aria-pressed={active}
										onClick={() => onRangeChange(entry.key)}
									>
										<span>{entry.label}</span>
										<span className="pt-section__meta">
											{learned ? <Check size={14} aria-hidden="true" /> : null}
											{best === undefined ? (active ? "Now" : "") : `${best}%`}
										</span>
									</button>
								);
							})}
						</div>
					</Card>

					<Card withBorder padding="md">
						<Text fw={600} mb="xs">
							Play with
						</Text>
						<Switch
							checked={microphone.status === "listening"}
							disabled={microphone.status === "requesting"}
							onChange={() => microphone.toggle()}
							label="Microphone"
							description="Listens to your own piano or keyboard. Best for one note at a time."
						/>
						{micStatusNote(microphone)}
						<MicMeter microphone={microphone} />
						<Divider my="sm" />
						<Text size="sm" fw={500} mb={6}>
							MIDI keyboard
						</Text>
						<MidiBlock midi={midi} />
						<Text size="xs" c="dimmed" mt="sm">
							The keys below always work by touch or click. Space plays and
							pauses, L listens, R starts again.
						</Text>
					</Card>
				</Stack>
			</aside>
		</div>
	);
};

const micStatusNote = (microphone: MicrophoneController) => {
	if (microphone.status === "requesting") {
		return (
			<Text size="xs" c="dimmed" mt="xs">
				Waiting for permission…
			</Text>
		);
	}
	if (microphone.status === "error" && microphone.error) {
		return (
			<Alert color="red" mt="xs" p="xs">
				{microphone.error}
			</Alert>
		);
	}
	return null;
};
