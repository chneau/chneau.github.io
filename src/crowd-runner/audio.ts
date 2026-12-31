export type Sfx = {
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
	let lastShoot = 0;
	let lastHit = 0;
	let lastPop = 0;
	let lastHurt = 0;

	const ensure = (): AudioContext | null => {
		if (ctx) {
			if (ctx.state === "suspended") void ctx.resume();
			return ctx;
		}
		try {
			ctx = new AudioContext();
		} catch {
			return null;
		}
		master = ctx.createGain();
		master.gain.value = muted ? 0 : 0.32;
		master.connect(ctx.destination);
		const length = Math.floor(ctx.sampleRate * 0.25);
		noise = ctx.createBuffer(1, length, ctx.sampleRate);
		const data = noise.getChannelData(0);
		for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
		if (ctx.state === "suspended") void ctx.resume();
		return ctx;
	};

	const tone = (
		frequency: number,
		endFrequency: number,
		duration: number,
		type: OscillatorType,
		volume: number,
		delay = 0,
	) => {
		if (muted) return;
		const audio = ensure();
		if (!audio || !master) return;
		const startAt = audio.currentTime + delay;
		const oscillator = audio.createOscillator();
		const gain = audio.createGain();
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
	};

	const burst = (duration: number, volume: number, frequency: number) => {
		if (muted) return;
		const audio = ensure();
		if (!audio || !master || !noise) return;
		const startAt = audio.currentTime;
		const source = audio.createBufferSource();
		source.buffer = noise;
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
	};

	const setMuted = (value: boolean) => {
		muted = value;
		if (ctx && master) {
			master.gain.setTargetAtTime(value ? 0 : 0.32, ctx.currentTime, 0.02);
		}
	};

	const shoot = () => {
		const now = performance.now();
		if (now - lastShoot < 60) return;
		lastShoot = now;
		tone(720, 340, 0.07, "square", 0.028);
	};

	const hit = () => {
		const now = performance.now();
		if (now - lastHit < 55) return;
		lastHit = now;
		tone(240, 130, 0.06, "triangle", 0.05);
	};

	const pop = () => {
		const now = performance.now();
		if (now - lastPop < 70) return;
		lastPop = now;
		burst(0.09, 0.06, 900);
		tone(420, 120, 0.12, "sawtooth", 0.045);
	};

	const hurt = () => {
		const now = performance.now();
		if (now - lastHurt < 140) return;
		lastHurt = now;
		tone(170, 70, 0.22, "sawtooth", 0.1);
	};

	const gate = () => {
		tone(520, 780, 0.12, "triangle", 0.11);
		tone(780, 1040, 0.18, "triangle", 0.09, 0.08);
	};

	const barrel = () => {
		burst(0.22, 0.16, 420);
		tone(210, 70, 0.22, "square", 0.07);
	};

	const pickup = () => {
		tone(880, 1320, 0.09, "sine", 0.09);
		tone(1320, 1760, 0.12, "sine", 0.07, 0.06);
	};

	const overdrive = () => {
		tone(196, 392, 0.24, "sawtooth", 0.1);
		tone(392, 784, 0.3, "triangle", 0.1, 0.05);
		tone(587.33, 1174.66, 0.34, "triangle", 0.08, 0.1);
		burst(0.3, 0.08, 1800);
	};

	const evolve = () => {
		tone(523.25, 659.25, 0.1, "triangle", 0.09);
		tone(659.25, 783.99, 0.1, "triangle", 0.09, 0.07);
		tone(783.99, 1046.5, 0.16, "triangle", 0.1, 0.14);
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
		ensure();
	};

	const dispose = () => {
		const audio = ctx;
		ctx = null;
		master = null;
		noise = null;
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
		slamWarn,
		slam,
		win,
		lose,
		dispose,
	};
};
