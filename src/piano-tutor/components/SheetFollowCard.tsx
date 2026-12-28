import {
	Alert,
	Button,
	Card,
	Group,
	SegmentedControl,
	Select,
	Switch,
	Text,
} from "@mantine/core";
import { Mic, Play, RotateCcw, Volume2 } from "lucide-react";
import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { loadMicCalibration } from "../mic-calibration";
import type { HandMode, PracticeStep } from "../pieces";
import {
	followResumeMessage,
	remainingMidis,
	type SheetFollowScope,
	type SheetFollowState,
} from "../sheet-follow";
import type { MicrophoneController } from "../useMicrophone";
import { ConfirmButton } from "./ConfirmButton";
import { MicCheckModal } from "./MicCheckModal";

type SheetFollowCardProps = {
	readonly follow: boolean;
	readonly onFollowChange: (on: boolean) => void;
	readonly state: SheetFollowState;
	readonly steps: readonly PracticeStep[];
	readonly hand: HandMode;
	readonly twoHands: boolean;
	readonly onHandChange: (hand: HandMode) => void;
	readonly microphone: MicrophoneController;
	readonly scope: SheetFollowScope;
	readonly onScopeChange: (scope: SheetFollowScope) => void;
	readonly sectionAvailable: boolean;
	readonly sectionLabel: string;
	readonly sections: readonly FollowSectionOption[];
	readonly sectionKey: string;
	readonly onSectionChange: (key: string) => void;
	readonly prompt?: string;
	readonly autoLoop: boolean;
	readonly onAutoLoopChange: (on: boolean) => void;
	readonly autoLoopActive: boolean;
	readonly loopLabel: string | null;
	readonly loopNewBest: boolean;
	readonly sectionBest: number | null;
	readonly onClearBest: () => void;
	readonly onRestart: () => void;
	readonly onPlayNote: (midi: number) => void;
	readonly onOpenPractice?: () => void;
};

const FOLLOW_HANDS = [
	{ label: "Both hands", value: "both" },
	{ label: "Right hand", value: "right" },
	{ label: "Left hand", value: "left" },
];

const FOLLOW_SCOPES = [
	{ label: "Whole sheet", value: "whole" },
	{ label: "This section", value: "section" },
];

const FollowResumeAnnouncer = ({
	follow,
	state,
	steps,
	scope,
}: {
	readonly follow: boolean;
	readonly state: SheetFollowState;
	readonly steps: readonly PracticeStep[];
	readonly scope: SheetFollowScope;
}) => {
	const [message] = useState(() =>
		followResumeMessage(follow, state, steps, scope),
	);
	const ref = useRef<HTMLSpanElement | null>(null);
	useEffect(() => {
		if (!message) return;
		const node = ref.current;
		if (!node) return;
		const timer = window.setTimeout(() => {
			node.textContent = message;
		}, 60);
		return () => window.clearTimeout(timer);
	}, [message]);
	return (
		<span ref={ref} className="sr-only" role="status" aria-live="polite" />
	);
};

const FollowActivePanel = ({
	prompt,
	scope,
	sectionLabel,
	remaining,
	done,
	loopLabel,
	loopNewBest,
	hearRef,
	startRef,
	practiceRef,
	onRestart,
	onPlayNote,
	onOpenPractice,
}: {
	readonly prompt?: string;
	readonly scope: SheetFollowScope;
	readonly sectionLabel: string;
	readonly remaining: readonly number[];
	readonly done: boolean;
	readonly loopLabel: string | null;
	readonly loopNewBest: boolean;
	readonly hearRef: RefObject<HTMLButtonElement | null>;
	readonly startRef: RefObject<HTMLButtonElement | null>;
	readonly practiceRef: RefObject<HTMLButtonElement | null>;
	readonly onRestart: () => void;
	readonly onPlayNote: (midi: number) => void;
	readonly onOpenPractice?: () => void;
}) => (
	<>
		<Text
			role="status"
			aria-live="polite"
			fw={600}
			mt="sm"
			className={`pt-follow__prompt${done ? " pt-follow__prompt--done" : ""}`}
		>
			{prompt}
		</Text>
		{loopLabel !== null ? (
			<Text
				size="xs"
				fw={loopNewBest ? 700 : 600}
				c={loopNewBest ? "green" : "violet"}
				mt={4}
			>
				{loopLabel}
			</Text>
		) : null}
		<Group gap="xs" mt="sm">
			<Button
				ref={hearRef}
				size="xs"
				variant="light"
				leftSection={<Volume2 size={14} />}
				title="Plays the next note(s) for you (Shift+H) — it doesn't advance the follow highlight"
				aria-keyshortcuts="Shift+H"
				disabled={remaining.length === 0}
				onClick={() => {
					for (const midi of remaining) onPlayNote(midi);
				}}
			>
				{remaining.length > 1 ? "Hear the next notes" : "Hear the next note"}
			</Button>
			<Button
				ref={startRef}
				size="xs"
				variant="subtle"
				aria-keyshortcuts="R"
				title={
					scope === "section"
						? `Restart follow from the start of ${sectionLabel.toLowerCase()} (R)`
						: "Restart follow from the top (R)"
				}
				leftSection={<RotateCcw size={14} />}
				onClick={onRestart}
			>
				{scope === "section" ? "Restart this section" : "Start from the top"}
			</Button>
		</Group>
		{done && onOpenPractice ? (
			<Button
				ref={practiceRef}
				size="xs"
				mt="sm"
				leftSection={<Play size={14} />}
				onClick={onOpenPractice}
			>
				Practise in the stage view
			</Button>
		) : null}
	</>
);

type FollowSectionOption = {
	readonly value: string;
	readonly label: string;
};

const SheetScopeControl = ({
	scope,
	sectionLabel,
	sections,
	sectionKey,
	onScopeChange,
	onSectionChange,
	autoLoop,
	onAutoLoopChange,
}: {
	readonly scope: SheetFollowScope;
	readonly sectionLabel: string;
	readonly sections: readonly FollowSectionOption[];
	readonly sectionKey: string;
	readonly onScopeChange: (scope: SheetFollowScope) => void;
	readonly onSectionChange: (key: string) => void;
	readonly autoLoop: boolean;
	readonly onAutoLoopChange: (on: boolean) => void;
}) => {
	const pickerRef = useRef<HTMLInputElement | null>(null);
	return (
		<>
			<Text size="xs" fw={600} mt="sm">
				Follow range
			</Text>
			<SegmentedControl
				size="xs"
				fullWidth
				mt={4}
				aria-label="Follow range"
				title="Follow the whole sheet or only this section"
				data={FOLLOW_SCOPES}
				value={scope}
				onChange={(value) => {
					if (value === "whole" || value === "section") onScopeChange(value);
				}}
			/>
			{scope === "section" ? (
				<>
					<Select
						ref={pickerRef}
						size="xs"
						mt={6}
						aria-label="Follow section"
						allowDeselect={false}
						value={sectionKey}
						data={sections}
						maxDropdownHeight={240}
						onChange={(value) => {
							if (!value) return;
							onSectionChange(value);
							window.requestAnimationFrame(() => pickerRef.current?.focus());
						}}
					/>
					<Text size="xs" c="dimmed" mt={4}>
						Only {sectionLabel.toLowerCase()} — stops after the last note in
						this section.
					</Text>
					<Switch
						size="sm"
						mt="md"
						checked={autoLoop}
						onChange={(event) => onAutoLoopChange(event.currentTarget.checked)}
						label="Auto-loop section"
						description="Restart this section automatically after its last note."
					/>
				</>
			) : (
				<Text size="xs" c="dimmed" mt={4}>
					From the first note of the whole sheet to the last.
				</Text>
			)}
		</>
	);
};

const SheetMicStatus = ({
	microphone,
}: {
	readonly microphone: MicrophoneController;
}) => {
	if (microphone.status === "requesting") {
		return (
			<Group gap="xs" mt="xs" align="center">
				<Text size="xs" c="dimmed" role="status" aria-live="polite">
					Waiting for microphone permission…
				</Text>
				<Button
					size="xs"
					variant="subtle"
					aria-label="Cancel microphone request"
					onClick={microphone.stop}
				>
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

const useSectionBestReset = ({
	scope,
	sectionKey,
	hand,
	sectionLabel,
	sectionBest,
	onClearBest,
	onScopeChange,
	onSectionChange,
	onHandChange,
}: {
	readonly scope: SheetFollowScope;
	readonly sectionKey: string;
	readonly hand: HandMode;
	readonly sectionLabel: string;
	readonly sectionBest: number | null;
	readonly onClearBest: () => void;
	readonly onScopeChange: (scope: SheetFollowScope) => void;
	readonly onSectionChange: (key: string) => void;
	readonly onHandChange: (hand: HandMode) => void;
}) => {
	const [clearedBest, setClearedBest] = useState<{
		readonly label: string;
		readonly context: string;
	} | null>(null);
	const headingRef = useRef<HTMLParagraphElement | null>(null);
	const bestContext = `${scope}:${sectionKey}:${hand}`;
	const clearContext = () => setClearedBest(null);
	const liveMessage =
		clearedBest !== null &&
		clearedBest.context === bestContext &&
		sectionBest === null
			? `Auto-loop best for ${clearedBest.label} cleared.`
			: "";
	const handleClearBest = () => {
		headingRef.current?.focus();
		setClearedBest({ label: sectionLabel, context: bestContext });
		onClearBest();
	};
	return {
		headingRef,
		liveMessage,
		handleClearBest,
		handleScopeChange: (next: SheetFollowScope) => {
			clearContext();
			onScopeChange(next);
		},
		handleSectionChange: (next: string) => {
			clearContext();
			onSectionChange(next);
		},
		handleHandChange: (next: HandMode) => {
			clearContext();
			onHandChange(next);
		},
	};
};

const SheetSectionActions = ({
	showPractice,
	showResetBest,
	sectionLabel,
	handSpoken,
	sectionKey,
	hand,
	onOpenPractice,
	onClearBest,
}: {
	readonly showPractice: boolean;
	readonly showResetBest: boolean;
	readonly sectionLabel: string;
	readonly handSpoken: string;
	readonly sectionKey: string;
	readonly hand: HandMode;
	readonly onOpenPractice?: () => void;
	readonly onClearBest: () => void;
}) => {
	if (!showPractice && !showResetBest) return null;
	return (
		<Group gap="xs" mt="xs">
			{showPractice ? (
				<Button
					size="xs"
					variant="light"
					leftSection={<Play size={14} />}
					aria-label={`Practise this section: ${sectionLabel}${handSpoken}`}
					onClick={onOpenPractice}
				>
					Practise this section
				</Button>
			) : null}
			{showResetBest ? (
				<ConfirmButton
					key={`${sectionKey}:${hand}`}
					size="xs"
					label="Reset best"
					confirmLabel="Tap again to reset best"
					onConfirm={onClearBest}
				/>
			) : null}
		</Group>
	);
};

const SheetHandControl = ({
	follow,
	hand,
	onHandChange,
}: {
	readonly follow: boolean;
	readonly hand: HandMode;
	readonly onHandChange: (hand: HandMode) => void;
}) => (
	<>
		<Text size="xs" fw={600} mt="sm">
			{follow ? "Follow one hand" : "Hand"}
		</Text>
		<SegmentedControl
			size="xs"
			fullWidth
			mt={4}
			aria-label={follow ? "Hand to follow" : "Hand for this sheet"}
			title={
				follow
					? "Follow one hand of the sheet"
					: "Choose which hand's notes to show"
			}
			data={FOLLOW_HANDS}
			value={hand}
			onChange={(value) => {
				if (value === "both" || value === "right" || value === "left") {
					onHandChange(value);
				}
			}}
		/>
	</>
);

export const SheetFollowCard = ({
	follow,
	onFollowChange,
	state,
	steps,
	hand,
	twoHands,
	onHandChange,
	microphone,
	scope,
	onScopeChange,
	sectionAvailable,
	sectionLabel,
	sections,
	sectionKey,
	onSectionChange,
	prompt,
	autoLoop,
	onAutoLoopChange,
	autoLoopActive,
	loopLabel,
	loopNewBest,
	sectionBest,
	onClearBest,
	onRestart,
	onPlayNote,
	onOpenPractice,
}: SheetFollowCardProps) => {
	const remaining = remainingMidis(state, steps);
	const done = steps.length > 0 && state.cursor >= steps.length;
	const [checkOpen, setCheckOpen] = useState(false);
	const [calibrated, setCalibrated] = useState(
		() => loadMicCalibration() !== null,
	);
	const {
		headingRef,
		liveMessage,
		handleClearBest,
		handleScopeChange,
		handleSectionChange,
		handleHandChange,
	} = useSectionBestReset({
		scope,
		sectionKey,
		hand,
		sectionLabel,
		sectionBest,
		onClearBest,
		onScopeChange,
		onSectionChange,
		onHandChange,
	});
	const hearRef = useRef<HTMLButtonElement | null>(null);
	const handSpoken = hand === "both" ? "" : `, ${hand} hand`;
	const showSectionPractice =
		scope === "section" && onOpenPractice !== undefined && !(follow && done);
	const showResetBest = scope === "section" && sectionBest !== null;
	const startRef = useRef<HTMLButtonElement | null>(null);
	const practiceRef = useRef<HTMLButtonElement | null>(null);
	useLayoutEffect(() => {
		if (remaining.length > 0) return;
		if (document.activeElement !== hearRef.current) return;
		const target = autoLoopActive
			? startRef.current
			: (practiceRef.current ?? startRef.current);
		target?.focus();
	}, [remaining.length, autoLoopActive]);
	const openCheck = () => {
		if (
			microphone.status !== "listening" &&
			microphone.status !== "requesting"
		) {
			microphone.start();
		}
		setCheckOpen(true);
	};
	const handleMicToggle = () => {
		const turningOn = microphone.status !== "listening";
		microphone.toggle();
		if (turningOn && loadMicCalibration() === null) setCheckOpen(true);
	};
	return (
		<Card withBorder padding="md" className="pt-no-print pt-sheet__follow">
			<Text fw={600} ref={headingRef} tabIndex={-1}>
				Play along on the sheet
			</Text>
			<span className="sr-only" role="status" aria-live="polite">
				{liveMessage}
			</span>
			<FollowResumeAnnouncer
				follow={follow}
				state={state}
				steps={steps}
				scope={scope}
			/>
			<Group gap="xs" mt="xs" align="center">
				<Switch
					size="sm"
					checked={follow}
					onChange={(event) => onFollowChange(event.currentTarget.checked)}
					label="Follow my playing"
				/>
				<Switch
					size="sm"
					checked={microphone.status === "listening"}
					disabled={microphone.status === "requesting"}
					onChange={handleMicToggle}
					label="Microphone"
				/>
				<Button
					size="xs"
					variant="subtle"
					leftSection={<Mic size={14} />}
					onClick={openCheck}
				>
					{calibrated ? "Mic check again" : "Check microphone"}
				</Button>
			</Group>
			<Text size="xs" c="dimmed" mt={6}>
				Play on your piano — the microphone, a MIDI keyboard, the on-screen keys
				or typing A–' light each note as you go.
			</Text>
			<SheetMicStatus microphone={microphone} />
			{checkOpen ? (
				<MicCheckModal
					microphone={microphone}
					onClose={() => {
						setCheckOpen(false);
						setCalibrated(loadMicCalibration() !== null);
					}}
				/>
			) : null}
			{sectionAvailable ? (
				<SheetScopeControl
					scope={scope}
					sectionLabel={sectionLabel}
					sections={sections}
					sectionKey={sectionKey}
					onScopeChange={handleScopeChange}
					onSectionChange={handleSectionChange}
					autoLoop={autoLoop}
					onAutoLoopChange={onAutoLoopChange}
				/>
			) : null}
			<SheetSectionActions
				showPractice={showSectionPractice}
				showResetBest={showResetBest}
				sectionLabel={sectionLabel}
				handSpoken={handSpoken}
				sectionKey={sectionKey}
				hand={hand}
				onOpenPractice={onOpenPractice}
				onClearBest={handleClearBest}
			/>
			{twoHands ? (
				<SheetHandControl
					follow={follow}
					hand={hand}
					onHandChange={handleHandChange}
				/>
			) : null}
			{follow ? (
				<FollowActivePanel
					prompt={prompt}
					scope={scope}
					sectionLabel={sectionLabel}
					remaining={remaining}
					done={done}
					loopLabel={loopLabel}
					loopNewBest={loopNewBest}
					hearRef={hearRef}
					startRef={startRef}
					practiceRef={practiceRef}
					onRestart={onRestart}
					onPlayNote={onPlayNote}
					onOpenPractice={onOpenPractice}
				/>
			) : null}
		</Card>
	);
};
