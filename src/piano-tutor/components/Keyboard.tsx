import { type PointerEvent as ReactPointerEvent, useMemo } from "react";
import { keyboardLayout, noteName } from "../pieces";

export type KeyFlash = {
	readonly midi: number;
	readonly verdict: "hit" | "wrong" | "auto" | "neutral";
	readonly nonce: number;
};

type KeyboardProps = {
	readonly low: number;
	readonly high: number;
	readonly label: string;
	readonly expected?: readonly number[];
	readonly used?: readonly number[];
	readonly flash?: KeyFlash | null;
	readonly onStrike?: (midi: number) => void;
};

export const Keyboard = ({
	low,
	high,
	label,
	expected,
	used,
	flash,
	onStrike,
}: KeyboardProps) => {
	const layout = useMemo(() => keyboardLayout(low, high), [low, high]);
	const expectedSet = useMemo(() => new Set(expected ?? []), [expected]);
	const usedSet = useMemo(() => new Set(used ?? []), [used]);

	const handlePointerDown =
		(midi: number) => (event: ReactPointerEvent<HTMLButtonElement>) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			onStrike?.(midi);
		};

	const renderKey = (key: (typeof layout.white)[number]) => {
		const classes = ["pt-key", key.black ? "pt-key--black" : "pt-key--white"];
		if (expectedSet.has(key.midi)) classes.push("pt-key--expected");
		if (usedSet.has(key.midi)) classes.push("pt-key--used");
		if (flash && flash.midi === key.midi)
			classes.push(`pt-key--${flash.verdict}`);
		return (
			<button
				key={key.midi}
				type="button"
				className={classes.join(" ")}
				style={{ left: `${key.x * 100}%`, width: `${key.width * 100}%` }}
				aria-label={`${noteName(key.midi)} key`}
				onPointerDown={handlePointerDown(key.midi)}
				onClick={(event) => {
					if (event.detail === 0) onStrike?.(key.midi);
				}}
			>
				<span className="pt-key__name">{key.letter}</span>
				<span className="pt-key__octave">{key.octave}</span>
			</button>
		);
	};

	return (
		<fieldset className="pt-keyboard" aria-label={label}>
			{layout.white.map(renderKey)}
			{layout.black.map(renderKey)}
		</fieldset>
	);
};
