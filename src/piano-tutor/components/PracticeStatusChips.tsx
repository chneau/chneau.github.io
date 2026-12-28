import { speedLabel } from "../practice-options";
import type { PracticeControlSettings } from "./PracticeSettingsDrawer";

type StatusChip = {
	readonly key: string;
	readonly label: string;
};

const chipsFor = ({
	mode,
	speed,
	baseSpeed,
	loopDrill,
	hand,
	twoHands,
	otherHand,
	otherHandOn,
	metronomeOn,
	restartOnWrong,
	fingerHints,
	micStatus,
	soundOn,
}: PracticeControlSettings): StatusChip[] => {
	const chips: StatusChip[] = [];
	if (loopDrill) {
		chips.push({ key: "loop", label: `Loop ${Math.round(speed * 100)}%` });
	} else if (baseSpeed !== 1) {
		chips.push({ key: "speed", label: `Speed ${speedLabel(baseSpeed)}` });
	}
	if (twoHands && hand !== "both") {
		chips.push({
			key: "hand",
			label: hand === "left" ? "Left hand" : "Right hand",
		});
	}
	if (twoHands && otherHand && otherHandOn) {
		chips.push({
			key: "accompaniment",
			label: otherHand === "left" ? "Left hand plays" : "Right hand plays",
		});
	}
	if (mode === "follow" && restartOnWrong) {
		chips.push({ key: "restart", label: "Restart on slip" });
	}
	if (fingerHints) {
		chips.push({ key: "fingers", label: "Finger hints" });
	}
	if (mode === "tempo" && metronomeOn) {
		chips.push({ key: "metronome", label: "Metronome" });
	}
	if (micStatus === "requesting") {
		chips.push({ key: "mic", label: "Mic waiting" });
	} else if (micStatus === "listening") {
		chips.push({ key: "mic", label: "Mic on" });
	} else if (micStatus === "error") {
		chips.push({ key: "mic", label: "Mic error" });
	}
	if (!soundOn) {
		chips.push({ key: "sound", label: "Sound off" });
	}
	return chips;
};

export const PracticeStatusChips = ({
	settings,
	onOpen,
}: {
	readonly settings: PracticeControlSettings;
	readonly onOpen: () => void;
}) => {
	const chips = chipsFor(settings);
	if (chips.length === 0) return null;
	return (
		<div className="pt-chips">
			{chips.map((chip) => (
				<button
					key={chip.key}
					type="button"
					className="pt-chip"
					aria-label={`${chip.label} — open practice settings`}
					aria-haspopup="dialog"
					title="Open practice settings"
					onClick={onOpen}
				>
					<span className="pt-chip__pill">{chip.label}</span>
				</button>
			))}
		</div>
	);
};
