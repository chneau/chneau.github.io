import { Badge, Button, Card, Group, Stack, Text, Title } from "@mantine/core";
import { Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import { useNoteInput } from "../note-input";
import {
	beatCountLabel,
	groupSteps,
	noteName,
	octaveOf,
	type PhraseRange,
	type Piece,
	type PieceNote,
	pitchLetter,
	uniqueMidis,
	usedKeyLetters,
} from "../pieces";
import { LEARNED_THRESHOLD, type PieceProgress } from "../progress";
import {
	followPress,
	initialSheetFollow,
	noteFollowFlags,
	type SheetFollowState,
} from "../sheet-follow";
import { type TrickyCounts, topTricky, trickyMidis } from "../tricky";
import type { MicrophoneController } from "../useMicrophone";
import { EngravedSheet } from "./EngravedSheet";
import { Keyboard, type KeyFlash } from "./Keyboard";
import { SheetFollowCard } from "./SheetFollowCard";

const FLASH_MS = 260;

type StoredFollowProgress = {
	readonly pieceId: string;
	readonly cursor: number;
	readonly partial: readonly number[];
};

type SheetTabProps = {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly tricky: TrickyCounts;
	readonly sectionProgress: PieceProgress;
	readonly microphone: MicrophoneController;
	readonly onPracticeRange: (key: string) => void;
	readonly onStrike: (midi: number) => void;
};

type BarNotes = {
	readonly bar: number;
	readonly notes: readonly PieceNote[];
};

const barsOf = (piece: Piece): readonly BarNotes[] => {
	const bars: BarNotes[] = [];
	for (let bar = 1; bar <= piece.bars; bar++) {
		const start = (bar - 1) * piece.beatsPerBar;
		const end = start + piece.beatsPerBar;
		const notes = piece.notes
			.filter((note) => note.start >= start - 1e-6 && note.start < end - 1e-6)
			.sort(
				(left, right) => left.start - right.start || left.midi - right.midi,
			);
		bars.push({ bar, notes });
	}
	return bars;
};

export const SheetTab = ({
	piece,
	range,
	ranges,
	tricky,
	sectionProgress,
	microphone,
	onPracticeRange,
	onStrike,
}: SheetTabProps) => {
	const bars = useMemo(() => barsOf(piece), [piece]);
	const usedMidis = useMemo(() => uniqueMidis(piece.notes), [piece]);
	const letters = useMemo(() => usedKeyLetters(piece.notes), [piece]);
	const trickyNotes = useMemo(() => topTricky(tricky, 5), [tricky]);
	const trickySet = useMemo(() => trickyMidis(tricky), [tricky]);
	const steps = useMemo(() => groupSteps(piece.notes), [piece]);
	const { subscribe } = useNoteInput();
	const [follow, setFollow] = usePersistentState<boolean>(
		"piano-tutor:sheet-follow",
		false,
	);
	const [showLetters, setShowLetters] = usePersistentState<boolean>(
		"piano-tutor:sheet-letters",
		true,
	);
	const [progress, setProgress] = usePersistentState<StoredFollowProgress>(
		"piano-tutor:sheet-follow-progress",
		{ pieceId: "", cursor: 0, partial: [] },
	);
	const [followState, setFollowState] = useState<SheetFollowState>(() => {
		if (progress.pieceId !== piece.id) return initialSheetFollow();
		return {
			cursor: Math.min(progress.cursor, steps.length),
			partial: progress.partial,
			wrong: null,
		};
	});
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);
	const flashTimerRef = useRef(0);
	const activeStep = follow ? steps[followState.cursor] : undefined;
	const activeBarIndex = activeStep
		? Math.floor(activeStep.beat / piece.beatsPerBar) + 1
		: null;
	const highlightIndex =
		follow && followState.cursor < steps.length ? followState.cursor : null;
	const followDone = steps.length > 0 && followState.cursor >= steps.length;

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

	const followStateRef = useRef<SheetFollowState>(followState);
	const resetFollow = () => {
		const fresh = initialSheetFollow();
		followStateRef.current = fresh;
		setFollowState(fresh);
		setProgress({ pieceId: piece.id, cursor: 0, partial: [] });
	};
	const applyFollowNote = useCallback(
		(midi: number) => {
			const outcome = followPress(followStateRef.current, midi, steps);
			followStateRef.current = outcome.state;
			setFollowState(outcome.state);
			setProgress({
				pieceId: piece.id,
				cursor: outcome.state.cursor,
				partial: outcome.state.partial,
			});
			triggerFlash(midi, outcome.verdict === "wrong" ? "wrong" : "hit");
		},
		[steps, triggerFlash, piece.id, setProgress],
	);

	useEffect(() => {
		if (!follow) return;
		return subscribe(applyFollowNote);
	}, [follow, subscribe, applyFollowNote]);

	const handleKeyStrike = (midi: number) => {
		onStrike(midi);
		if (follow) applyFollowNote(midi);
	};

	const handlePickBar = useCallback(
		(_stepBeat: number, bar: number) => {
			const target = ranges.find(
				(entry) => bar >= entry.startBar && bar <= entry.endBar,
			);
			if (target) onPracticeRange(target.key);
		},
		[ranges, onPracticeRange],
	);

	const handleFollowChange = (on: boolean) => {
		setFollow(on);
	};

	return (
		<Stack gap="md" className="pt-sheet">
			<div className="pt-sheet__head">
				<div>
					<Title order={2} className="pt-sheet__title">
						{piece.title} — sheet music
					</Title>
					<Text size="sm" c="dimmed">
						{piece.composer} · {piece.origin} · {piece.bpm} BPM · {piece.bars}{" "}
						bars
					</Text>
				</div>
				<Button
					className="pt-no-print"
					variant="light"
					leftSection={<Printer size={16} />}
					onClick={() => window.print()}
				>
					Print this sheet
				</Button>
			</div>

			<Card withBorder padding="md" className="pt-no-print pt-sheet__keys">
				<Group justify="space-between" gap="xs" mb="xs">
					<Text fw={600}>The keys this piece uses</Text>
					<Group gap={6}>
						{trickyNotes.length > 0 ? (
							<Badge variant="light" color="red">
								Tricky{" "}
								{trickyNotes
									.slice(0, 3)
									.map((entry) => `${noteName(entry.midi)} ×${entry.count}`)
									.join(" · ")}
							</Badge>
						) : null}
						<Badge variant="light" color="violet">
							{letters.join(" · ")}
						</Badge>
					</Group>
				</Group>
				<Keyboard
					low={piece.range[0]}
					high={piece.range[1]}
					label={`Keys used in ${piece.title} — tap to hear them`}
					used={usedMidis}
					flash={flash}
					onStrike={handleKeyStrike}
				/>
				<Text size="xs" c="dimmed" mt="xs">
					Tap any key to hear it — the keys this piece uses are tinted.
				</Text>
			</Card>

			<Card withBorder padding="md" className="pt-no-print pt-sheet__jump">
				<Text fw={600} mb="xs">
					Jump to a section
				</Text>
				<Group gap="xs">
					{ranges.map((entry) => {
						const best = sectionProgress.sections[entry.key];
						const learned = (best ?? 0) >= LEARNED_THRESHOLD;
						return (
							<Button
								key={entry.key}
								size="xs"
								variant={entry.key === range.key ? "filled" : "light"}
								onClick={() => onPracticeRange(entry.key)}
							>
								{learned ? "✓ " : ""}
								{entry.label}
								{best !== undefined && !learned ? ` · ${best}%` : ""}
							</Button>
						);
					})}
				</Group>
				<Text size="xs" c="dimmed" mt="xs">
					Pressing a section opens it in the practice view.
				</Text>
			</Card>

			<SheetFollowCard
				follow={follow}
				onFollowChange={handleFollowChange}
				state={followState}
				steps={steps}
				microphone={microphone}
				onRestart={resetFollow}
				onPlayNote={onStrike}
				onOpenPractice={
					followDone ? () => onPracticeRange(range.key) : undefined
				}
			/>

			<EngravedSheet
				piece={piece}
				highlightIndex={highlightIndex}
				doneCount={follow ? followState.cursor : 0}
				tricky={trickySet}
				onPickStep={handlePickBar}
				showLetters={showLetters}
				onToggleLetters={() => setShowLetters(!showLetters)}
			/>

			<div className="pt-sheet__legend">
				<span>
					<strong>How to read it:</strong> play the bars left to right, top to
					bottom. <strong>G♯</strong> is the black key between G and A. The
					small number beside a letter is how many beats to hold it.
					{trickyNotes.length > 0
						? " Notes outlined in red are your tricky notes — the ones you missed or fumbled in practice."
						: ""}{" "}
					Tap a bar name to practise that section.
				</span>
			</div>

			<div className="pt-sheet__bars">
				{bars.map(({ bar, notes }) => {
					const inRange = bar >= range.startBar && bar <= range.endBar;
					const following = activeBarIndex === bar;
					return (
						<div
							key={bar}
							className={`pt-sheet__bar${inRange ? " is-in-range" : ""}${following ? " is-following" : ""}`}
						>
							<button
								type="button"
								className="pt-sheet__barnum"
								title={`Practise ${
									ranges.find(
										(entry) => bar >= entry.startBar && bar <= entry.endBar,
									)?.label ?? `Bar ${bar}`
								}`}
								onClick={() => handlePickBar(0, bar)}
							>
								Bar {bar}
							</button>
							<span className="pt-sheet__notes">
								{notes.length === 0 ? (
									<span className="pt-sheet__rest">hold</span>
								) : (
									notes.map((note) => {
										const fumbles = tricky[String(note.midi)] ?? 0;
										const flags = follow
											? noteFollowFlags(note, followState, steps)
											: { current: false, done: false };
										return (
											<span
												key={`${note.start}-${note.midi}`}
												className={`pt-sheet__note${fumbles > 0 ? " is-tricky" : ""}${flags.done ? " is-done" : ""}${flags.current ? " is-current" : ""}`}
												title={
													fumbles > 0
														? `Tricky note — fumbled ${fumbles}× in practice`
														: undefined
												}
											>
												<strong>{pitchLetter(note.midi)}</strong>
												<small>{octaveOf(note.midi)}</small>
												<em>{beatCountLabel(note.duration)}</em>
												{fumbles > 0 ? (
													<span className="pt-sheet__fumble" aria-hidden="true">
														×{fumbles}
													</span>
												) : null}
											</span>
										);
									})
								)}
							</span>
						</div>
					);
				})}
			</div>

			<Text size="xs" c="dimmed" className="pt-sheet__foot">
				{noteName(usedMidis[0] ?? 60)} to{" "}
				{noteName(usedMidis[usedMidis.length - 1] ?? 60)} · {piece.notes.length}{" "}
				notes · right hand only
			</Text>
		</Stack>
	);
};
