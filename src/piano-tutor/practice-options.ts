export const MODE_OPTIONS = [
	{ label: "Wait for me", value: "wait" },
	{ label: "Follow me", value: "follow" },
	{ label: "Keep time", value: "tempo" },
];

export const HAND_OPTIONS = [
	{ label: "Both hands", value: "both" },
	{ label: "Right hand", value: "right" },
	{ label: "Left hand", value: "left" },
];

export const SPEED_OPTIONS = [
	{ label: "¼×", value: "0.25" },
	{ label: "½×", value: "0.5" },
	{ label: "¾×", value: "0.75" },
	{ label: "1×", value: "1" },
	{ label: "1¼×", value: "1.25" },
	{ label: "1½×", value: "1.5" },
];

export const speedLabel = (speed: number): string =>
	SPEED_OPTIONS.find((option) => Number(option.value) === speed)?.label ??
	`${speed}×`;
