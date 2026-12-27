import { useCallback, useEffect, useRef, useState } from "react";
import { playTone, primeAudio } from "../audio";
import { useNoteInput } from "../note-input";
import type { PracticeStep } from "../pieces";
import {
	createPracticeEngine,
	type PracticeEngine,
	type PracticeMode,
	type PracticeResult,
	type PracticeSnapshot,
} from "../practice-engine";
import { hasBlockingDialog, isTypingTarget } from "../typing-target";
import type { KeyFlash } from "./Keyboard";

type SessionOptions = {
	readonly steps: readonly PracticeStep[];
	readonly bpm: number;
	readonly speed: number;
	readonly mode: PracticeMode;
	readonly lengthBeats: number;
	readonly beatsPerBar: number;
	readonly pulseBeats: number;
	readonly accompaniment?: readonly PracticeStep[];
	readonly metronome: boolean;
	readonly restartOnWrong: boolean;
	readonly onFinish: (result: PracticeResult) => void;
};

export type PracticeSession = {
	readonly engine: PracticeEngine;
	readonly snapshot: PracticeSnapshot;
	readonly flash: KeyFlash | null;
	readonly toggle: () => void;
	readonly playDemo: () => void;
	readonly restart: () => void;
	readonly strike: (note: number) => void;
};

const FLASH_MS = 260;

const idleSnapshot = (
	steps: readonly PracticeStep[],
	mode: PracticeMode,
): PracticeSnapshot => ({
	status: "idle",
	runKind: "practice",
	mode,
	stepIndex: 0,
	stepStatuses: steps.map(() => "pending"),
	hits: 0,
	misses: 0,
	wrong: 0,
	streak: 0,
	bestStreak: 0,
	waiting: false,
	countIn: 0,
	timing: { onTime: 0, early: 0, late: 0 },
	notice: null,
	noticeTone: "info",
});

const isInteractiveControl = (target: EventTarget | null): boolean => {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	if (target.closest(".pt-key") !== null) return false;
	return (
		target.closest(
			"button, a, input, textarea, select, [role='tab'], [role='radio'], [role='option']",
		) !== null
	);
};

export const usePracticeSession = ({
	steps,
	bpm,
	speed,
	mode,
	lengthBeats,
	beatsPerBar,
	pulseBeats,
	accompaniment,
	metronome,
	restartOnWrong,
	onFinish,
}: SessionOptions): PracticeSession => {
	const { subscribe } = useNoteInput();
	const [snapshot, setSnapshot] = useState<PracticeSnapshot>(() =>
		idleSnapshot(steps, mode),
	);
	const [flash, setFlash] = useState<KeyFlash | null>(null);
	const nonceRef = useRef(0);
	const flashTimerRef = useRef(0);
	const onFinishRef = useRef(onFinish);

	useEffect(() => {
		onFinishRef.current = onFinish;
	});

	const flashKey = useCallback((note: number, verdict: KeyFlash["verdict"]) => {
		nonceRef.current += 1;
		setFlash({ midi: note, verdict, nonce: nonceRef.current });
		window.clearTimeout(flashTimerRef.current);
		flashTimerRef.current = window.setTimeout(() => setFlash(null), FLASH_MS);
	}, []);

	const [engine] = useState<PracticeEngine>(() =>
		createPracticeEngine(
			{
				steps,
				bpm,
				speed,
				mode,
				lengthBeats,
				beatsPerBar,
				pulseBeats,
				accompaniment,
				metronome,
				restartOnWrong,
			},
			{
				onSnapshot: setSnapshot,
				onVerdict: flashKey,
				onFinish: (result) => onFinishRef.current(result),
			},
		),
	);

	useEffect(() => () => engine.dispose(), [engine]);

	useEffect(() => {
		engine.setSpeed(speed);
	}, [engine, speed]);

	useEffect(() => {
		engine.setMetronome(metronome);
	}, [engine, metronome]);

	useEffect(() => {
		engine.setRestartOnWrong(restartOnWrong);
	}, [engine, restartOnWrong]);

	useEffect(
		() =>
			subscribe((note) => {
				engine.press(note);
			}),
		[subscribe, engine],
	);

	useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

	useEffect(() => {
		const controller = new AbortController();
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.repeat) return;
			if (isTypingTarget(event.target)) return;
			if (hasBlockingDialog(true)) return;
			if (event.key === "Escape") {
				const status = engine.getStatus();
				if (status !== "playing" && status !== "paused") return;
				event.preventDefault();
				engine.toggle();
				return;
			}
			if (event.code === "Space") {
				if (isInteractiveControl(event.target)) return;
				event.preventDefault();
				primeAudio();
				engine.toggle();
				return;
			}
			const key = event.key.toLowerCase();
			if (key === "l") {
				if (!event.shiftKey) return;
				primeAudio();
				engine.playDemo();
			} else if (key === "r" && !event.shiftKey) {
				primeAudio();
				engine.restart();
			}
		};
		window.addEventListener("keydown", onKeyDown, {
			signal: controller.signal,
		});
		return () => controller.abort();
	}, [engine]);

	const toggle = useCallback(() => {
		primeAudio();
		engine.toggle();
	}, [engine]);

	const playDemo = useCallback(() => {
		primeAudio();
		engine.playDemo();
	}, [engine]);

	const restart = useCallback(() => {
		primeAudio();
		engine.restart();
	}, [engine]);

	const strike = useCallback(
		(note: number) => {
			primeAudio();
			playTone(note, 0.75, { soft: true });
			const verdict = engine.press(note);
			if (!verdict) flashKey(note, "neutral");
		},
		[engine, flashKey],
	);

	return { engine, snapshot, flash, toggle, playDemo, restart, strike };
};
