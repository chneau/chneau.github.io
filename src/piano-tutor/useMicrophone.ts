import {
	type MutableRefObject,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { isOwnEcho } from "./audio";
import { DEFAULT_GATE_LEVEL, loadMicCalibration } from "./mic-calibration";
import { frequencyToMidi } from "./pieces";
import { detectPitch } from "./pitch";

export type MicrophoneStatus = "off" | "requesting" | "listening" | "error";

export type MicrophonePitch = {
	readonly midi: number;
	readonly nearestMidi: number;
	readonly cents: number;
	readonly frequency: number;
	readonly clarity: number;
	readonly level: number;
};

export type MicrophoneController = {
	readonly status: MicrophoneStatus;
	readonly error: string | null;
	readonly pitchRef: MutableRefObject<MicrophonePitch | null>;
	readonly levelRef: MutableRefObject<number>;
	readonly start: () => void;
	readonly stop: () => void;
	readonly toggle: () => void;
	readonly reloadCalibration: () => void;
	readonly subscribe: (listener: (midi: number) => void) => () => void;
};

const describeMicError = (reason: unknown): string => {
	if (reason instanceof DOMException) {
		if (reason.name === "NotAllowedError" || reason.name === "SecurityError") {
			return "Microphone access was refused. Allow the microphone in your browser's site settings, then try again — or use the on-screen keys and your own piano.";
		}
		if (
			reason.name === "NotFoundError" ||
			reason.name === "OverconstrainedError"
		) {
			return "No microphone was found on this device.";
		}
		if (reason.name === "NotReadableError") {
			return "The microphone is busy in another app. Close it there, then try again.";
		}
	}
	return "The microphone could not be started.";
};

export const useMicrophone = (): MicrophoneController => {
	const [status, setStatus] = useState<MicrophoneStatus>("off");
	const [error, setError] = useState<string | null>(null);
	const pitchRef = useRef<MicrophonePitch | null>(null);
	const levelRef = useRef(0);
	const gateRef = useRef(DEFAULT_GATE_LEVEL);
	const listenersRef = useRef(new Set<(midi: number) => void>());
	const streamRef = useRef<MediaStream | null>(null);
	const contextRef = useRef<AudioContext | null>(null);
	const analyserRef = useRef<AnalyserNode | null>(null);
	const timerRef = useRef(0);
	const startingRef = useRef(false);
	const generationRef = useRef(0);

	const teardown = useCallback(() => {
		startingRef.current = false;
		generationRef.current += 1;
		if (timerRef.current) {
			window.clearInterval(timerRef.current);
			timerRef.current = 0;
		}
		analyserRef.current = null;
		const stream = streamRef.current;
		streamRef.current = null;
		if (stream) {
			for (const track of stream.getTracks()) track.stop();
		}
		const audioContext = contextRef.current;
		contextRef.current = null;
		if (audioContext) {
			void audioContext.close().catch(() => undefined);
		}
		pitchRef.current = null;
		levelRef.current = 0;
	}, []);

	const start = useCallback(() => {
		if (streamRef.current || startingRef.current) return;
		setError(null);
		const media =
			typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
		if (!media || typeof media.getUserMedia !== "function") {
			setStatus("error");
			setError(
				"This browser cannot use the microphone. Tap the keys or connect a MIDI keyboard instead.",
			);
			return;
		}
		setStatus("requesting");
		startingRef.current = true;
		gateRef.current = loadMicCalibration()?.gateLevel ?? DEFAULT_GATE_LEVEL;
		const generation = generationRef.current + 1;
		generationRef.current = generation;
		media
			.getUserMedia({
				audio: {
					echoCancellation: false,
					noiseSuppression: false,
					autoGainControl: false,
				},
			})
			.then((stream) => {
				if (generation !== generationRef.current) {
					for (const track of stream.getTracks()) track.stop();
					return;
				}
				startingRef.current = false;
				streamRef.current = stream;
				const audioContext = new AudioContext();
				contextRef.current = audioContext;
				if (audioContext.state === "suspended") {
					void audioContext.resume();
				}
				const source = audioContext.createMediaStreamSource(stream);
				const analyser = audioContext.createAnalyser();
				analyser.fftSize = 2048;
				analyser.smoothingTimeConstant = 0;
				source.connect(analyser);
				analyserRef.current = analyser;
				const buffer = new Float32Array(analyser.fftSize);

				let activeMidi: number | null = null;
				let pendingMidi: number | null = null;
				let stable = 0;
				let misses = 0;
				let lastEmitAt = 0;
				let previousLevel = 0;

				timerRef.current = window.setInterval(() => {
					const current = analyserRef.current;
					if (!current) return;
					current.getFloatTimeDomainData(buffer);
					let rawEnergy = 0;
					for (let index = 0; index < buffer.length; index++) {
						const value = buffer[index] ?? 0;
						rawEnergy += value * value;
					}
					levelRef.current = Math.sqrt(rawEnergy / buffer.length);
					const reading = detectPitch(buffer, audioContext.sampleRate);
					const now = performance.now();
					let candidate: number | null = null;
					if (
						reading &&
						reading.clarity > 0.55 &&
						reading.level >= gateRef.current
					) {
						const midi = frequencyToMidi(reading.frequency);
						const nearest = Math.round(midi);
						pitchRef.current = {
							midi,
							nearestMidi: nearest,
							cents: Math.round((midi - nearest) * 100),
							frequency: reading.frequency,
							clarity: reading.clarity,
							level: reading.level,
						};
						candidate = nearest;
						misses = 0;
					} else {
						misses++;
						if (misses >= 6) {
							pitchRef.current = null;
							activeMidi = null;
							pendingMidi = null;
							stable = 0;
						}
					}
					if (candidate === null || !reading) {
						previousLevel = 0;
						return;
					}
					if (pendingMidi === candidate) {
						stable++;
					} else {
						pendingMidi = candidate;
						stable = 1;
					}
					const level = reading.level;
					const reattack =
						activeMidi === candidate &&
						level > Math.max(0.02, gateRef.current * 1.5) &&
						level > previousLevel * 1.8 &&
						now - lastEmitAt > 220;
					previousLevel = level;
					if (stable >= 3 && (activeMidi !== candidate || reattack)) {
						activeMidi = candidate;
						lastEmitAt = now;
						if (isOwnEcho(candidate)) return;
						for (const listener of listenersRef.current) listener(candidate);
					}
				}, 55);
				setStatus("listening");
			})
			.catch((reason: unknown) => {
				if (generation !== generationRef.current) return;
				teardown();
				setStatus("error");
				setError(describeMicError(reason));
			});
	}, [teardown]);

	const stop = useCallback(() => {
		teardown();
		setStatus("off");
		setError(null);
	}, [teardown]);

	const toggle = useCallback(() => {
		if (streamRef.current || startingRef.current) stop();
		else start();
	}, [start, stop]);

	const reloadCalibration = useCallback(() => {
		gateRef.current = loadMicCalibration()?.gateLevel ?? DEFAULT_GATE_LEVEL;
	}, []);

	const subscribe = useCallback((listener: (midi: number) => void) => {
		listenersRef.current.add(listener);
		return () => {
			listenersRef.current.delete(listener);
		};
	}, []);

	useEffect(
		() => () => {
			teardown();
		},
		[teardown],
	);

	return useMemo(
		() => ({
			status,
			error,
			pitchRef,
			levelRef,
			start,
			stop,
			toggle,
			reloadCalibration,
			subscribe,
		}),
		[status, error, start, stop, toggle, reloadCalibration, subscribe],
	);
};
