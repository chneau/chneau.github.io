type Sfx = {
	resume: () => void;
	setMuted: (muted: boolean) => void;
	shoot: () => void;
	hit: () => void;
	pop: () => void;
	hurt: () => void;
	gate: () => void;
	barrel: () => void;
	pickup: () => void;
	overdrive: () => void;
	evolve: () => void;
	badge: () => void;
	boss: () => void;
	slamWarn: () => void;
	slam: () => void;
	win: () => void;
	lose: () => void;
	dispose: () => void;
};

export const createSfx = (): Sfx => {
	let ctx: AudioContext | null = null;
	let master: GainNode | null = null;
	let noise: AudioBuffer | null = null;
	let muted = false;
	let disposed = false;
	let lastShoot = 0;
	let lastHit = 0;
	let lastPop = 0;
	let lastHurt = 0;
	let lastImpact = 0;
	let lastBadge = 0;
	let lastBoss = 0;
	let lastEvolve = 0;
	let lastPickup = 0;
	let lastPickupSound = 0;
	let lastGate = 0;
	let pickupLift = 0;
	let activeVoices = 0;
	const MAX_VOICES = 28;
	const SHOOT_COOLDOWN_MS = 65;
	const HIT_COOLDOWN_MS = 55;
	const POP_COOLDOWN_MS = 80;
	const PICKUP_COOLDOWN_MS = 45;
	const GATE_COOLDOWN_MS = 70;
	const IMPACT_COOLDOWN_MS = 30;
	const HURT_COOLDOWN_MS = 150;
	const BADGE_COOLDOWN_MS = 450;
	const BOSS_COOLDOWN_MS = 800;
	const EVOLVE_COOLDOWN_MS = 180;

	const ensure = (): AudioContext | null => {
		if (disposed) return null;
		if (ctx) {
			if (ctx.state === "closed") {
				ctx = null;
				master = null;
				noise = null;
				activeVoices = 0;
				pickupLift = 0;
				lastPickup = 0;
			} else {
				if (ctx.state !== "running") {
					void ctx.resume().catch(() => undefined);
				}
				return ctx;
			}
		}
		try {
			ctx = new AudioContext();
		} catch {
			ctx = null;
			return null;
		}
		try {
			const compressor = ctx.createDynamicsCompressor();
			compressor.threshold.value = -18;
			compressor.knee.value = 18;
			compressor.ratio.value = 6;
			compressor.attack.value = 0.004;
			compressor.release.value = 0.18;
			compressor.connect(ctx.destination);
			master = ctx.createGain();
			master.gain.value = muted ? 0 : 0.32;
			master.connect(compressor);
			const length = Math.floor(ctx.sampleRate * 0.25);
			noise = ctx.createBuffer(1, length, ctx.sampleRate);
			const data = noise.getChannelData(0);
			for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
			if (ctx.state !== "running") {
				void ctx.resume().catch(() => undefined);
			}
			return ctx;
		} catch {
			const failed = ctx;
			ctx = null;
			master = null;
			noise = null;
			if (failed) void failed.close().catch(() => undefined);
			return null;
		}
	};

	const tone = (
		frequency: number,
		endFrequency: number,
		duration: number,
		type: OscillatorType,
		volume: number,
		delay = 0,
		priority = false,
	) => {
		if (
			!Number.isFinite(frequency) ||
			!Number.isFinite(endFrequency) ||
			!Number.isFinite(duration) ||
			!Number.isFinite(volume) ||
			duration <= 0 ||
			volume <= 0
		) {
			return;
		}
		if (muted || (!priority && activeVoices >= MAX_VOICES)) return;
		const audio = ensure();
		if (!audio || !master) return;
		activeVoices += 1;
		let settled = false;
		const settle = () => {
			if (settled) return;
			settled = true;
			activeVoices = Math.max(0, activeVoices - 1);
		};
		try {
			const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
			const startAt = audio.currentTime + safeDelay;
			const oscillator = audio.createOscillator();
			const gain = audio.createGain();
			oscillator.onended = () => {
				oscillator.disconnect();
				gain.disconnect();
				settle();
			};
			oscillator.type = type;
			oscillator.frequency.setValueAtTime(Math.max(20, frequency), startAt);
			oscillator.frequency.exponentialRampToValueAtTime(
				Math.max(20, endFrequency),
				startAt + duration,
			);
			gain.gain.setValueAtTime(0.0001, startAt);
			gain.gain.exponentialRampToValueAtTime(
				Math.max(0.0002, volume),
				startAt + 0.012,
			);
			gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
			oscillator.connect(gain);
			gain.connect(master);
			oscillator.start(startAt);
			oscillator.stop(startAt + duration + 0.02);
		} catch {
			settle();
		}
	};

	const burst = (
		duration: number,
		volume: number,
		frequency: number,
		priority = false,
	) => {
		if (
			!Number.isFinite(duration) ||
			!Number.isFinite(volume) ||
			!Number.isFinite(frequency) ||
			duration <= 0 ||
			volume <= 0
		) {
			return;
		}
		if (muted || (!priority && activeVoices >= MAX_VOICES)) return;
		const audio = ensure();
		if (!audio || !master || !noise) return;
		activeVoices += 1;
		let settled = false;
		const settle = () => {
			if (settled) return;
			settled = true;
			activeVoices = Math.max(0, activeVoices - 1);
		};
		try {
			const startAt = audio.currentTime;
			const source = audio.createBufferSource();
			source.buffer = noise;
			source.onended = () => {
				source.disconnect();
				filter.disconnect();
				gain.disconnect();
				settle();
			};
			const filter = audio.createBiquadFilter();
			filter.type = "bandpass";
			filter.frequency.setValueAtTime(frequency, startAt);
			filter.Q.value = 0.8;
			const gain = audio.createGain();
			gain.gain.setValueAtTime(volume, startAt);
			gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
			source.connect(filter);
			filter.connect(gain);
			gain.connect(master);
			source.start(startAt);
			source.stop(startAt + duration + 0.02);
		} catch {
			settle();
		}
	};

	const setMuted = (value: boolean) => {
		muted = value;
		if (ctx && ctx.state === "closed") {
			ctx = null;
			master = null;
			noise = null;
			activeVoices = 0;
			pickupLift = 0;
			return;
		}
		if (!value && ctx && ctx.state !== "running") {
			void ctx.resume().catch(() => undefined);
		}
		if (ctx && master) {
			master.gain.setTargetAtTime(value ? 0 : 0.32, ctx.currentTime, 0.02);
		}
	};

	const varyPitch = (frequency: number, spread: number): number =>
		frequency * (1 + (Math.random() * 2 - 1) * spread);

	const shoot = () => {
		const now = performance.now();
		if (now - lastShoot < SHOOT_COOLDOWN_MS) return;
		lastShoot = now;
		const pitch = varyPitch(720, 0.07);
		tone(pitch, pitch * 0.47, 0.07, "square", 0.026);
	};

	const hit = () => {
		const now = performance.now();
		if (
			now - lastHit < HIT_COOLDOWN_MS ||
			now - lastImpact < IMPACT_COOLDOWN_MS
		)
			return;
		lastHit = now;
		lastImpact = now;
		const pitch = varyPitch(240, 0.09);
		tone(pitch, pitch * 0.54, 0.06, "triangle", 0.048);
	};

	const pop = () => {
		const now = performance.now();
		if (
			now - lastPop < POP_COOLDOWN_MS ||
			now - lastImpact < IMPACT_COOLDOWN_MS
		)
			return;
		lastPop = now;
		lastImpact = now;
		const pitch = varyPitch(420, 0.1);
		burst(0.09, 0.055, varyPitch(900, 0.12));
		tone(pitch, pitch * 0.29, 0.12, "sawtooth", 0.042);
	};

	const hurt = () => {
		const now = performance.now();
		if (now - lastHurt < HURT_COOLDOWN_MS) return;
		lastHurt = now;
		const pitch = varyPitch(170, 0.06);
		tone(pitch, pitch * 0.41, 0.22, "sawtooth", 0.1);
	};

	const gate = () => {
		const now = performance.now();
		if (now - lastGate < GATE_COOLDOWN_MS) return;
		lastGate = now;
		tone(520, 780, 0.12, "triangle", 0.11);
		tone(780, 1040, 0.18, "triangle", 0.09, 0.08);
	};

	const barrel = () => {
		burst(0.22, 0.16, 420);
		tone(210, 70, 0.22, "square", 0.07);
	};

	const pickup = () => {
		const now = performance.now();
		if (now - lastPickupSound < PICKUP_COOLDOWN_MS) return;
		lastPickupSound = now;
		const gap = Math.min(2000, Math.max(0, now - lastPickup));
		lastPickup = now;
		pickupLift = Math.max(0, pickupLift - gap / 1600);
		pickupLift = Math.min(1, pickupLift + 0.14);
		const pitch = 1 + pickupLift * 0.22;
		tone(880 * pitch, 1320 * pitch, 0.09, "sine", 0.09);
		tone(1320 * pitch, 1760 * pitch, 0.12, "sine", 0.07, 0.06);
	};

	const overdrive = () => {
		tone(196, 392, 0.24, "sawtooth", 0.1);
		tone(392, 784, 0.3, "triangle", 0.1, 0.05);
		tone(587.33, 1174.66, 0.34, "triangle", 0.08, 0.1);
		burst(0.3, 0.08, 1800);
	};

	const evolve = () => {
		const now = performance.now();
		if (now - lastEvolve < EVOLVE_COOLDOWN_MS) return;
		lastEvolve = now;
		tone(523.25, 659.25, 0.1, "triangle", 0.09);
		tone(659.25, 783.99, 0.1, "triangle", 0.09, 0.07);
		tone(783.99, 1046.5, 0.16, "triangle", 0.1, 0.14);
	};

	const badge = () => {
		const now = performance.now();
		if (now - lastBadge < BADGE_COOLDOWN_MS) return;
		lastBadge = now;
		tone(659.25, 659.25, 0.12, "triangle", 0.085);
		tone(783.99, 783.99, 0.14, "triangle", 0.09, 0.08);
		tone(1046.5, 1046.5, 0.18, "triangle", 0.095, 0.16);
		burst(0.18, 0.05, 1900);
	};

	const boss = () => {
		const now = performance.now();
		if (now - lastBoss < BOSS_COOLDOWN_MS) return;
		lastBoss = now;
		tone(92, 58, 0.9, "sawtooth", 0.12, 0, true);
		tone(61, 44, 1, "triangle", 0.11, 0.03, true);
		tone(138, 92, 0.75, "square", 0.055, 0.1, true);
		burst(0.85, 0.14, 120, true);
	};

	const slamWarn = () => {
		tone(240, 240, 0.12, "square", 0.05);
		tone(240, 240, 0.12, "square", 0.05, 0.2);
	};

	const slam = () => {
		burst(0.34, 0.2, 240);
		tone(150, 48, 0.34, "sawtooth", 0.1);
	};

	const win = () => {
		tone(523.25, 523.25, 0.16, "triangle", 0.1);
		tone(659.25, 659.25, 0.16, "triangle", 0.1, 0.12);
		tone(783.99, 783.99, 0.18, "triangle", 0.1, 0.24);
		tone(1046.5, 1046.5, 0.32, "triangle", 0.11, 0.36);
	};

	const lose = () => {
		tone(392, 349.23, 0.24, "sawtooth", 0.08);
		tone(329.63, 293.66, 0.24, "sawtooth", 0.08, 0.18);
		tone(261.63, 196, 0.38, "sawtooth", 0.09, 0.36);
	};

	const resume = () => {
		if (disposed) return;
		ensure();
	};

	const dispose = () => {
		disposed = true;
		const audio = ctx;
		ctx = null;
		master = null;
		noise = null;
		activeVoices = 0;
		lastPickup = 0;
		pickupLift = 0;
		if (audio) void audio.close().catch(() => undefined);
	};

	return {
		resume,
		setMuted,
		shoot,
		hit,
		pop,
		hurt,
		gate,
		barrel,
		pickup,
		overdrive,
		evolve,
		badge,
		boss,
		slamWarn,
		slam,
		win,
		lose,
		dispose,
	};
};
