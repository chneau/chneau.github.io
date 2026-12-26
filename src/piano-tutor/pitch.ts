export type PitchReading = {
	readonly frequency: number;
	readonly clarity: number;
	readonly level: number;
};

const MIN_FREQUENCY = 60;
const MAX_FREQUENCY = 1400;
const SILENCE_LEVEL = 0.008;
const YIN_THRESHOLD = 0.16;
const ANALYSIS_WINDOW = 1024;

export const detectPitch = (
	samples: Float32Array,
	sampleRate: number,
): PitchReading | null => {
	let sumSquares = 0;
	for (let index = 0; index < samples.length; index++) {
		const value = samples[index] ?? 0;
		sumSquares += value * value;
	}
	const level = Math.sqrt(sumSquares / Math.max(1, samples.length));
	if (level < SILENCE_LEVEL) return null;

	const windowSize = Math.min(ANALYSIS_WINDOW, Math.floor(samples.length / 2));
	const maxLag = Math.min(
		windowSize - 1,
		Math.floor(sampleRate / MIN_FREQUENCY),
	);
	const minLag = Math.max(2, Math.floor(sampleRate / MAX_FREQUENCY));
	if (maxLag <= minLag) return null;

	const difference = new Float32Array(maxLag + 1);
	for (let lag = minLag; lag <= maxLag; lag++) {
		let sum = 0;
		for (let index = 0; index < windowSize; index++) {
			const delta = (samples[index] ?? 0) - (samples[index + lag] ?? 0);
			sum += delta * delta;
		}
		difference[lag] = sum;
	}

	const normalized = new Float32Array(maxLag + 1);
	let running = 0;
	for (let lag = 1; lag <= maxLag; lag++) {
		running += difference[lag] ?? 0;
		const value = difference[lag] ?? 0;
		normalized[lag] = running > 0 ? (value * lag) / running : 1;
	}

	let bestLag = -1;
	for (let lag = minLag; lag <= maxLag; lag++) {
		const value = normalized[lag] ?? 1;
		if (value < YIN_THRESHOLD) {
			while (
				lag + 1 <= maxLag &&
				(normalized[lag + 1] ?? 1) < (normalized[lag] ?? 1)
			) {
				lag++;
			}
			bestLag = lag;
			break;
		}
	}
	if (bestLag < 0) {
		let lowest = Number.POSITIVE_INFINITY;
		for (let lag = minLag; lag <= maxLag; lag++) {
			const value = normalized[lag] ?? 1;
			if (value < lowest) {
				lowest = value;
				bestLag = lag;
			}
		}
	}
	if (bestLag < 0) return null;

	const value = normalized[bestLag] ?? 1;
	const before = bestLag > 1 ? (normalized[bestLag - 1] ?? value) : value;
	const after = bestLag < maxLag ? (normalized[bestLag + 1] ?? value) : value;
	const denominator = before - 2 * value + after;
	const shift =
		denominator === 0
			? 0
			: Math.max(-1, Math.min(1, (0.5 * (before - after)) / denominator));
	const lag = bestLag + shift;
	const frequency = sampleRate / lag;
	if (frequency < MIN_FREQUENCY || frequency > MAX_FREQUENCY) return null;

	return {
		frequency,
		clarity: Math.max(0, 1 - value),
		level,
	};
};
