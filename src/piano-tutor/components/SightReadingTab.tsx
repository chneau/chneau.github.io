import {
	Badge,
	Button,
	Card,
	Group,
	ProgressRoot,
	ProgressSection,
	SegmentedControl,
	Stack,
	Switch,
	Text,
	Title,
} from "@mantine/core";
import { Eye, RefreshCw } from "lucide-react";
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
} from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { playChime, playTone, primeAudio } from "../audio";
import { fingerHintsForSteps } from "../fingering";
import { useNoteInput } from "../note-input";
import { groupSteps, uniqueMidis } from "../pieces";
import { starRatingFor } from "../progress";
import {
	generateSightExercise,
	initialSightRun,
	isSightDifficulty,
	pressSightNote,
	randomSightSeed,
	SIGHT_DIFFICULTIES,
	type SightRun,
	sightAccuracy,
	totalSightNotes,
} from "../sight-reading";
import { SightReadingSheet } from "./EngravedSheet";
import { Keyboard, type KeyFlash } from "./Keyboard";
import { StarRating } from "./StarRating";

const FLASH_MS = 260;

const promptFor = (
	run: SightRun,
	notice: "idle" | "hit" | "wrong" | "done" | "new",
	expectedCount: number,
	accuracy: number,
): string => {
	if (run.status === "done") {
		return `Complete — ${accuracy}% accuracy. Start a new exercise when you're ready.`;
	}
	const target = expectedCount > 1 ? "notes" : "key";
	if (notice === "wrong") return `Not that note — play the glowing ${target}.`;
	if (notice === "hit") return "Nice — keep reading.";
	if (notice === "new")
		return `New exercise ready — play the glowing ${target}.`;
	return `Read the sheet, then play the glowing ${target}.`;
};

export const SightReadingTab = ({
	fingerHints,
}: {
	readonly fingerHints: boolean;
}) => {
	const { subscribe } = useNoteInput();
	const [storedDifficulty, setStoredDifficulty] = usePersistentState<string>(
		"piano-tutor:sight-difficulty",
		"beginner",
	);
	const difficulty = isSightDifficulty(storedDifficulty)
		? storedDifficulty
		: "beginner";
	const [lettersOn, setLettersOn] = usePersistentState<boolean>(
		"piano-tutor:sight-letters",
		false,
	);
	const [seed, setSeed] = useState(() => randomSightSeed());
	const exercise = useMemo(
		() => generateSightExercise(difficulty, seed),
		[difficulty, seed],
	);
	const steps = useMemo(
		() => groupSteps(exercise.piece.notes),
		[exercise.piece.notes],
	);
	const totalNotes = useMemo(() => totalSightNotes(steps), [steps]);
	const stepFingerHints = useMemo(
		() => (fingerHints ? fingerHintsForSteps(steps) : []),
		[fingerHints, steps],
	);
	const [run, setRun] = useState<SightRun>(() => initialSightRun());
	const runRef = useRef(run);
	const [notice, setNotice] = useState<
		"idle" | "hit" | "wrong" | "done" | "new"
	>("idle");
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);
	const flashTimerRef = useRef(0);

	const triggerFlash = useCallback(
		(midi: number, verdict: KeyFlash["verdict"]) => {
			nonceRef.current += 1;
			setFlash({ midi, verdict, nonce: nonceRef.current });
			window.clearTimeout(flashTimerRef.current);
			flashTimerRef.current = window.setTimeout(() => setFlash(null), FLASH_MS);
		},
		[],
	);

	useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

	const resetRun = () => {
		window.clearTimeout(flashTimerRef.current);
		setFlash(null);
		const fresh = initialSightRun();
		runRef.current = fresh;
		setRun(fresh);
		setNotice("idle");
	};

	const pressNote = useCallback(
		(midi: number) => {
			const result = pressSightNote(runRef.current, steps, midi);
			if (result.verdict === "ignored") return;
			runRef.current = result.run;
			setRun(result.run);
			if (result.verdict === "wrong") {
				setNotice("wrong");
				triggerFlash(midi, "wrong");
				return;
			}
			setNotice(result.finished ? "done" : "hit");
			triggerFlash(midi, "hit");
			if (result.finished) playChime();
		},
		[steps, triggerFlash],
	);

	const onExternalNote = useEffectEvent((midi: number) => {
		if (runRef.current.status === "active") pressNote(midi);
	});

	useEffect(() => subscribe((midi) => onExternalNote(midi)), [subscribe]);

	const handleStrike = (midi: number) => {
		primeAudio();
		playTone(midi, 0.55, { soft: true });
		pressNote(midi);
	};

	const newExercise = () => {
		resetRun();
		setSeed((current) => (current + 1) >>> 0);
		setNotice("new");
	};

	const changeDifficulty = (value: string) => {
		if (!isSightDifficulty(value)) return;
		setStoredDifficulty(value);
		resetRun();
		setSeed((current) => (current + 1) >>> 0);
		setNotice("new");
	};

	const currentStep =
		run.status === "active" ? steps[run.stepIndex] : undefined;
	const currentFingerHints =
		run.status === "active" ? stepFingerHints[run.stepIndex] : undefined;
	const matchedNotes = new Set(run.matched);
	const expected =
		currentStep?.midis.filter((midi) => !matchedNotes.has(midi)) ?? [];
	const accuracy = sightAccuracy(run);
	const attempted = run.hits + run.wrong;
	const progress =
		totalNotes === 0 ? 0 : Math.round((100 * run.hits) / totalNotes);
	const stars = starRatingFor(accuracy);

	return (
		<Stack gap="md" className="pt-sight">
			<Card withBorder padding="md" className="pt-sight__setup">
				<Group justify="space-between" align="center">
					<div>
						<Title order={2} fz="h3">
							Sight reading
						</Title>
						<Text size="sm" c="dimmed" mt={2}>
							Fresh 2–4 bar drills. Read the staff, then play the glowing keys.
						</Text>
					</div>
					<Badge variant="light" color="violet" leftSection={<Eye size={12} />}>
						Reading drill
					</Badge>
				</Group>
				<Group
					justify="space-between"
					align="center"
					gap="xs"
					mt="sm"
					wrap="wrap"
				>
					<SegmentedControl
						size="xs"
						data={SIGHT_DIFFICULTIES}
						value={difficulty}
						aria-label="Sight-reading difficulty"
						onChange={changeDifficulty}
					/>
					<Group gap="xs" align="center" wrap="nowrap">
						<Switch
							size="xs"
							label="Letter names"
							checked={lettersOn}
							onChange={() => setLettersOn((current) => !current)}
						/>
						<Button
							size="xs"
							leftSection={<RefreshCw size={14} aria-hidden="true" />}
							onClick={newExercise}
						>
							New exercise
						</Button>
					</Group>
				</Group>
				<Text size="xs" c="dimmed" mt={6}>
					{exercise.piece.bars} bars · {exercise.piece.meter} ·{" "}
					{exercise.piece.bpm} BPM · {exercise.piece.origin} —{" "}
					{exercise.piece.blurb}
				</Text>
				<Text size="xs" c="dimmed" mt={2}>
					On-screen keys, computer keyboard (A–'), MIDI, or microphone.
				</Text>
			</Card>
			<div className="pt-sight__grid">
				<SightReadingSheet
					piece={exercise.piece}
					highlightIndex={run.status === "active" ? run.stepIndex : null}
					doneCount={run.stepIndex}
					wrong={flash?.verdict === "wrong"}
					showLetters={lettersOn}
				/>
				<Card withBorder padding="md" className="pt-sight__play">
					<Text
						fz="lg"
						fw={600}
						className="pt-sight__status"
						role="status"
						aria-live="polite"
					>
						{promptFor(run, notice, expected.length, accuracy)}
					</Text>
					<Text size="xs" c="dimmed" mt={6}>
						Notes {run.hits}/{totalNotes} · Accuracy{" "}
						{attempted === 0 ? "—" : `${accuracy}%`}
						{run.wrong > 0 ? ` · Extras ${run.wrong}` : ""}
					</Text>
					{run.status === "done" ? (
						<div className="pt-sight__result">
							<StarRating stars={stars} size={24} visibleLabel />
						</div>
					) : null}
					<ProgressRoot size="xs" radius="xl" mt={8}>
						<ProgressSection
							value={progress}
							color={run.status === "done" ? "teal" : "violet"}
							withAria={false}
							role="progressbar"
							aria-label="Sight-reading progress"
							aria-valuemin={0}
							aria-valuemax={totalNotes}
							aria-valuenow={run.hits}
							aria-valuetext={`${run.hits} of ${totalNotes} notes`}
						/>
					</ProgressRoot>
					<Keyboard
						low={exercise.piece.range[0]}
						high={exercise.piece.range[1]}
						label={`Sight-reading keyboard for ${exercise.piece.origin}`}
						used={uniqueMidis(exercise.piece.notes)}
						expected={expected}
						fingerHints={currentFingerHints}
						flash={flash}
						keyboardEnabled={run.status === "active"}
						onStrike={handleStrike}
					/>
				</Card>
			</div>
		</Stack>
	);
};
