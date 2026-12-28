import { useMediaQuery } from "@mantine/hooks";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { FingerHint } from "../fingering";
import { keyboardLayout, noteName } from "../pieces";
import { hasBlockingDialog, isTypingTarget } from "../typing-target";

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
	readonly fingerHints?: ReadonlyMap<number, FingerHint>;
	readonly flash?: KeyFlash | null;
	readonly keyboardEnabled?: boolean;
	readonly onStrike?: (midi: number) => void;
};

export const Keyboard = ({
	low,
	high,
	label,
	expected,
	used,
	fingerHints,
	flash,
	keyboardEnabled = true,
	onStrike,
}: KeyboardProps) => {
	const layout = useMemo(() => keyboardLayout(low, high), [low, high]);
	const orderedKeys = useMemo(
		() =>
			[...layout.white, ...layout.black].sort(
				(left, right) => left.midi - right.midi,
			),
		[layout],
	);
	const expectedSet = useMemo(() => new Set(expected ?? []), [expected]);
	const usedSet = useMemo(() => new Set(used ?? []), [used]);
	const narrow = useMediaQuery("(max-width: 640px)") ?? false;
	const scrollRef = useRef<HTMLDivElement | null>(null);
	const keyRefs = useRef(new Map<number, HTMLButtonElement>());
	const [tabbableMidi, setTabbableMidi] = useState<number | null>(null);
	const activeMidi =
		tabbableMidi !== null && tabbableMidi >= low && tabbableMidi <= high
			? tabbableMidi
			: low;
	const focusKey =
		expected && expected.length > 0
			? expected.join(",")
			: (used?.join(",") ?? "");
	const moveKeyFocus = (midi: number) => {
		setTabbableMidi(midi);
		keyRefs.current.get(midi)?.focus();
	};
	const handleKeyNavigation = (
		event: ReactKeyboardEvent<HTMLFieldSetElement>,
	) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const currentIndex = orderedKeys.findIndex(
			(key) => key.midi === activeMidi,
		);
		const lastIndex = orderedKeys.length - 1;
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
		const target = orderedKeys[targetIndex];
		if (!target) return;
		event.preventDefault();
		moveKeyFocus(target.midi);
	};
	const base = low;
	const [shift, setShift] = useState(0);
	const maxShift = Math.max(0, high - base);
	const shiftedBase = base + shift;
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

	const seenExpectedRef = useRef<readonly number[]>([]);

	useEffect(() => {
		const next = expected ?? [];
		const previous = seenExpectedRef.current;
		if (
			next.length === previous.length &&
			next.every((midi, index) => midi === previous[index])
		) {
			return;
		}
		seenExpectedRef.current = next;
		if (next.length === 0) return;
		setShift((current) => {
			const currentBase = base + current;
			if (
				next.every((midi) => midi >= currentBase && midi <= currentBase + 17)
			) {
				return current;
			}
			return Math.min(maxShift, Math.max(0, Math.min(...next) - base));
		});
	}, [expected, base, maxShift]);

	useEffect(() => {
		if (!keyboardEnabled) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.repeat)
				return;
			if (isTypingTarget(event.target)) return;
			if (hasBlockingDialog()) return;
			if (event.shiftKey) return;
			const key = event.key.toLowerCase();
			if (key === "z" || key === "x") {
				event.preventDefault();
				setShift((current) => {
					const next = current + (key === "x" ? 12 : -12);
					return Math.min(maxShift, Math.max(0, next));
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
	}, [shiftedBase, maxShift, low, high, keyboardEnabled]);

	const handlePointerDown =
		(midi: number) => (event: ReactPointerEvent<HTMLButtonElement>) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			onStrike?.(midi);
		};

	useEffect(() => {
		const scroller = scrollRef.current;
		if (
			!scroller ||
			scroller.scrollWidth <= scroller.clientWidth + 1 ||
			focusKey.length === 0
		) {
			return;
		}
		const positions: number[] = [];
		for (const token of focusKey.split(",")) {
			const lane = layout.lanes.get(Number(token));
			if (lane) {
				positions.push((lane.x + lane.width / 2) * scroller.scrollWidth);
			}
		}
		if (positions.length === 0) return;
		const center = (Math.min(...positions) + Math.max(...positions)) / 2;
		const max = scroller.scrollWidth - scroller.clientWidth;
		const left = Math.max(0, Math.min(max, center - scroller.clientWidth / 2));
		scroller.scrollTo({ left, behavior: "smooth" });
	}, [focusKey, layout, narrow]);

	const renderKey = (key: (typeof layout.white)[number]) => {
		const classes = ["pt-key", key.black ? "pt-key--black" : "pt-key--white"];
		if (expectedSet.has(key.midi)) classes.push("pt-key--expected");
		if (usedSet.has(key.midi)) classes.push("pt-key--used");
		if (flash && flash.midi === key.midi)
			classes.push(`pt-key--${flash.verdict}`);
		const fingerHint = expectedSet.has(key.midi)
			? fingerHints?.get(key.midi)
			: undefined;
		return (
			<button
				key={key.midi}
				type="button"
				className={classes.join(" ")}
				style={{ left: `${key.x * 100}%`, width: `${key.width * 100}%` }}
				aria-label={`${noteName(key.midi)} key${fingerHint ? `, ${fingerHint.hand} hand finger ${fingerHint.finger}` : ""}`}
				ref={(node) => {
					if (node) {
						keyRefs.current.set(key.midi, node);
					} else {
						keyRefs.current.delete(key.midi);
					}
				}}
				tabIndex={key.midi === activeMidi ? 0 : -1}
				onFocus={() => setTabbableMidi(key.midi)}
				onPointerDown={handlePointerDown(key.midi)}
				onClick={(event) => {
					if (event.detail === 0) onStrike?.(key.midi);
				}}
			>
				{fingerHint ? (
					<span className="pt-key__finger" aria-hidden="true">
						{fingerHint.finger}
					</span>
				) : null}
				{keyboardEnabled && hints.has(key.midi) ? (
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
		<fieldset
			className="pt-keyboard"
			aria-label={label}
			onKeyDown={handleKeyNavigation}
		>
			<div className="pt-keyboard__scroll" ref={scrollRef}>
				<div
					className="pt-keyboard__keys"
					style={
						narrow ? { minWidth: `${layout.white.length * 20}px` } : undefined
					}
				>
					{layout.white.map(renderKey)}
					{layout.black.map(renderKey)}
				</div>
			</div>
		</fieldset>
	);
};
