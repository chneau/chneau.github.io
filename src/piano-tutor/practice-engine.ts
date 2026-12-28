import { playTick, playTone } from "./audio";
import { noteName, type PracticeStep } from "./pieces";

export type PracticeMode = "wait" | "follow" | "tempo";
export type RunKind = "practice" | "demo";
export type StepStatus = "pending" | "hit" | "missed" | "auto";
export type EngineStatus = "idle" | "playing" | "paused" | "finished";
export type KeyVerdict = "hit" | "wrong" | "auto";
export type TimingVerdict = "onTime" | "early" | "late";
export type NoticeTone = "good" | "warn" | "info";

export type TimingCounts = {
	readonly onTime: number;
	readonly early: number;
	readonly late: number;
};

export type PracticeSnapshot = {
	readonly status: EngineStatus;
	readonly runKind: RunKind;
	readonly mode: PracticeMode;
	readonly stepIndex: number;
	readonly stepStatuses: readonly StepStatus[];
	readonly hits: number;
	readonly misses: number;
	readonly wrong: number;
	readonly streak: number;
	readonly bestStreak: number;
	readonly waiting: boolean;
	readonly countIn: number;
	readonly timing: TimingCounts;
	readonly notice: string | null;
	readonly noticeTone: NoticeTone;
};

export type PracticeResult = {
	readonly runKind: RunKind;
	readonly accuracy: number;
	readonly hits: number;
	readonly misses: number;
	readonly wrong: number;
	readonly total: number;
	readonly bestStreak: number;
	readonly tricky: readonly number[];
	readonly timing: TimingCounts;
};

export type PracticeEngineConfig = {
	readonly steps: readonly PracticeStep[];
	readonly bpm: number;
	readonly speed: number;
	readonly mode: PracticeMode;
	readonly lengthBeats: number;
	readonly beatsPerBar: number;
	readonly pulseBeats?: number;
	readonly accompaniment?: readonly PracticeStep[];
	readonly metronome: boolean;
	readonly restartOnWrong: boolean;
};

export type PracticeEngineCallbacks = {
	readonly onSnapshot: (snapshot: PracticeSnapshot) => void;
	readonly onVerdict: (midi: number, verdict: KeyVerdict) => void;
	readonly onFinish: (result: PracticeResult) => void;
};

export type PracticeEngine = {
	readonly start: () => void;
	readonly playDemo: () => void;
	readonly toggle: () => void;
	readonly restart: () => void;
	readonly setSpeed: (speed: number) => void;
	readonly setMetronome: (on: boolean) => void;
	readonly setRestartOnWrong: (on: boolean) => void;
	readonly press: (midi: number) => KeyVerdict | undefined;
	readonly dispose: () => void;
	readonly getTimeBeats: () => number;
	readonly getStatus: () => EngineStatus;
	readonly getMode: () => PracticeMode;
	readonly getRunKind: () => RunKind;
	readonly getStepIndex: () => number;
	readonly isWaiting: () => boolean;
	readonly getStepStatuses: () => readonly StepStatus[];
	readonly getStepTimings: () => readonly (TimingVerdict | null)[];
	readonly getTiming: () => TimingCounts;
	readonly getSnapshot: () => PracticeSnapshot;
};

const TOLERANCE_BEATS = 0.38;
const FOLLOW_GRACE_BEATS = 1.5;
const TIMING_TIGHT_BEATS = 0.12;

export const accuracyOf = (snapshot: {
	readonly hits: number;
	readonly misses: number;
	readonly wrong: number;
}): number => {
	const attempts = snapshot.hits + snapshot.misses + snapshot.wrong;
	if (attempts === 0) return 100;
	return Math.min(
		100,
		Math.max(0, Math.round((100 * snapshot.hits) / attempts)),
	);
};

export const createPracticeEngine = (
	config: PracticeEngineConfig,
	callbacks: PracticeEngineCallbacks,
): PracticeEngine => {
	const { steps, mode, lengthBeats, beatsPerBar, accompaniment = [] } = config;
	let metronomeOn = config.metronome;
	let restartOnWrongOn = config.restartOnWrong;
	const countInBeats = Math.max(1, beatsPerBar);
	const pulseBeats =
		config.pulseBeats && config.pulseBeats > 0 ? config.pulseBeats : 1;
	const pulsesPerBar = Math.max(1, Math.round(beatsPerBar / pulseBeats));
	let currentSpeed = config.speed;
	let secondsPerBeat = 60 / (config.bpm * currentSpeed);
	let beatsPerSecond = 1 / secondsPerBeat;
	const lastStep = steps[steps.length - 1];
	const tempoFinishBeats = Math.max(
		lengthBeats,
		lastStep
			? lastStep.beat + Math.max(lastStep.duration, TOLERANCE_BEATS) + 1
			: 0,
	);
	const followFinishBeats = lastStep
		? lastStep.beat + Math.max(lastStep.duration, 0.5) + 0.5
		: lengthBeats;

	let status: EngineStatus = "idle";
	let runKind: RunKind = "practice";
	let timeBeats = 0;
	let lastFrame = 0;
	let raf = 0;
	let waiting = false;
	let stepIndex = 0;
	let resolveCursor = 0;
	let stepStatuses: StepStatus[] = steps.map(() => "pending");
	let stepTimings: Array<TimingVerdict | null> = steps.map(() => null);
	let pending: number[][] = steps.map((step) => [...step.midis]);
	let hits = 0;
	let misses = 0;
	let wrong = 0;
	let tricky: number[] = [];
	const timing = { onTime: 0, early: 0, late: 0 };
	let streak = 0;
	let bestStreak = 0;
	let notice: string | null = null;
	let noticeTone: NoticeTone = "info";
	let countInPulse = -pulsesPerBar;
	let metronomePulse = -1;
	let accompanimentIndex = 0;
	let followRate = beatsPerSecond;
	let followLastBeat = 0;
	let followLastHitAt = 0;
	let disposed = false;

	const displayIndex = (): number => {
		if (status === "finished") return steps.length;
		if (runKind === "practice" && mode === "tempo") return resolveCursor;
		return stepIndex;
	};

	const snapshot = (): PracticeSnapshot => ({
		status,
		runKind,
		mode,
		stepIndex: displayIndex(),
		stepStatuses: [...stepStatuses],
		hits,
		misses,
		wrong,
		streak,
		bestStreak,
		waiting:
			status === "playing" &&
			runKind === "practice" &&
			(mode === "wait" || (mode === "follow" && waiting)),
		countIn:
			status === "playing" &&
			(runKind === "demo" || mode === "tempo") &&
			timeBeats < 0
				? Math.ceil(-timeBeats / pulseBeats - 0.001)
				: 0,
		timing: { ...timing },
		notice,
		noticeTone,
	});

	const emit = () => {
		callbacks.onSnapshot(snapshot());
	};

	const cancelLoop = () => {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
	};

	const resetRun = () => {
		stepStatuses = steps.map(() => "pending");
		stepTimings = steps.map(() => null);
		pending = steps.map((step) => [...step.midis]);
		stepIndex = 0;
		resolveCursor = 0;
		waiting = false;
		hits = 0;
		misses = 0;
		wrong = 0;
		tricky = [];
		timing.onTime = 0;
		timing.early = 0;
		timing.late = 0;
		streak = 0;
		bestStreak = 0;
		notice = null;
		noticeTone = "info";
		countInPulse = -pulsesPerBar;
		metronomePulse = -1;
		accompanimentIndex = 0;
		followRate = beatsPerSecond;
		followLastBeat = 0;
		followLastHitAt = 0;
	};

	const finish = () => {
		cancelLoop();
		status = "finished";
		waiting = false;
		const total = steps.length;
		const accuracy = total === 0 ? 100 : accuracyOf({ hits, misses, wrong });
		emit();
		callbacks.onFinish({
			runKind,
			accuracy,
			hits,
			misses,
			wrong,
			total,
			bestStreak,
			tricky,
			timing: { ...timing },
		});
	};

	const playAccompaniment = () => {
		const followLimit =
			runKind === "practice" && mode === "follow"
				? stepIndex < steps.length
					? (steps[stepIndex]?.beat ?? Number.POSITIVE_INFINITY)
					: Number.POSITIVE_INFINITY
				: Number.POSITIVE_INFINITY;
		while (accompanimentIndex < accompaniment.length) {
			const step = accompaniment[accompanimentIndex];
			if (
				!step ||
				timeBeats < step.beat - 1e-3 ||
				step.beat > followLimit + 1e-3
			) {
				break;
			}
			step.midis.forEach((midi, noteIndex) => {
				const noteDuration = step.durations[noteIndex] ?? step.duration;
				playTone(midi, Math.max(0.35, noteDuration * secondsPerBeat * 1.05));
			});
			accompanimentIndex++;
		}
	};

	const tick = (now: number) => {
		raf = 0;
		if (status !== "playing" || disposed) return;
		const deltaSeconds = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
		lastFrame = now;
		const frozen =
			runKind === "practice" &&
			(mode === "wait" || mode === "follow") &&
			waiting;
		if (!frozen) {
			timeBeats +=
				deltaSeconds *
				(runKind === "practice" && mode === "follow"
					? followRate
					: beatsPerSecond);
		}
		playAccompaniment();
		let changed = false;

		if (runKind === "demo" || mode === "tempo") {
			while (countInPulse < 0 && timeBeats >= countInPulse * pulseBeats) {
				playTick(countInPulse === -pulsesPerBar);
				countInPulse++;
				changed = true;
			}
		}
		if (metronomeOn && (runKind === "demo" || mode === "tempo")) {
			const pulseNow = Math.floor(timeBeats / pulseBeats + 1e-9);
			while (metronomePulse < pulseNow) {
				metronomePulse += 1;
				if (metronomePulse >= 0) {
					playTick(metronomePulse % pulsesPerBar === 0);
				}
			}
		}

		if (runKind === "demo") {
			while (stepIndex < steps.length) {
				const step = steps[stepIndex];
				if (!step || timeBeats < step.beat) break;
				stepStatuses[stepIndex] = "auto";
				step.midis.forEach((midi, noteIndex) => {
					const noteDuration = step.durations[noteIndex] ?? step.duration;
					playTone(midi, Math.max(0.3, noteDuration * secondsPerBeat * 0.95));
					callbacks.onVerdict(midi, "auto");
				});
				stepIndex++;
				changed = true;
			}
			if (timeBeats >= tempoFinishBeats) {
				finish();
				return;
			}
		} else if (mode === "tempo") {
			while (resolveCursor < steps.length) {
				const step = steps[resolveCursor];
				if (!step) break;
				if (timeBeats <= step.beat + TOLERANCE_BEATS) break;
				if (stepStatuses[resolveCursor] === "pending") {
					stepStatuses[resolveCursor] = "missed";
					misses++;
					tricky.push(...step.midis);
					streak = 0;
					notice = `Missed ${step.midis.map(noteName).join(" + ")}`;
					noticeTone = "warn";
				}
				resolveCursor++;
				changed = true;
			}
			if (timeBeats >= tempoFinishBeats) {
				finish();
				return;
			}
		} else if (mode === "follow") {
			if (stepIndex < steps.length) {
				const next = steps[stepIndex];
				const idleAfter = next
					? next.beat + Math.max(next.duration, 1) + FOLLOW_GRACE_BEATS
					: 0;
				if (next && !waiting && timeBeats >= idleAfter) {
					waiting = true;
					changed = true;
				}
			} else if (timeBeats >= followFinishBeats) {
				finish();
				return;
			}
		} else if (stepIndex < steps.length) {
			const next = steps[stepIndex];
			if (next && !waiting && timeBeats >= next.beat) {
				timeBeats = next.beat;
				waiting = true;
				changed = true;
			}
		} else {
			finish();
			return;
		}

		if (changed) emit();
		if (!disposed) raf = requestAnimationFrame(tick);
	};

	const begin = (nextRunKind: RunKind) => {
		if (disposed) return;
		if (steps.length === 0) {
			cancelLoop();
			runKind = nextRunKind;
			resetRun();
			status = "idle";
			emit();
			return;
		}
		cancelLoop();
		runKind = nextRunKind;
		resetRun();
		status = "playing";
		if (runKind === "demo" || mode === "tempo") {
			timeBeats = -countInBeats;
		} else {
			timeBeats = 0;
			followRate = beatsPerSecond;
			followLastBeat = 0;
			followLastHitAt = performance.now() / 1000;
			const first = steps[0];
			if (first && first.beat <= 1e-6) {
				timeBeats = first.beat;
				waiting = true;
			}
		}
		lastFrame = performance.now();
		emit();
		raf = requestAnimationFrame(tick);
	};

	const start = () => begin("practice");
	const playDemo = () => begin("demo");

	const pause = () => {
		if (status !== "playing") return;
		cancelLoop();
		status = "paused";
		emit();
	};

	const resume = () => {
		if (status !== "paused") return;
		status = "playing";
		lastFrame = performance.now();
		emit();
		raf = requestAnimationFrame(tick);
	};

	const toggle = () => {
		if (status === "paused") {
			resume();
			return;
		}
		if (status === "playing") {
			pause();
			return;
		}
		start();
	};

	const restart = () => {
		if (runKind === "demo" && status !== "idle") {
			playDemo();
			return;
		}
		start();
	};

	const setMetronome = (on: boolean) => {
		if (
			on &&
			(status === "playing" || status === "paused") &&
			(runKind === "demo" || mode === "tempo")
		) {
			metronomePulse = Math.floor(timeBeats / pulseBeats + 1e-9);
		} else if (!on) {
			metronomePulse = -1;
		}
		metronomeOn = on;
	};

	const setRestartOnWrong = (on: boolean) => {
		restartOnWrongOn = on;
	};

	const setSpeed = (nextSpeed: number) => {
		if (!Number.isFinite(nextSpeed) || nextSpeed <= 0) return;
		if (Math.abs(nextSpeed - currentSpeed) < 1e-6) return;
		const previousRate = beatsPerSecond;
		currentSpeed = nextSpeed;
		secondsPerBeat = 60 / (config.bpm * currentSpeed);
		beatsPerSecond = 1 / secondsPerBeat;
		const ratio = beatsPerSecond / previousRate;
		followRate = Math.min(
			beatsPerSecond * 2,
			Math.max(beatsPerSecond * 0.3, followRate * ratio),
		);
	};

	const pressWait = (midi: number): KeyVerdict | undefined => {
		if (stepIndex >= steps.length) return undefined;
		const step = steps[stepIndex];
		const remainingForStep = pending[stepIndex];
		if (!step || !remainingForStep) return undefined;
		const matchIndex = remainingForStep.indexOf(midi);
		if (matchIndex >= 0) {
			remainingForStep.splice(matchIndex, 1);
			callbacks.onVerdict(midi, "hit");
			if (remainingForStep.length === 0) {
				stepStatuses[stepIndex] = "hit";
				hits++;
				streak++;
				if (streak > bestStreak) bestStreak = streak;
				notice = null;
				noticeTone = "info";
				stepIndex++;
				waiting = false;
				if (timeBeats < step.beat) timeBeats = step.beat;
			}
			emit();
			return "hit";
		}
		wrong++;
		tricky.push(...remainingForStep);
		streak = 0;
		notice = `You played ${noteName(midi)} — the note here is ${remainingForStep
			.map(noteName)
			.join(" + ")}.`;
		noticeTone = "warn";
		callbacks.onVerdict(midi, "wrong");
		emit();
		return "wrong";
	};

	const pressFollow = (midi: number): KeyVerdict | undefined => {
		if (stepIndex >= steps.length) return undefined;
		const step = steps[stepIndex];
		const remainingForStep = pending[stepIndex];
		if (!step || !remainingForStep) return undefined;
		const matchIndex = remainingForStep.indexOf(midi);
		if (matchIndex < 0) {
			if (restartOnWrongOn) {
				const expected = [...remainingForStep];
				resetRun();
				tricky.push(...expected);
				const first = steps[0];
				timeBeats = first ? first.beat : 0;
				waiting = first ? first.beat <= 1e-6 : false;
				notice = `You played ${noteName(midi)} — back to the start.`;
				noticeTone = "warn";
				callbacks.onVerdict(midi, "wrong");
				emit();
				return "wrong";
			}
			wrong++;
			tricky.push(...remainingForStep);
			streak = 0;
			notice = `You played ${noteName(midi)} — the note here is ${remainingForStep
				.map(noteName)
				.join(" + ")}.`;
			noticeTone = "warn";
			callbacks.onVerdict(midi, "wrong");
			emit();
			return "wrong";
		}
		remainingForStep.splice(matchIndex, 1);
		callbacks.onVerdict(midi, "hit");
		if (remainingForStep.length === 0) {
			stepStatuses[stepIndex] = "hit";
			hits++;
			streak++;
			if (streak > bestStreak) bestStreak = streak;
			notice = null;
			noticeTone = "info";
			const nowSeconds = performance.now() / 1000;
			const beatsAdvanced = step.beat - followLastBeat;
			const elapsedSeconds = nowSeconds - followLastHitAt;
			if (hits > 1 && beatsAdvanced > 0 && elapsedSeconds > 0.05) {
				const playerRate = beatsAdvanced / elapsedSeconds;
				const blended = followRate * 0.5 + playerRate * 0.5;
				followRate = Math.min(
					beatsPerSecond * 2,
					Math.max(beatsPerSecond * 0.3, blended),
				);
			}
			followLastBeat = step.beat;
			followLastHitAt = nowSeconds;
			stepIndex++;
			timeBeats = step.beat;
			waiting = false;
		}
		emit();
		return "hit";
	};

	const pressTempo = (midi: number): KeyVerdict | undefined => {
		let bestStep = -1;
		for (let index = resolveCursor; index < steps.length; index++) {
			const step = steps[index];
			if (!step) break;
			if (step.beat - timeBeats > TOLERANCE_BEATS) break;
			if (stepStatuses[index] !== "pending") continue;
			if (Math.abs(step.beat - timeBeats) > TOLERANCE_BEATS) continue;
			const remainingForStep = pending[index];
			if (remainingForStep?.includes(midi)) {
				bestStep = index;
				break;
			}
		}
		if (bestStep >= 0) {
			const remainingForStep = pending[bestStep];
			if (remainingForStep) {
				remainingForStep.splice(remainingForStep.indexOf(midi), 1);
			}
			callbacks.onVerdict(midi, "hit");
			if (remainingForStep && remainingForStep.length === 0) {
				stepStatuses[bestStep] = "hit";
				hits++;
				streak++;
				if (streak > bestStreak) bestStreak = streak;
				notice = null;
				noticeTone = "info";
				const dueStep = steps[bestStep];
				if (dueStep) {
					const delta = timeBeats - dueStep.beat;
					if (Math.abs(delta) <= TIMING_TIGHT_BEATS) {
						timing.onTime++;
						stepTimings[bestStep] = "onTime";
						notice = "Right on time!";
						noticeTone = "good";
					} else if (delta < 0) {
						timing.early++;
						stepTimings[bestStep] = "early";
						notice = "A little early";
						noticeTone = "info";
					} else {
						timing.late++;
						stepTimings[bestStep] = "late";
						notice = "A little late";
						noticeTone = "warn";
					}
				}
			}
			while (
				resolveCursor < steps.length &&
				stepStatuses[resolveCursor] !== "pending"
			) {
				resolveCursor++;
			}
			emit();
			return "hit";
		}
		wrong++;
		streak = 0;
		for (let index = resolveCursor; index < steps.length; index++) {
			const step = steps[index];
			if (!step) break;
			if (step.beat - timeBeats > TOLERANCE_BEATS) break;
			if (stepStatuses[index] !== "pending") continue;
			if (Math.abs(step.beat - timeBeats) > TOLERANCE_BEATS) continue;
			const expected = pending[index];
			if (expected) tricky.push(...expected);
			break;
		}
		notice = `Wrong key — ${noteName(midi)} is not due here.`;
		noticeTone = "warn";
		callbacks.onVerdict(midi, "wrong");
		emit();
		return "wrong";
	};

	const press = (midi: number): KeyVerdict | undefined => {
		if (status !== "playing" || runKind !== "practice") return undefined;
		if (mode === "wait") return pressWait(midi);
		if (mode === "follow") return pressFollow(midi);
		const first = steps[0];
		if (first && timeBeats < first.beat - TOLERANCE_BEATS) return undefined;
		return pressTempo(midi);
	};

	const dispose = () => {
		disposed = true;
		cancelLoop();
	};

	return {
		start,
		playDemo,
		toggle,
		restart,
		setSpeed,
		setMetronome,
		setRestartOnWrong,
		press,
		dispose,
		getTimeBeats: () => timeBeats,
		getStatus: () => status,
		getMode: () => mode,
		getRunKind: () => runKind,
		getStepIndex: () => displayIndex(),
		isWaiting: () =>
			status === "playing" &&
			runKind === "practice" &&
			(mode === "wait" || (mode === "follow" && waiting)),
		getStepStatuses: () => stepStatuses,
		getStepTimings: () => stepTimings,
		getTiming: () => timing,
		getSnapshot: snapshot,
	};
};
