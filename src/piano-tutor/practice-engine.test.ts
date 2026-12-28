import { describe, expect, test } from "bun:test";
import type { PracticeStep } from "./pieces";
import {
	createPracticeEngine,
	type PracticeEngine,
	type PracticeResult,
	type PracticeSnapshot,
} from "./practice-engine";

type FrameCallback = (now: number) => void;

type FakeClock = {
	readonly advance: (ms: number) => void;
	readonly restore: () => void;
};

const installClock = (): FakeClock => {
	let now = 1000;
	let nextId = 1;
	const frames = new Map<number, FrameCallback>();
	const rafDescriptor = Object.getOwnPropertyDescriptor(
		globalThis,
		"requestAnimationFrame",
	);
	const cafDescriptor = Object.getOwnPropertyDescriptor(
		globalThis,
		"cancelAnimationFrame",
	);
	const nowDescriptor = Object.getOwnPropertyDescriptor(
		globalThis.performance,
		"now",
	);
	Object.defineProperty(globalThis, "requestAnimationFrame", {
		configurable: true,
		value: (callback: FrameCallback) => {
			const id = nextId;
			nextId += 1;
			frames.set(id, callback);
			return id;
		},
	});
	Object.defineProperty(globalThis, "cancelAnimationFrame", {
		configurable: true,
		value: (id: number) => {
			frames.delete(id);
		},
	});
	Object.defineProperty(globalThis.performance, "now", {
		configurable: true,
		value: () => now,
	});
	return {
		advance: (ms) => {
			now += ms;
			const entry = [...frames.entries()][0];
			if (!entry) return;
			const [id, callback] = entry;
			frames.delete(id);
			callback(now);
		},
		restore: () => {
			if (rafDescriptor) {
				Object.defineProperty(
					globalThis,
					"requestAnimationFrame",
					rafDescriptor,
				);
			} else {
				Reflect.deleteProperty(globalThis, "requestAnimationFrame");
			}
			if (cafDescriptor) {
				Object.defineProperty(
					globalThis,
					"cancelAnimationFrame",
					cafDescriptor,
				);
			} else {
				Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
			}
			if (nowDescriptor) {
				Object.defineProperty(globalThis.performance, "now", nowDescriptor);
			}
		},
	};
};

const step: PracticeStep = {
	beat: 0,
	duration: 1,
	midis: [60],
	durations: [1],
	hands: ["right"],
};

const withEngineAt = (
	offsetBeats: number,
	run: (engine: PracticeEngine, snapshots: readonly PracticeSnapshot[]) => void,
) => {
	const clock = installClock();
	const snapshots: PracticeSnapshot[] = [];
	let finished: PracticeResult | null = null;
	const engine = createPracticeEngine(
		{
			steps: [step],
			bpm: 600,
			speed: 1,
			mode: "tempo",
			lengthBeats: 4,
			beatsPerBar: 1,
			pulseBeats: 1,
			metronome: false,
			restartOnWrong: false,
		},
		{
			onSnapshot: (snapshot) => {
				snapshots.push(snapshot);
			},
			onVerdict: () => undefined,
			onFinish: (result) => {
				finished = result;
			},
		},
	);
	try {
		engine.start();
		let remainingMs = Math.round((1 + offsetBeats) * 100);
		while (remainingMs > 0) {
			const chunk = Math.min(100, remainingMs);
			clock.advance(chunk);
			remainingMs -= chunk;
		}
		run(engine, snapshots);
		expect(finished).toBeNull();
	} finally {
		engine.dispose();
		clock.restore();
	}
};

describe("practice engine timing verdicts", () => {
	test("starts with zero timing counts", () => {
		const clock = installClock();
		const engine = createPracticeEngine(
			{
				steps: [step],
				bpm: 600,
				speed: 1,
				mode: "tempo",
				lengthBeats: 4,
				beatsPerBar: 1,
				pulseBeats: 1,
				metronome: false,
				restartOnWrong: false,
			},
			{
				onSnapshot: () => undefined,
				onVerdict: () => undefined,
				onFinish: () => undefined,
			},
		);
		try {
			expect(engine.getTiming()).toEqual({ onTime: 0, early: 0, late: 0 });
			expect(engine.getStepTimings()).toEqual([null]);
		} finally {
			engine.dispose();
			clock.restore();
		}
	});

	test("records an onTime hit at the exact beat", () => {
		withEngineAt(0, (engine) => {
			expect(engine.press(60)).toBe("hit");
			expect(engine.getTiming()).toEqual({ onTime: 1, early: 0, late: 0 });
			expect(engine.getStepTimings()).toEqual(["onTime"]);
			expect(engine.getSnapshot()).toMatchObject({
				notice: "Right on time!",
				noticeTone: "good",
				hits: 1,
			});
		});
	});

	test("records an early hit within the tolerance window", () => {
		withEngineAt(-0.2, (engine) => {
			expect(engine.press(60)).toBe("hit");
			expect(engine.getTiming()).toEqual({ onTime: 0, early: 1, late: 0 });
			expect(engine.getStepTimings()).toEqual(["early"]);
			expect(engine.getSnapshot()).toMatchObject({
				notice: "A little early",
				noticeTone: "info",
				hits: 1,
			});
		});
	});

	test("records a late hit within the tolerance window", () => {
		withEngineAt(0.2, (engine) => {
			expect(engine.press(60)).toBe("hit");
			expect(engine.getTiming()).toEqual({ onTime: 0, early: 0, late: 1 });
			expect(engine.getStepTimings()).toEqual(["late"]);
			expect(engine.getSnapshot()).toMatchObject({
				notice: "A little late",
				noticeTone: "warn",
				hits: 1,
			});
		});
	});
});
