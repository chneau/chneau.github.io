export type MicCalibration = {
	readonly noiseLevel: number;
	readonly gateLevel: number;
	readonly verifiedAt: number;
};

export const MIC_CALIBRATION_KEY = "piano-tutor:mic-calibration";
export const DEFAULT_GATE_LEVEL = 0.008;

export const ambientGate = (noiseLevel: number): number =>
	Math.max(0.008, Math.min(0.08, noiseLevel * 3 + 0.004));

export const calibrateFromNoise = (noiseLevel: number): MicCalibration => ({
	noiseLevel,
	gateLevel: ambientGate(noiseLevel),
	verifiedAt: Date.now(),
});

export const noiseVerdict = (
	noiseLevel: number,
): { readonly tone: "good" | "ok" | "bad"; readonly text: string } => {
	if (noiseLevel < 0.008) {
		return {
			tone: "good",
			text: "Quiet room — the microphone hears you clearly.",
		};
	}
	if (noiseLevel < 0.025) {
		return {
			tone: "ok",
			text: "Some background noise — keep it quiet while you play.",
		};
	}
	return {
		tone: "bad",
		text: "Noisy room — move the microphone closer to the piano and try again.",
	};
};

export const loadMicCalibration = (): MicCalibration | null => {
	if (typeof localStorage === "undefined") return null;
	try {
		const raw = localStorage.getItem(MIC_CALIBRATION_KEY);
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (typeof parsed !== "object" || parsed === null) return null;
		const value = parsed as Record<string, unknown>;
		if (
			typeof value.noiseLevel !== "number" ||
			typeof value.gateLevel !== "number" ||
			typeof value.verifiedAt !== "number"
		) {
			return null;
		}
		return {
			noiseLevel: value.noiseLevel,
			gateLevel: value.gateLevel,
			verifiedAt: value.verifiedAt,
		};
	} catch {
		return null;
	}
};

export const saveMicCalibration = (calibration: MicCalibration): void => {
	try {
		localStorage.setItem(MIC_CALIBRATION_KEY, JSON.stringify(calibration));
	} catch {
		// storage can be unavailable (private mode); calibration still applies to this session
	}
};
