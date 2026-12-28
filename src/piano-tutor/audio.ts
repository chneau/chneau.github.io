import { midiToFrequency } from "./pieces";

type RecentTone = {
	readonly midi: number;
	readonly at: number;
};

type ToneOptions = {
	readonly delay?: number;
	readonly soft?: boolean;
};

export type PianoVoiceProfile = {
	readonly frequency: number;
	readonly peak: number;
	readonly attack: number;
	readonly decayEnd: number;
	readonly sustainLevel: number;
	readonly releaseStart: number;
	readonly total: number;
	readonly filterStart: number;
	readonly filterWarm: number;
	readonly filterQ: number;
	readonly detuneCents: number;
	readonly detuneGain: number;
	readonly hammerGain: number;
	readonly hammerDuration: number;
	readonly hammerFrequency: number;
};

export const PIANO_MASTER_GAIN = 0.82;
export const PIANO_VOICE_PEAK = 0.12;
export const PIANO_SOFT_PEAK = 0.06;
export const PIANO_DETUNE_GAIN = 0.3;
export const PIANO_HAMMER_GAIN = 0.012;
export const MAX_SAFE_CHORD_VOICES = 7;

const PIANO_PARTIAL_WEIGHTS = [
	1, 0.5, 0.28, 0.16, 0.09, 0.055, 0.032, 0.02, 0.012, 0.008,
] as const;
const PIANO_PARTIAL_SUM = PIANO_PARTIAL_WEIGHTS.reduce(
	(sum, weight) => sum + weight,
	0,
);
export const PIANO_HARMONICS: readonly number[] = PIANO_PARTIAL_WEIGHTS.map(
	(weight) => weight / PIANO_PARTIAL_SUM,
);

const clamp = (value: number, min: number, max: number): number =>
	Math.min(max, Math.max(min, value));

const peakFor = (soft: boolean): number =>
	soft ? PIANO_SOFT_PEAK : PIANO_VOICE_PEAK;

const hammerFor = (soft: boolean): number =>
	soft ? PIANO_HAMMER_GAIN * 0.4 : PIANO_HAMMER_GAIN;

export const pianoChordPeak = (voices: number, soft = false): number => {
	const count = Number.isFinite(voices) ? Math.max(0, voices) : 0;
	return (
		count *
		(peakFor(soft) * (1 + PIANO_DETUNE_GAIN) + hammerFor(soft)) *
		PIANO_MASTER_GAIN
	);
};

export const pianoVoiceProfile = (
	midi: number,
	durationSeconds: number,
	soft = false,
): PianoVoiceProfile => {
	const frequency = midiToFrequency(midi);
	const duration = Math.max(
		0.28,
		Number.isFinite(durationSeconds) ? durationSeconds : 0.28,
	);
	const total = Math.min(6, duration + 0.9);
	const attack = soft ? 0.009 : 0.0045;
	const decayEnd = Math.min(0.95, Math.max(0.18, total * 0.3));
	const sustainLevel = 0.34;
	const release = Math.min(0.65, Math.max(0.2, total * 0.22));
	const releaseStart = Math.max(attack + decayEnd + 0.03, total - release);
	const filterStart = clamp(frequency * 6.2 + 900, 1200, 7600);
	const filterWarm = Math.min(
		filterStart,
		clamp(frequency * 2.9 + 520, 720, 3600),
	);
	return {
		frequency,
		peak: peakFor(soft),
		attack,
		decayEnd,
		sustainLevel,
		releaseStart,
		total,
		filterStart,
		filterWarm,
		filterQ: 0.7,
		detuneCents: soft ? 1.2 : 1.8,
		detuneGain: PIANO_DETUNE_GAIN,
		hammerGain: hammerFor(soft),
		hammerDuration: soft ? 0.032 : 0.048,
		hammerFrequency: clamp(frequency * 1.8 + 500, 900, 4200),
	};
};

let context: AudioContext | undefined;
let master: GainNode | undefined;
let periodicWave: PeriodicWave | undefined;
let periodicWaveFailed = false;
let hammerBuffer: AudioBuffer | undefined;
let soundEnabled = true;
let recentTones: RecentTone[] = [];

export const resumeAudioContext = (ctx: AudioContext): void => {
	if (ctx.state !== "suspended") return;
	try {
		void ctx.resume().catch(() => undefined);
	} catch {}
};

const periodicWaveFor = (ctx: AudioContext): PeriodicWave | undefined => {
	if (periodicWave) return periodicWave;
	if (periodicWaveFailed) return undefined;
	try {
		const real = new Float32Array(PIANO_HARMONICS.length + 1);
		const imag = new Float32Array(PIANO_HARMONICS.length + 1);
		PIANO_HARMONICS.forEach((level, index) => {
			imag[index + 1] = level;
		});
		periodicWave = ctx.createPeriodicWave(real, imag, {
			disableNormalization: true,
		});
		return periodicWave;
	} catch {
		periodicWaveFailed = true;
		return undefined;
	}
};

const hammerBufferFor = (ctx: AudioContext): AudioBuffer | undefined => {
	if (hammerBuffer) return hammerBuffer;
	try {
		const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
		const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
		const data = buffer.getChannelData(0);
		let seed = 0x9e3779b9;
		for (let index = 0; index < data.length; index += 1) {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			data[index] = (seed / 0xffffffff) * 2 - 1;
		}
		hammerBuffer = buffer;
		return buffer;
	} catch {
		return undefined;
	}
};

const ensureContext = (): AudioContext | undefined => {
	if (context) {
		try {
			if (context.state !== "closed") return context;
		} catch {
			return undefined;
		}
		context = undefined;
		master = undefined;
		periodicWave = undefined;
		periodicWaveFailed = false;
		hammerBuffer = undefined;
	}
	if (typeof window === "undefined" || typeof AudioContext === "undefined") {
		return undefined;
	}
	try {
		const ctx = new AudioContext();
		const gain = ctx.createGain();
		gain.gain.value = soundEnabled ? PIANO_MASTER_GAIN : 0;
		try {
			const compressor = ctx.createDynamicsCompressor();
			compressor.threshold.value = -8;
			compressor.knee.value = 10;
			compressor.ratio.value = 8;
			compressor.attack.value = 0.003;
			compressor.release.value = 0.22;
			compressor.connect(ctx.destination);
			gain.connect(compressor);
		} catch {
			gain.connect(ctx.destination);
		}
		context = ctx;
		master = gain;
		periodicWave = undefined;
		periodicWaveFailed = false;
		hammerBuffer = undefined;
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
	if (!context || !master) return;
	try {
		master.gain.setTargetAtTime(
			enabled ? PIANO_MASTER_GAIN : 0,
			context.currentTime,
			0.02,
		);
	} catch {}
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
	const soft = options?.soft ?? false;
	const profile = pianoVoiceProfile(midi, durationSeconds, soft);
	const delay = options?.delay ?? 0;
	const start = ctx.currentTime + delay;
	const now = performance.now() + delay * 1000;
	recentTones = [
		...recentTones.filter((tone) => Math.abs(now - tone.at) < 1500),
		{ midi, at: now },
	];
	try {
		const envelope = ctx.createGain();
		envelope.gain.setValueAtTime(0.0001, start);
		envelope.gain.exponentialRampToValueAtTime(
			profile.peak,
			start + profile.attack,
		);
		const sustain = profile.peak * profile.sustainLevel;
		envelope.gain.exponentialRampToValueAtTime(
			sustain,
			start + profile.decayEnd,
		);
		envelope.gain.setValueAtTime(sustain, start + profile.releaseStart);
		envelope.gain.exponentialRampToValueAtTime(0.0001, start + profile.total);
		envelope.connect(master);

		const filter = ctx.createBiquadFilter();
		filter.type = "lowpass";
		filter.Q.value = profile.filterQ;
		filter.frequency.setValueAtTime(profile.filterStart, start);
		filter.frequency.exponentialRampToValueAtTime(
			profile.filterWarm,
			start + profile.decayEnd,
		);
		filter.connect(envelope);

		const wave = periodicWaveFor(ctx);
		const layer = (detuneCents: number, level: number) => {
			const oscillator = ctx.createOscillator();
			if (wave) {
				try {
					oscillator.setPeriodicWave(wave);
				} catch {
					oscillator.type = "triangle";
				}
			} else {
				oscillator.type = "triangle";
			}
			oscillator.frequency.setValueAtTime(profile.frequency, start);
			oscillator.detune.setValueAtTime(detuneCents, start);
			const partialGain = ctx.createGain();
			partialGain.gain.setValueAtTime(level, start);
			oscillator.connect(partialGain);
			partialGain.connect(filter);
			oscillator.start(start);
			oscillator.stop(start + profile.total + 0.05);
		};
		layer(0, 1);
		layer(profile.detuneCents, profile.detuneGain);

		try {
			const buffer = hammerBufferFor(ctx);
			if (buffer) {
				const source = ctx.createBufferSource();
				source.buffer = buffer;
				const hammerFilter = ctx.createBiquadFilter();
				hammerFilter.type = "bandpass";
				hammerFilter.Q.value = 0.8;
				hammerFilter.frequency.setValueAtTime(profile.hammerFrequency, start);
				const hammerGain = ctx.createGain();
				hammerGain.gain.setValueAtTime(0.0001, start);
				hammerGain.gain.exponentialRampToValueAtTime(
					profile.hammerGain,
					start + 0.003,
				);
				hammerGain.gain.exponentialRampToValueAtTime(
					0.0001,
					start + profile.hammerDuration,
				);
				source.connect(hammerFilter);
				hammerFilter.connect(hammerGain);
				hammerGain.connect(master);
				source.start(start);
				source.stop(start + profile.hammerDuration + 0.01);
			}
		} catch {}
	} catch {}
};

export const playTick = (accent: boolean) => {
	if (!soundEnabled) return;
	const ctx = ensureContext();
	if (!ctx || !master) return;
	resumeAudioContext(ctx);
	try {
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
	} catch {}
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
