import {
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { keyboardLayout, noteName } from "../pieces";

const KEY_OFFSETS: ReadonlyMap<string, number> = new Map([
	["a", 0],
	["w", 1],
	["s", 2],
	["e", 3],
	["d", 4],
	["f", 5],
	["t", 6],
	["g", 7],
	["y", 8],
	["h", 9],
	["u", 10],
	["j", 11],
	["k", 12],
	["o", 13],
	["l", 14],
	["p", 15],
	[";", 16],
	["'", 17],
]);

const isTypingTarget = (target: EventTarget | null): boolean => {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select") !== null;
};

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
	const baseC = low - (((low % 12) + 12) % 12);
	const [shift, setShift] = useState(0);
	const shiftedBase = baseC + shift * 12;
	const hints = useMemo(() => {
		const map = new Map<number, string>();
		for (const [key, offset] of KEY_OFFSETS) {
			const midi = shiftedBase + offset;
			if (midi >= low && midi <= high) map.set(midi, key.toUpperCase());
		}
		return map;
	}, [shiftedBase, low, high]);
	const strikeRef = useRef(onStrike);

	useEffect(() => {
		strikeRef.current = onStrike;
	});

	useEffect(() => {
		const minShift = Math.ceil((low - 17 - baseC) / 12);
		const maxShift = Math.floor((high - baseC) / 12);
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (isTypingTarget(event.target)) return;
			if (document.querySelector("dialog[open], [role='dialog']")) return;
			const key = event.key.toLowerCase();
			if (key === "z" || key === "x") {
				event.preventDefault();
				setShift((current) => {
					const next = current + (key === "x" ? 1 : -1);
					return Math.min(maxShift, Math.max(minShift, next));
				});
				return;
			}
			const offset = KEY_OFFSETS.get(key);
			if (offset === undefined) return;
			const midi = shiftedBase + offset;
			if (midi < low || midi > high) return;
			event.preventDefault();
			strikeRef.current?.(midi);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [baseC, shiftedBase, low, high]);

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
				{hints.has(key.midi) ? (
					<span className="pt-key__hint" aria-hidden="true">
						{hints.get(key.midi)}
					</span>
				) : null}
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
