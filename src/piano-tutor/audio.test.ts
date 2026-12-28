import { describe, expect, test } from "bun:test";
import {
	MAX_SAFE_CHORD_VOICES,
	PIANO_DETUNE_GAIN,
	PIANO_HAMMER_GAIN,
	PIANO_HARMONICS,
	PIANO_MASTER_GAIN,
	PIANO_SOFT_PEAK,
	PIANO_VOICE_PEAK,
	pianoChordPeak,
	pianoVoiceProfile,
} from "./audio";

describe("piano harmonics", () => {
	test("balances a dominant fundamental with soft declining partials", () => {
		expect(PIANO_HARMONICS.length).toBeGreaterThanOrEqual(8);
		const sum = PIANO_HARMONICS.reduce((total, level) => total + level, 0);
		expect(sum).toBeCloseTo(1, 10);
		const fundamental = PIANO_HARMONICS[0] ?? 0;
		const second = PIANO_HARMONICS[1] ?? 0;
		expect(fundamental).toBeGreaterThan(second);
		expect(second).toBeGreaterThan(0);
		expect(second).toBeLessThan(fundamental * 0.6);
		for (let index = 1; index < PIANO_HARMONICS.length; index += 1) {
			const current = PIANO_HARMONICS[index] ?? 0;
			const previous = PIANO_HARMONICS[index - 1] ?? 0;
			expect(current).toBeGreaterThan(0);
			expect(current).toBeLessThan(previous);
		}
	});
});

describe("pianoVoiceProfile", () => {
	test("builds an ordered hammer attack, decay, sustain and release", () => {
		const profile = pianoVoiceProfile(69, 1);
		expect(profile.frequency).toBeCloseTo(440, 6);
		expect(profile.peak).toBe(PIANO_VOICE_PEAK);
		expect(profile.attack).toBeGreaterThan(0);
		expect(profile.attack).toBeLessThan(0.01);
		expect(profile.decayEnd).toBeGreaterThan(profile.attack);
		expect(profile.releaseStart).toBeGreaterThan(profile.decayEnd);
		expect(profile.releaseStart).toBeLessThan(profile.total);
		expect(profile.sustainLevel).toBeGreaterThan(0);
		expect(profile.sustainLevel).toBeLessThan(1);
		expect(profile.detuneGain).toBe(PIANO_DETUNE_GAIN);
		expect(profile.hammerGain).toBe(PIANO_HAMMER_GAIN);
		expect(profile.hammerDuration).toBeGreaterThan(0);
		expect(profile.filterWarm).toBeLessThan(profile.filterStart);
		expect(profile.filterQ).toBeGreaterThan(0);
	});

	test("soft notes are quieter, softer-attacking and shorter on the hammer", () => {
		const normal = pianoVoiceProfile(60, 1);
		const soft = pianoVoiceProfile(60, 1, true);
		expect(soft.peak).toBe(PIANO_SOFT_PEAK);
		expect(soft.peak).toBeLessThan(normal.peak);
		expect(soft.attack).toBeGreaterThan(normal.attack);
		expect(soft.hammerGain).toBeLessThan(normal.hammerGain);
		expect(soft.detuneCents).toBeLessThan(normal.detuneCents);
	});

	test("clamps note duration and filter ranges for extreme pitches", () => {
		const shortest = pianoVoiceProfile(60, 0.01);
		const invalid = pianoVoiceProfile(60, Number.NaN);
		const longest = pianoVoiceProfile(60, 10);
		expect(shortest.total).toBeCloseTo(1.18, 6);
		expect(invalid.total).toBeCloseTo(1.18, 6);
		expect(longest.total).toBeCloseTo(6, 6);
		expect(shortest.releaseStart).toBeLessThan(shortest.total);
		expect(longest.releaseStart).toBeLessThan(longest.total);

		const low = pianoVoiceProfile(21, 1);
		expect(low.filterStart).toBe(1200);
		expect(low.filterWarm).toBe(720);
		const high = pianoVoiceProfile(108, 1);
		expect(high.filterStart).toBe(7600);
		expect(high.filterWarm).toBe(3600);
		expect(high.hammerFrequency).toBeLessThanOrEqual(4200);
		expect(low.hammerFrequency).toBeGreaterThanOrEqual(900);
	});
});

describe("piano gain staging", () => {
	test("keeps a full seven-note chord under unity before the limiter", () => {
		expect(MAX_SAFE_CHORD_VOICES).toBeGreaterThanOrEqual(7);
		const normal = pianoChordPeak(MAX_SAFE_CHORD_VOICES);
		const soft = pianoChordPeak(MAX_SAFE_CHORD_VOICES, true);
		expect(normal).toBeGreaterThan(0);
		expect(normal).toBeLessThanOrEqual(1);
		expect(soft).toBeLessThan(normal);
		expect(pianoChordPeak(1)).toBeCloseTo(
			(PIANO_VOICE_PEAK * (1 + PIANO_DETUNE_GAIN) + PIANO_HAMMER_GAIN) *
				PIANO_MASTER_GAIN,
			10,
		);
		expect(pianoChordPeak(0)).toBe(0);
		expect(pianoChordPeak(-3)).toBe(0);
		expect(pianoChordPeak(Number.NaN)).toBe(0);
	});
});
