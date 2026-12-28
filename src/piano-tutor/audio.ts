import { midiToFrequency } from "./pieces";

type RecentTone = {
	readonly midi: number;
	readonly at: number;
};

type ToneOptions = {
	readonly delay?: number;
	readonly soft?: boolean;
};

const MASTER_GAIN = 0.9;

let context: AudioContext | undefined;
let master: GainNode | undefined;
let soundEnabled = true;
let recentTones: RecentTone[] = [];

export const resumeAudioContext = (ctx: AudioContext): void => {
	if (ctx.state !== "suspended") return;
	try {
		void ctx.resume().catch(() => undefined);
	} catch {
		// audio resume can be blocked by the browser
	}
};

const ensureContext = (): AudioContext | undefined => {
	if (context) return context;
	if (typeof window === "undefined" || typeof AudioContext === "undefined") {
		return undefined;
	}
	try {
		const ctx = new AudioContext();
		const gain = ctx.createGain();
		gain.gain.value = soundEnabled ? MASTER_GAIN : 0;
		gain.connect(ctx.destination);
		context = ctx;
		master = gain;
		return ctx;
	} catch {
		return undefined;
	}
};

export const primeAudio = () => {
	const ctx = ensureContext();
	if (ctx) resumeAudioContext(ctx);
};

export const setSoundEnabled = (enabled: boolean) => {
	soundEnabled = enabled;
	if (context && master) {
		master.gain.setTargetAtTime(
			enabled ? MASTER_GAIN : 0,
			context.currentTime,
			0.02,
		);
	}
};

export const isOwnEcho = (midi: number): boolean => {
	const now = performance.now();
	return recentTones.some(
		(tone) => tone.midi === midi && Math.abs(now - tone.at) < 700,
	);
};

export const playTone = (
	midi: number,
	durationSeconds: number,
	options?: ToneOptions,
) => {
	if (!soundEnabled) return;
	const ctx = ensureContext();
	if (!ctx || !master) return;
	resumeAudioContext(ctx);
	const start = ctx.currentTime + (options?.delay ?? 0);
	const duration = Math.max(0.28, durationSeconds);
	const total = Math.min(6, duration + 0.9);
	const peak = options?.soft ? 0.085 : 0.2;
	const frequency = midiToFrequency(midi);

	const envelope = ctx.createGain();
	envelope.gain.setValueAtTime(0.0001, start);
	envelope.gain.exponentialRampToValueAtTime(peak, start + 0.012);
	envelope.gain.exponentialRampToValueAtTime(
		Math.max(0.0002, peak * 0.4),
		start + Math.min(0.9, total * 0.6),
	);
	envelope.gain.exponentialRampToValueAtTime(0.0001, start + total);

	const filter = ctx.createBiquadFilter();
	filter.type = "lowpass";
	filter.frequency.value = Math.min(6200, frequency * 5.5 + 520);
	filter.connect(envelope);
	envelope.connect(master);

	const partials: readonly (readonly [number, OscillatorType, number])[] = [
		[1, "sine", 1],
		[2, "sine", 0.34],
		[3, "triangle", 0.13],
		[4.01, "sine", 0.06],
	];
	for (const [ratio, type, level] of partials) {
		const oscillator = ctx.createOscillator();
		oscillator.type = type;
		oscillator.frequency.value = frequency * ratio;
		const partialGain = ctx.createGain();
		partialGain.gain.value = level;
		oscillator.connect(partialGain);
		partialGain.connect(filter);
		oscillator.start(start);
		oscillator.stop(start + total + 0.05);
	}

	const now = performance.now() + (options?.delay ?? 0) * 1000;
	recentTones = [
		...recentTones.filter((tone) => Math.abs(now - tone.at) < 1500),
		{ midi, at: now },
	];
};

export const playTick = (accent: boolean) => {
	if (!soundEnabled) return;
	const ctx = ensureContext();
	if (!ctx || !master) return;
	resumeAudioContext(ctx);
	const now = ctx.currentTime;
	const oscillator = ctx.createOscillator();
	oscillator.type = "sine";
	oscillator.frequency.value = accent ? 880 : 660;
	const gain = ctx.createGain();
	gain.gain.setValueAtTime(0.0001, now);
	gain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
	gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
	oscillator.connect(gain);
	gain.connect(master);
	oscillator.start(now);
	oscillator.stop(now + 0.11);
};

export const playChime = () => {
	const notes: readonly (readonly [number, number])[] = [
		[72, 0],
		[76, 0.09],
		[79, 0.18],
		[84, 0.29],
	];
	for (const [midi, delay] of notes) {
		playTone(midi, 0.9, { delay, soft: true });
	}
};
