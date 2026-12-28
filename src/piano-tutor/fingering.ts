import { type Hand, type PracticeStep, pitchClass } from "./pieces";

export type FingerHint = {
	readonly finger: number;
	readonly hand: Hand;
};

export type StepFingerHints = ReadonlyMap<number, FingerHint>;

const WHITE_OFFSET = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const;

const whiteIndex = (midi: number): number =>
	Math.floor(midi / 12) * 7 + (WHITE_OFFSET[pitchClass(midi)] ?? 0);

const clampFinger = (finger: number): number =>
	Math.max(1, Math.min(5, finger));

const fingerAt = (hand: Hand, white: number, anchor: number): number => {
	const offset = white - anchor;
	return clampFinger(hand === "right" ? offset + 1 : 5 - offset);
};

export const fingerHintsForSteps = (
	steps: readonly PracticeStep[],
): readonly StepFingerHints[] => {
	const hints: Map<number, FingerHint>[] = steps.map(() => new Map());
	for (const hand of ["left", "right"] as const) {
		const whites: number[] = [];
		for (const step of steps) {
			step.midis.forEach((midi, index) => {
				if ((step.hands[index] ?? "right") === hand) {
					whites.push(whiteIndex(midi));
				}
			});
		}
		if (whites.length === 0) continue;
		let anchor = Math.min(...whites);

		steps.forEach((step, stepIndex) => {
			const entries: { readonly midi: number; readonly white: number }[] = [];
			step.midis.forEach((midi, index) => {
				if ((step.hands[index] ?? "right") === hand) {
					entries.push({ midi, white: whiteIndex(midi) });
				}
			});
			if (entries.length === 0) return;
			entries.sort(
				(left, right) => left.white - right.white || left.midi - right.midi,
			);
			const first = entries[0];
			const last = entries[entries.length - 1];
			if (!first || !last) return;
			const minWhite = first.white;
			const maxWhite = last.white;
			const target = hints[stepIndex];
			if (!target) return;

			if (maxWhite - minWhite <= 4) {
				anchor = Math.min(minWhite, Math.max(maxWhite - 4, anchor));
				for (const entry of entries) {
					target.set(entry.midi, {
						finger: fingerAt(hand, entry.white, anchor),
						hand,
					});
				}
				return;
			}

			const count = entries.length;
			entries.forEach((entry, index) => {
				const ratio = count <= 1 ? 0 : index / (count - 1);
				const spread = Math.round(ratio * 4);
				target.set(entry.midi, {
					finger: hand === "right" ? 1 + spread : 5 - spread,
					hand,
				});
			});
			anchor = minWhite;
		});
	}
	return hints;
};
