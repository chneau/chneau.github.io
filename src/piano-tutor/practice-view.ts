import type { PhraseRange, PracticeStep } from "./pieces";
import type { PracticeSnapshot } from "./practice-engine";

export const captionFor = (snapshot: PracticeSnapshot): string => {
	if (snapshot.status === "idle") return "Ready";
	if (snapshot.status === "paused") return "Paused";
	if (snapshot.status === "finished") return "Done";
	if (snapshot.runKind === "demo") return "Listen";
	if (snapshot.mode === "wait") {
		return snapshot.waiting ? "Your turn" : "Get ready";
	}
	if (snapshot.mode === "follow") {
		return snapshot.waiting ? "Your turn" : "Follow me";
	}
	return "Keep time";
};

export const loopHint = (snapshot: PracticeSnapshot, speed: number): string => {
	const clean =
		snapshot.hits > 0 && snapshot.misses === 0 && snapshot.wrong === 0;
	if (clean) {
		const next = Math.min(2, Math.round(speed * 105) / 100);
		return next > speed
			? `Clean pass — next loop ${Math.round(next * 100)}%`
			: "Clean pass at full speed — looping again";
	}
	const slips = snapshot.misses + snapshot.wrong;
	return `${slips} slip${slips === 1 ? "" : "s"} — same tempo, one more go`;
};

export const hintFor = (
	snapshot: PracticeSnapshot,
	range: PhraseRange,
	restartOnWrong = false,
	loopSpeed?: number,
): string => {
	if (snapshot.status === "idle") {
		return "Press Play, then play the glowing key — on your piano (switch Microphone on under Play with), on the keys below, or by typing A–' (Z/X shifts octave). Shift+H hears the note for you.";
	}
	if (snapshot.status === "paused")
		return "Press Play, Space or Esc to carry on from here.";
	if (snapshot.status === "finished") {
		if (loopSpeed !== undefined)
			return `${loopHint(snapshot, loopSpeed)} — restarting…`;
		return `${range.label} finished. Play again or move on to the next section.`;
	}
	if (snapshot.runKind === "demo") {
		return "Watch and listen — notes turn green as they are played.";
	}
	if (snapshot.mode === "wait") {
		return snapshot.waiting
			? "Play the glowing key. The notes wait for you."
			: "Watch the next note come down — it will wait at the line.";
	}
	if (snapshot.mode === "follow") {
		if (snapshot.waiting) {
			return "The roll stopped — play the glowing key to carry on.";
		}
		return restartOnWrong
			? "Play at your own pace — a wrong note takes you back to the start."
			: "Play at your own pace: the roll moves with your notes and eases off if you pause.";
	}
	return "Follow the falling notes and play each one as it crosses the line.";
};

export const leadNoteOf = (
	step: PracticeStep | undefined,
): {
	readonly midi: number;
	readonly duration: number;
	readonly extra: number;
} | null => {
	if (!step || step.midis.length === 0) return null;
	let index = 0;
	for (let next = 1; next < step.midis.length; next++) {
		if ((step.midis[next] ?? 0) > (step.midis[index] ?? 0)) index = next;
	}
	return {
		midi: step.midis[index] ?? 0,
		duration: step.durations[index] ?? step.duration,
		extra: step.midis.length - 1,
	};
};

export const activeStepOf = (
	steps: readonly PracticeStep[],
	snapshot: PracticeSnapshot,
): PracticeStep | undefined => {
	if (snapshot.status === "finished") return undefined;
	if (snapshot.status === "idle") return steps[0];
	return steps[snapshot.stepIndex];
};
