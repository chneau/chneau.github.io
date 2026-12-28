import { Badge, Button, Card, Group, Stack, Text, Title } from "@mantine/core";
import { Printer } from "lucide-react";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { usePersistentState } from "../../shared/hooks/usePersistentState";
import {
	beatCountLabel,
	type HandMode,
	hasBothHands,
	noteName,
	octaveOf,
	type PhraseRange,
	type Piece,
	type PieceNote,
	type PracticeStep,
	pieceForHand,
	pitchLetter,
	rangeHasHand,
	singleHandInRange,
	uniqueMidis,
	usedKeyLetters,
} from "../pieces";
import {
	LEARNED_THRESHOLD,
	type PieceProgress,
	sectionBestFor,
	sectionBestForHand,
	sectionLearned,
	starRatingFor,
	starRatingLabel,
} from "../progress";
import {
	type BestFollowScores,
	bestFollowScore,
	followSectionOptionLabel,
	hasAnyFollowBest,
	noteFollowFlags,
	type SheetFollowScope,
	type SheetFollowState,
	stepIndexForBar,
} from "../sheet-follow";
import { type TrickyCounts, topTricky, trickyMidis } from "../tricky";
import { hasBlockingDialog, isTypingTarget } from "../typing-target";
import type { MicrophoneController } from "../useMicrophone";
import { useLetterNamesShortcut } from "../usePracticeViewShortcuts";
import { useSheetFollowSession } from "../useSheetFollowSession";
import { type SheetPrintScope, useSheetPrint } from "../useSheetPrint";
import { EngravedSheet, SectionPrintSheet } from "./EngravedSheet";
import { Keyboard, type KeyFlash } from "./Keyboard";
import { SheetFollowCard } from "./SheetFollowCard";
import { StarRating } from "./StarRating";

const SheetSectionPrint = ({
	active,
	piece,
	range,
	tricky,
	showLetters,
}: {
	readonly active: boolean;
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly tricky: ReadonlySet<number>;
	readonly showLetters: boolean;
}) =>
	active ? (
		<SectionPrintSheet
			piece={piece}
			range={range}
			tricky={tricky}
			showLetters={showLetters}
		/>
	) : null;

const FLASH_MS = 260;

const focusBeatFor = (
	follow: boolean,
	range: PhraseRange,
): number | undefined =>
	!follow && range.startBar > 1 ? range.startBeat : undefined;

const pickActionFor = (follow: boolean): string =>
	follow ? "start following here" : "practise from here";

const restartActionFor = (
	follow: boolean,
	cursor: number,
	reset: () => void,
): (() => void) | undefined => (follow && cursor > 0 ? reset : undefined);

const pickRangeFor = (
	follow: boolean,
	scope: SheetFollowScope,
	range: PhraseRange,
) =>
	follow && scope === "section"
		? { firstBar: range.startBar, lastBar: range.endBar }
		: undefined;

const followRangeLabelFor = (
	follow: boolean,
	scope: SheetFollowScope,
	range: PhraseRange,
): string | undefined =>
	follow && scope === "section" ? range.label : undefined;

const followRangeFor = (
	scope: SheetFollowScope,
	range: PhraseRange,
): PhraseRange | undefined => (scope === "section" ? range : undefined);

const insertRangeBeforeWhole = (
	entries: readonly PhraseRange[],
	range: PhraseRange,
): readonly PhraseRange[] => [
	...entries.filter((entry) => entry.key !== "all"),
	range,
	...entries.filter((entry) => entry.key === "all"),
];

const jumpRangesFor = (
	hand: HandMode,
	piece: Piece,
	range: PhraseRange,
	ranges: readonly PhraseRange[],
): readonly PhraseRange[] => {
	const visible =
		hand === "both"
			? ranges
			: ranges.filter(
					(entry) =>
						entry.key === "all" ||
						entry.key === range.key ||
						rangeHasHand(piece, entry, hand),
				);
	return visible.some((entry) => entry.key === range.key)
		? visible
		: insertRangeBeforeWhole(visible, range);
};

const followSectionsFor = (
	hand: HandMode,
	piece: Piece,
	range: PhraseRange,
	ranges: readonly PhraseRange[],
): readonly PhraseRange[] => {
	const visible = ranges.filter(
		(entry) =>
			entry.key !== "all" &&
			(hand === "both" || rangeHasHand(piece, entry, hand)),
	);
	if (range.key === "all" || visible.some((entry) => entry.key === range.key)) {
		return visible;
	}
	return [...visible, range];
};

const SheetHead = ({
	piece,
	range,
	onPrint,
}: {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly onPrint: (scope: SheetPrintScope) => void;
}) => (
	<div className="pt-sheet__head">
		<div>
			<Title order={2} className="pt-sheet__title">
				{piece.title} — sheet music
			</Title>
			<Text size="sm" c="dimmed">
				{piece.composer} · {piece.origin} · {piece.bpm} BPM · {piece.bars} bars
			</Text>
		</div>
		<Group gap="xs" className="pt-no-print">
			{range.key === "all" ? null : (
				<Button
					variant="default"
					leftSection={<Printer size={16} />}
					onClick={() => onPrint("section")}
					title={`Print only ${range.label.toLowerCase()}`}
				>
					Print {range.label}
				</Button>
			)}
			<Button
				variant="light"
				title="Print the full engraved sheet"
				leftSection={<Printer size={16} />}
				onClick={() => onPrint("all")}
			>
				Print this sheet
			</Button>
		</Group>
	</div>
);

type SheetTabProps = {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly tricky: TrickyCounts;
	readonly sectionProgress: PieceProgress;
	readonly microphone: MicrophoneController;
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
	readonly onPracticeRange: (key: string) => void;
	readonly onRangeChange: (key: string) => void;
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

type SheetBarsProps = {
	readonly piece: Piece;
	readonly bars: readonly BarNotes[];
	readonly range: PhraseRange;
	readonly ranges: readonly PhraseRange[];
	readonly activeBarIndex: number | null;
	readonly follow: boolean;
	readonly followState: SheetFollowState;
	readonly steps: readonly PracticeStep[];
	readonly beatsPerBar: number;
	readonly hand: HandMode;
	readonly followRange?: PhraseRange;
	readonly tricky: TrickyCounts;
	readonly onPickBar: (stepBeat: number, bar: number) => void;
};

const SheetBars = ({
	piece,
	bars,
	range,
	ranges,
	activeBarIndex,
	follow,
	followState,
	steps,
	beatsPerBar,
	hand,
	followRange,
	tricky,
	onPickBar,
}: SheetBarsProps) => {
	const [tabbableBar, setTabbableBar] = useState<number | null>(null);
	const barRefs = useRef(new Map<number, HTMLButtonElement>());
	const barEnabled = (bar: number): boolean => {
		if (follow) {
			const inScope =
				followRange === undefined ||
				(bar >= followRange.startBar && bar <= followRange.endBar);
			return inScope && stepIndexForBar(steps, bar, beatsPerBar) >= 0;
		}
		if (hand === "both") return true;
		const targetRange = ranges.find(
			(entry) => bar >= entry.startBar && bar <= entry.endBar,
		);
		return targetRange !== undefined && rangeHasHand(piece, targetRange, hand);
	};
	const enabledBars = bars.flatMap(({ bar }) => (barEnabled(bar) ? [bar] : []));
	const activeBar =
		tabbableBar !== null && enabledBars.includes(tabbableBar)
			? tabbableBar
			: enabledBars[0];
	const moveBarFocus = (index: number) => {
		const bar = enabledBars[index];
		if (bar === undefined) return;
		setTabbableBar(bar);
		barRefs.current.get(bar)?.focus();
	};
	const handleBarKeyDown = (
		event: ReactKeyboardEvent<HTMLButtonElement>,
		bar: number,
	) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const currentIndex = enabledBars.indexOf(bar);
		const lastIndex = enabledBars.length - 1;
		let targetIndex: number | null = null;
		if (event.key === "ArrowRight" || event.key === "ArrowDown") {
			targetIndex =
				currentIndex < 0 ? 0 : Math.min(lastIndex, currentIndex + 1);
		} else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
			targetIndex = currentIndex < 0 ? 0 : Math.max(0, currentIndex - 1);
		} else if (event.key === "Home") {
			targetIndex = 0;
		} else if (event.key === "End") {
			targetIndex = lastIndex;
		}
		if (targetIndex === null) return;
		event.preventDefault();
		moveBarFocus(targetIndex);
	};
	return (
		<div className="pt-sheet__bars">
			{bars.map(({ bar, notes }) => {
				const inRange = bar >= range.startBar && bar <= range.endBar;
				const following = activeBarIndex === bar;
				const targetRange = ranges.find(
					(entry) => bar >= entry.startBar && bar <= entry.endBar,
				);
				const inFollowScope =
					followRange === undefined ||
					(bar >= followRange.startBar && bar <= followRange.endBar);
				const canFollowFrom =
					!follow ||
					(inFollowScope && stepIndexForBar(steps, bar, beatsPerBar) >= 0);
				const canPractiseSection =
					follow ||
					hand === "both" ||
					(targetRange !== undefined && rangeHasHand(piece, targetRange, hand));
				const handScope = hand === "both" ? "" : `${hand}-hand `;
				const sectionLabel = targetRange?.label ?? `Bar ${bar}`;
				const enabled = barEnabled(bar);
				return (
					<div
						key={bar}
						className={`pt-sheet__bar${inRange ? " is-in-range" : ""}${following ? " is-following" : ""}`}
					>
						<button
							type="button"
							className="pt-sheet__barnum"
							ref={(node) => {
								if (node) {
									barRefs.current.set(bar, node);
								} else {
									barRefs.current.delete(bar);
								}
							}}
							tabIndex={enabled && bar === activeBar ? 0 : -1}
							onFocus={() => setTabbableBar(bar)}
							onKeyDown={(event) => handleBarKeyDown(event, bar)}
							aria-current={following ? "step" : undefined}
							disabled={follow ? !canFollowFrom : !canPractiseSection}
							title={
								follow
									? !inFollowScope
										? `Following ${followRange?.label ?? "this section"} only`
										: canFollowFrom
											? `Start following at bar ${bar}`
											: `No ${handScope}notes in bar ${bar}`
									: canPractiseSection
										? `Practise ${sectionLabel}`
										: `No ${handScope}notes in ${sectionLabel}`
							}
							onClick={() => onPickBar(0, bar)}
						>
							Bar {bar}
						</button>
						<span className="pt-sheet__notes">
							{notes.length === 0 ? (
								<span className="pt-sheet__rest">hold</span>
							) : (
								notes.map((note, noteIndex) => {
									const fumbles = tricky[String(note.midi)] ?? 0;
									const inFollowRange =
										followRange === undefined ||
										(note.start >= followRange.startBeat - 1e-6 &&
											note.start < followRange.endBeat - 1e-6);
									const flags =
										follow && inFollowRange
											? noteFollowFlags(note, followState, steps, hand)
											: { current: false, done: false };
									const offHand =
										hand !== "both" &&
										(hand === "left"
											? note.hand !== "left"
											: note.hand === "left");
									return (
										<span
											key={`${note.start}-${note.midi}-${note.hand ?? ""}-${noteIndex}`}
											className={`pt-sheet__note${note.hand === "left" ? " pt-sheet__note--left" : ""}${offHand ? " pt-sheet__note--off-hand" : ""}${fumbles > 0 ? " is-tricky" : ""}${flags.done ? " is-done" : ""}${flags.current ? " is-current" : ""}`}
											title={
												fumbles > 0
													? `Tricky note — missed or fumbled ${fumbles}× in practice`
													: note.hand === "left"
														? "Left hand note"
														: "Right hand note"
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
	);
};

const useFollowRestartShortcut = (
	enabled: boolean,
	onRestart: () => void,
	onHear?: () => void,
): void => {
	const hearRef = useRef(onHear);
	useEffect(() => {
		hearRef.current = onHear;
	});
	useEffect(() => {
		if (!enabled) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (isTypingTarget(event.target)) return;
			if (hasBlockingDialog()) return;
			const key = event.key.toLowerCase();
			if (event.shiftKey && key === "h") {
				if (!hearRef.current) return;
				event.preventDefault();
				hearRef.current();
				return;
			}
			if (event.shiftKey || key !== "r") return;
			event.preventDefault();
			onRestart();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [enabled, onRestart]);
};

const SheetKeysCard = ({
	piece,
	hand,
	letters,
	usedMidis,
	expectedMidis,
	trickyNotes,
	flash,
	status,
	statusDone,
	onStrike,
}: {
	readonly piece: Piece;
	readonly hand: HandMode;
	readonly letters: readonly string[];
	readonly usedMidis: readonly number[];
	readonly expectedMidis: readonly number[];
	readonly trickyNotes: readonly {
		readonly midi: number;
		readonly count: number;
	}[];
	readonly flash: KeyFlash | null;
	readonly status?: string;
	readonly statusDone?: boolean;
	readonly onStrike: (midi: number) => void;
}) => (
	<Card withBorder padding="md" className="pt-no-print pt-sheet__keys">
		<Group justify="space-between" gap="xs" mb="xs">
			<Text fw={600}>
				{hand === "both"
					? "The keys this piece uses"
					: `The keys the ${hand} hand uses`}
			</Text>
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
			label={`Keys used in ${piece.title}${hand === "both" ? "" : ` for the ${hand} hand`} — tap to hear them`}
			used={usedMidis}
			expected={expectedMidis}
			flash={flash}
			onStrike={onStrike}
		/>
		{status ? (
			<Text
				size="sm"
				className={`pt-follow__prompt pt-sheet__keys-status${statusDone ? " pt-follow__prompt--done" : ""}`}
			>
				{status}
			</Text>
		) : (
			<Text size="xs" c="dimmed" mt="xs">
				Tap any key to hear it — the keys this piece uses are tinted, and the
				next keys to play glow when you follow along.
			</Text>
		)}
	</Card>
);

const jumpInfoFor = (
	entry: PhraseRange,
	piece: Piece,
	progress: PieceProgress,
	hand: HandMode,
): { readonly label: string; readonly stars: number } => {
	const learned = sectionLearned(
		progress,
		entry.key,
		hand,
		singleHandInRange(piece, entry),
	);
	const ownBest = sectionBestForHand(
		progress,
		entry.key,
		hand,
		singleHandInRange(piece, entry),
	);
	const bothBest =
		hand === "both" ? 0 : sectionBestFor(progress, entry.key, "both");
	const mark = learned ? "✓ " : "";
	const rightLearned =
		sectionBestFor(progress, entry.key, "right") >= LEARNED_THRESHOLD;
	const leftLearned =
		sectionBestFor(progress, entry.key, "left") >= LEARNED_THRESHOLD;
	const partial =
		hand === "both" && !learned && ownBest === 0 && bothBest === 0
			? rightLearned && !leftLearned
				? " · R ✓"
				: leftLearned && !rightLearned
					? " · L ✓"
					: ""
			: "";
	const suffix = learned
		? ""
		: ownBest > 0
			? ` · ${ownBest}%`
			: bothBest > 0
				? ` · Both ${bothBest}%`
				: partial;
	return {
		label: `${mark}${entry.label}${suffix}`,
		stars: starRatingFor(ownBest > 0 ? ownBest : bothBest),
	};
};

const SheetJumpCard = ({
	ranges,
	piece,
	range,
	sectionProgress,
	bestScores,
	hand,
	onPracticeRange,
}: {
	readonly ranges: readonly PhraseRange[];
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly sectionProgress: PieceProgress;
	readonly bestScores: BestFollowScores;
	readonly hand: HandMode;
	readonly onPracticeRange: (key: string) => void;
}) => {
	const handTitle = hand === "both" ? "" : ` · ${hand} hand`;
	const handSpoken = hand === "both" ? "" : `, ${hand} hand`;
	const hasLoopBest = hasAnyFollowBest(bestScores, piece.id, ranges, hand);
	return (
		<Card withBorder padding="md" className="pt-no-print pt-sheet__jump">
			<Text fw={600} mb="xs">
				Practise a section{handTitle}
			</Text>
			<Group gap="xs">
				{ranges.map((entry) => {
					const info = jumpInfoFor(entry, piece, sectionProgress, hand);
					const label = followSectionOptionLabel(
						info.label,
						bestFollowScore(bestScores, piece.id, entry.key, hand),
					);
					const starText =
						info.stars > 0 ? ` · ${starRatingLabel(info.stars)}` : "";
					return (
						<Button
							key={entry.key}
							size="xs"
							variant={entry.key === range.key ? "filled" : "light"}
							aria-pressed={entry.key === range.key}
							aria-label={`${label}${starText} — practise ${entry.label}${handSpoken}`}
							onClick={() => onPracticeRange(entry.key)}
						>
							<span className="pt-jump__content">
								<span>{label}</span>
								{info.stars > 0 ? (
									<StarRating stars={info.stars} size={11} />
								) : null}
							</span>
						</Button>
					);
				})}
			</Group>
			{hasLoopBest ? (
				<Text size="xs" c="dimmed" mt={6}>
					% = practice best · Best % = auto-loop best
				</Text>
			) : null}
			<Text size="xs" c="dimmed" mt={hasLoopBest ? 4 : "xs"}>
				Pressing a section opens it in the practice view.
			</Text>
		</Card>
	);
};

const SheetBarSection = ({
	collapsed,
	...barsProps
}: SheetBarsProps & { readonly collapsed: boolean }) =>
	collapsed ? (
		<details className="pt-sheet__barlist">
			<summary>Bar-by-bar notes · {barsProps.bars.length} bars</summary>
			<SheetBars {...barsProps} />
		</details>
	) : (
		<SheetBars {...barsProps} />
	);

const SheetLegend = ({
	twoHands,
	hasTricky,
	follow,
	hand,
	followRangeLabel,
}: {
	readonly twoHands: boolean;
	readonly hasTricky: boolean;
	readonly follow: boolean;
	readonly hand: HandMode;
	readonly followRangeLabel?: string;
}) => (
	<div className="pt-sheet__legend">
		<span>
			<strong>How to read it:</strong> play the bars left to right, top to
			bottom. <strong>G♯</strong> is the black key between G and A. The small
			number beside a letter is how many beats to hold it.
			{twoHands
				? " The top staff is the right hand and the bottom staff is the left hand; notes outlined in violet in the bar lists are left-hand notes."
				: ""}
			{hand === "both"
				? ""
				: ` Bar-list notes for the other hand are faded — you are practising the ${hand} hand.`}
			{hasTricky
				? " Notes outlined in red are your tricky notes — the ones you missed or fumbled in practice."
				: ""}{" "}
			{follow
				? followRangeLabel
					? `Following ${followRangeLabel} only${hand === "both" ? "" : ` (${hand} hand)`} — tap a bar name in this section to jump there; bars outside it are dimmed.`
					: hand === "both"
						? "Tap a bar name to jump there; dimmed bars have no notes."
						: `Tap a bar name to jump there; dimmed bars have no ${hand}-hand notes.`
				: hand === "both"
					? "Tap a bar name to practise that section."
					: `Tap a bar name to practise that section; dimmed bars have no ${hand}-hand notes.`}
		</span>
	</div>
);

const handsTextOf = (piece: Piece): string => {
	const hasLeft = piece.notes.some((note) => note.hand === "left");
	const hasNonLeft = piece.notes.some((note) => note.hand !== "left");
	if (hasLeft && hasNonLeft) return "both hands";
	return hasLeft ? "left hand only" : "right hand only";
};

const SheetFooter = ({
	usedMidis,
	piece,
	hand,
}: {
	readonly usedMidis: readonly number[];
	readonly piece: Piece;
	readonly hand: HandMode;
}) => {
	const handCount =
		hand === "both"
			? piece.notes.length
			: piece.notes.filter((note) =>
					hand === "left" ? note.hand === "left" : note.hand !== "left",
				).length;
	return (
		<Text size="xs" c="dimmed" className="pt-sheet__foot">
			{noteName(usedMidis[0] ?? 60)} to{" "}
			{noteName(usedMidis[usedMidis.length - 1] ?? 60)} · {piece.notes.length}{" "}
			{piece.notes.length === 1 ? "note" : "notes"} · {handsTextOf(piece)}
			{hand === "both" ? "" : ` · ${handCount} in the ${hand} hand`}
		</Text>
	);
};

export const SheetTab = ({
	piece,
	range,
	ranges,
	tricky,
	sectionProgress,
	microphone,
	hand,
	twoHands,
	onHandChange,
	onPracticeRange,
	onRangeChange,
	onStrike,
}: SheetTabProps) => {
	const bars = useMemo(() => barsOf(piece), [piece]);
	const keyPiece = useMemo(
		() => (hand === "both" ? piece : pieceForHand(piece, hand)),
		[piece, hand],
	);
	const usedMidis = useMemo(() => uniqueMidis(keyPiece.notes), [keyPiece]);
	const fullUsedMidis = useMemo(() => uniqueMidis(piece.notes), [piece]);
	const letters = useMemo(() => usedKeyLetters(keyPiece.notes), [keyPiece]);
	const trickyNotes = useMemo(() => {
		if (hand === "both") return topTricky(tricky, 5);
		const allowed = new Set(usedMidis);
		return topTricky(
			Object.fromEntries(
				Object.entries(tricky).filter(([midi]) => allowed.has(Number(midi))),
			),
			5,
		);
	}, [tricky, hand, usedMidis]);
	const trickySet = useMemo(() => trickyMidis(tricky), [tricky]);
	const [showLetters, setShowLetters] = usePersistentState<boolean>(
		"piano-tutor:sheet-letters",
		true,
	);
	useLetterNamesShortcut(setShowLetters);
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

	const handleVerdict = useCallback(
		(midi: number, wrong: boolean) => {
			triggerFlash(midi, wrong ? "wrong" : "hit");
		},
		[triggerFlash],
	);
	const {
		follow,
		setFollow,
		state: followState,
		scope: followScope,
		setScope: setStoredFollowScope,
		steps: followSteps,
		remaining: followExpected,
		done: followDone,
		prompt: followStatus,
		activeBarIndex,
		highlightIndex,
		doneIndices,
		reset: resetFollow,
		startAt: startFollowFrom,
		press: applyFollowNote,
		autoLoop,
		setAutoLoop,
		autoLoopActive,
		loopLabel,
		loopNewBest,
		bestScores,
		sectionBest,
		clearSectionBest,
	} = useSheetFollowSession({
		piece,
		range,
		hand,
		onVerdict: handleVerdict,
	});

	const { scope: printScope, print: printSheet } = useSheetPrint();

	useFollowRestartShortcut(follow, resetFollow, () => {
		for (const midi of followExpected) onStrike(midi);
	});

	const handleKeyStrike = (midi: number) => {
		onStrike(midi);
		if (follow) applyFollowNote(midi);
	};

	const handlePickBar = useCallback(
		(stepBeat: number, bar: number) => {
			if (follow) {
				const index = stepIndexForBar(
					followSteps,
					bar,
					piece.beatsPerBar,
					stepBeat,
				);
				if (index >= 0) startFollowFrom(index);
				return;
			}
			const customActive = !ranges.some((entry) => entry.key === range.key);
			const target =
				customActive && bar >= range.startBar && bar <= range.endBar
					? range
					: ranges.find(
							(entry) => bar >= entry.startBar && bar <= entry.endBar,
						);
			if (target) onPracticeRange(target.key);
		},
		[
			follow,
			followSteps,
			piece.beatsPerBar,
			range,
			startFollowFrom,
			ranges,
			onPracticeRange,
		],
	);

	const handleFollowChange = (on: boolean) => {
		setFollow(on);
	};
	const jumpRanges = jumpRangesFor(hand, piece, range, ranges);
	const followSectionOptions = followSectionsFor(
		hand,
		piece,
		range,
		ranges,
	).map((entry) => ({
		value: entry.key,
		label: followSectionOptionLabel(
			entry.label,
			bestFollowScore(bestScores, piece.id, entry.key, hand),
		),
	}));

	return (
		<Stack gap="md" className="pt-sheet">
			<SheetHead piece={piece} range={range} onPrint={printSheet} />

			<EngravedSheet
				piece={piece}
				highlightIndex={highlightIndex}
				focusBeat={focusBeatFor(follow, range)}
				doneCount={follow ? followState.cursor : 0}
				doneIndices={doneIndices}
				wrong={flash?.verdict === "wrong"}
				tricky={trickySet}
				onPickStep={handlePickBar}
				pickAction={pickActionFor(follow)}
				pickRange={pickRangeFor(follow, followScope, range)}
				showLetters={showLetters}
				onToggleLetters={() => setShowLetters(!showLetters)}
				onRestartFollow={restartActionFor(
					follow,
					followState.cursor,
					resetFollow,
				)}
				renderPrint={printScope === "all"}
			/>

			<SheetSectionPrint
				active={printScope === "section"}
				piece={piece}
				range={range}
				tricky={trickySet}
				showLetters={showLetters}
			/>

			<SheetFollowCard
				follow={follow}
				onFollowChange={handleFollowChange}
				state={followState}
				steps={followSteps}
				hand={hand}
				twoHands={twoHands}
				onHandChange={onHandChange}
				scope={followScope}
				onScopeChange={setStoredFollowScope}
				sectionAvailable={range.key !== "all"}
				sectionLabel={range.label}
				sections={followSectionOptions}
				sectionKey={range.key}
				onSectionChange={onRangeChange}
				prompt={followStatus}
				autoLoop={autoLoop}
				onAutoLoopChange={setAutoLoop}
				autoLoopActive={autoLoopActive}
				loopLabel={loopLabel}
				loopNewBest={loopNewBest}
				sectionBest={sectionBest}
				onClearBest={clearSectionBest}
				microphone={microphone}
				onRestart={resetFollow}
				onPlayNote={onStrike}
				onOpenPractice={() => onPracticeRange(range.key)}
			/>

			<SheetKeysCard
				piece={keyPiece}
				hand={hand}
				letters={letters}
				usedMidis={usedMidis}
				expectedMidis={followExpected}
				trickyNotes={trickyNotes}
				flash={flash}
				status={followStatus}
				statusDone={followDone}
				onStrike={handleKeyStrike}
			/>

			<SheetJumpCard
				ranges={jumpRanges}
				piece={piece}
				range={range}
				sectionProgress={sectionProgress}
				bestScores={bestScores}
				hand={hand}
				onPracticeRange={onPracticeRange}
			/>

			<SheetLegend
				twoHands={hasBothHands(piece)}
				hasTricky={trickyNotes.length > 0}
				follow={follow}
				hand={hand}
				followRangeLabel={followRangeLabelFor(follow, followScope, range)}
			/>

			<SheetBarSection
				collapsed={piece.bars > 24}
				piece={piece}
				bars={bars}
				range={range}
				ranges={ranges}
				activeBarIndex={activeBarIndex}
				follow={follow}
				followState={followState}
				steps={followSteps}
				beatsPerBar={piece.beatsPerBar}
				hand={hand}
				followRange={followRangeFor(followScope, range)}
				tricky={tricky}
				onPickBar={handlePickBar}
			/>

			<SheetFooter usedMidis={fullUsedMidis} piece={piece} hand={hand} />
		</Stack>
	);
};
