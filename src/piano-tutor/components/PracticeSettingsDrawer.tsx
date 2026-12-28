import {
	Badge,
	Drawer,
	SegmentedControl,
	Stack,
	Switch,
	Text,
} from "@mantine/core";
import {
	BookOpen,
	CaseSensitive,
	Fingerprint,
	Hand,
	Metronome,
	Mic,
	MicOff,
	Repeat,
	Undo2,
	Volume2,
	VolumeX,
} from "lucide-react";
import type { HandMode } from "../pieces";
import type { PracticeMode } from "../practice-engine";
import { HAND_OPTIONS, MODE_OPTIONS, SPEED_OPTIONS } from "../practice-options";
import type { MicrophoneStatus } from "../useMicrophone";

export type PracticeControlSettings = {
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
};

const SettingsHeading = ({
	children,
	title,
}: {
	readonly children: string;
	readonly title?: string;
}) => (
	<Text
		className="pt-settings__heading"
		size="xs"
		fw={600}
		tt="uppercase"
		c="dimmed"
		title={title}
	>
		{children}
	</Text>
);

export const PracticeSettingsDrawer = ({
	opened,
	onClose,
	settings,
}: {
	readonly opened: boolean;
	readonly onClose: () => void;
	readonly settings: PracticeControlSettings;
}) => {
	const {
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
	} = settings;
	return (
		<Drawer
			opened={opened}
			onClose={onClose}
			position="bottom"
			size="auto"
			title="Practice settings"
			closeButtonProps={{ "aria-label": "Close practice settings", size: 40 }}
			classNames={{
				content: "pt-toolbar-drawer",
				body: "pt-toolbar-drawer__body",
				header: "pt-toolbar-drawer__head",
			}}
			overlayProps={{ backgroundOpacity: 0.45, blur: 2 }}
		>
			<Stack gap="sm" className="pt-settings">
				<div>
					<SettingsHeading title="Shortcuts: 1 Wait · 2 Follow · 3 Keep time">
						Mode
					</SettingsHeading>
					<SegmentedControl
						fullWidth
						size="sm"
						data={MODE_OPTIONS}
						value={mode}
						aria-label="Practice mode"
						onChange={(value) =>
							onModeChange(
								value === "tempo"
									? "tempo"
									: value === "follow"
										? "follow"
										: "wait",
							)
						}
					/>
				</div>
				<div>
					<SettingsHeading title="Shortcuts: − slower · + faster · 0 resets to 100%">
						Speed
					</SettingsHeading>
					<SegmentedControl
						fullWidth
						size="sm"
						data={SPEED_OPTIONS}
						value={String(baseSpeed)}
						aria-label="Speed"
						onChange={(value) => onSpeedChange(Number(value))}
					/>
				</div>
				{twoHands ? (
					<div>
						<SettingsHeading>Hands to play</SettingsHeading>
						<SegmentedControl
							fullWidth
							size="sm"
							data={HAND_OPTIONS}
							value={hand}
							aria-label="Hands to play"
							onChange={(value) =>
								onHandChange(
									value === "right"
										? "right"
										: value === "left"
											? "left"
											: "both",
								)
							}
						/>
					</div>
				) : null}
				<Stack gap={6} className="pt-settings__toggles">
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={loopDrill}
						onChange={onToggleLoopDrill}
						aria-keyshortcuts="Shift+D"
						label={
							<span className="pt-settings__label">
								<Repeat size={16} />
								Loop drill
								{loopDrill ? (
									<Badge size="sm" variant="light" color="violet">
										{Math.round(speed * 100)}%
									</Badge>
								) : null}
							</span>
						}
						description={
							loopDrill
								? "Repeats this section; clean passes raise the tempo 5% and a slip eases it back."
								: "Repeats this section and raises the tempo after clean passes."
						}
					/>
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={showSheet}
						onChange={onToggleSheet}
						aria-keyshortcuts="Shift+S"
						label={
							<span className="pt-settings__label">
								<BookOpen size={16} />
								Sheet strip
							</span>
						}
						description="Show the live staff above the falling notes."
					/>
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={lettersOn}
						onChange={onToggleLetters}
						aria-keyshortcuts="N"
						label={
							<span className="pt-settings__label">
								<CaseSensitive size={16} />
								Letter names
							</span>
						}
						description="Show letters under every note."
					/>
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={fingerHints}
						onChange={onToggleFingerHints}
						label={
							<span className="pt-settings__label">
								<Fingerprint size={16} />
								Finger hints
							</span>
						}
						description="Show 1–5 finger numbers on the next keys (thumb = 1, pinky = 5)."
					/>
					{mode === "follow" ? (
						<Switch
							size="lg"
							className="pt-settings__toggle"
							checked={restartOnWrong}
							onChange={onToggleFollowRestart}
							aria-keyshortcuts="Shift+R"
							label={
								<span className="pt-settings__label">
									<Undo2 size={16} />
									Restart on a slip
								</span>
							}
							description="A wrong note takes you back to the start."
						/>
					) : null}
					{twoHands && otherHand ? (
						<Switch
							size="lg"
							className="pt-settings__toggle"
							checked={otherHandOn}
							onChange={onToggleOtherHand}
							aria-keyshortcuts="Shift+A"
							label={
								<span className="pt-settings__label">
									<Hand size={16} />
									{otherHand === "left" ? "Left" : "Right"} hand plays along
								</span>
							}
							description="The app plays the other hand for you."
						/>
					) : null}
					{mode === "tempo" ? (
						<Switch
							size="lg"
							className="pt-settings__toggle"
							checked={metronomeOn}
							onChange={onToggleMetronome}
							aria-keyshortcuts="M"
							label={
								<span className="pt-settings__label">
									<Metronome size={16} />
									Metronome
								</span>
							}
							description="A click on every beat."
						/>
					) : null}
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={micOn}
						onChange={onToggleMic}
						aria-keyshortcuts="Shift+M"
						label={
							<span className="pt-settings__label">
								{micStatus === "requesting" || micOn ? (
									<Mic size={16} />
								) : (
									<MicOff size={16} />
								)}
								Microphone
							</span>
						}
						description={
							micStatus === "requesting"
								? "Waiting for permission — tap to cancel."
								: "Listen to your piano or keyboard."
						}
					/>
					<Switch
						size="lg"
						className="pt-settings__toggle"
						checked={soundOn}
						onChange={onToggleSound}
						aria-keyshortcuts="V"
						label={
							<span className="pt-settings__label">
								{soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
								Sound
							</span>
						}
						description="Play note sounds through this device."
					/>
				</Stack>
			</Stack>
		</Drawer>
	);
};
