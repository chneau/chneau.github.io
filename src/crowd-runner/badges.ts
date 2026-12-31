import { useCallback, useEffect, useRef, useState } from "react";
import { usePersistentState } from "../shared/hooks/usePersistentState";

export type BadgeId =
	| "first-blood"
	| "crowd-50"
	| "combo-25"
	| "overdrive"
	| "stage-5"
	| "brute-hunter";

type BadgeDef = {
	id: BadgeId;
	label: string;
	description: string;
};

export type BadgeUnlocked = Record<BadgeId, boolean>;

const BADGE_STORAGE_KEY = "crowd-runner:badges";

const FIRST_BLOOD: BadgeDef = {
	id: "first-blood",
	label: "First Blood",
	description: "Clear Stage 1",
};

const CROWD_50: BadgeDef = {
	id: "crowd-50",
	label: "Crowd 50",
	description: "Reach 50 squad",
};

const COMBO_25: BadgeDef = {
	id: "combo-25",
	label: "Combo 25",
	description: "Reach a 25 combo",
};

const OVERDRIVE: BadgeDef = {
	id: "overdrive",
	label: "Overdrive",
	description: "Trigger Overdrive",
};

const STAGE_5: BadgeDef = {
	id: "stage-5",
	label: "Stage 5",
	description: "Reach Stage 5",
};

const BRUTE_HUNTER: BadgeDef = {
	id: "brute-hunter",
	label: "Brute Hunter",
	description: "Defeat a Brute",
};

export const BADGES: readonly BadgeDef[] = [
	FIRST_BLOOD,
	CROWD_50,
	COMBO_25,
	OVERDRIVE,
	STAGE_5,
	BRUTE_HUNTER,
];

const BADGE_BY_ID: Record<BadgeId, BadgeDef> = {
	"first-blood": FIRST_BLOOD,
	"crowd-50": CROWD_50,
	"combo-25": COMBO_25,
	overdrive: OVERDRIVE,
	"stage-5": STAGE_5,
	"brute-hunter": BRUTE_HUNTER,
};

const EMPTY_BADGES: BadgeUnlocked = {
	"first-blood": false,
	"crowd-50": false,
	"combo-25": false,
	overdrive: false,
	"stage-5": false,
	"brute-hunter": false,
};

const emptyBadges = (): BadgeUnlocked => ({ ...EMPTY_BADGES });

const parseBadges = (raw: string): BadgeUnlocked => {
	const parsed: unknown = JSON.parse(raw);
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return emptyBadges();
	}
	const record = parsed as Record<string, unknown>;
	const next: BadgeUnlocked = emptyBadges();
	for (const badge of BADGES) {
		next[badge.id] = record[badge.id] === true;
	}
	return next;
};

const BADGE_OPTIONS = { deserialize: parseBadges };

const useBadges = () =>
	usePersistentState<BadgeUnlocked>(
		BADGE_STORAGE_KEY,
		EMPTY_BADGES,
		BADGE_OPTIONS,
	);

export const unlockedBadgeCount = (unlocked: BadgeUnlocked): number =>
	BADGES.reduce((count, badge) => count + (unlocked[badge.id] ? 1 : 0), 0);

const unlockBadge = (unlocked: BadgeUnlocked, badge: BadgeId): BadgeUnlocked =>
	unlocked[badge] ? unlocked : { ...unlocked, [badge]: true };

export const badgeAriaLabel = (badge: BadgeDef, unlocked: boolean): string =>
	`${badge.label} badge: ${unlocked ? "unlocked" : "locked"} — ${badge.description}`;

type BadgeToast = {
	id: number;
	label: string;
};

export const useBadgeProgress = () => {
	const [unlocked, setUnlocked] = useBadges();
	const [toast, setToast] = useState<BadgeToast | null>(null);
	const unlockedRef = useRef<BadgeUnlocked>(unlocked);
	const queueRef = useRef<string[]>([]);
	const timerRef = useRef<number | null>(null);
	const idRef = useRef(0);

	const showNextToast: () => void = useCallback(() => {
		const nextLabel = queueRef.current.shift();
		if (!nextLabel) {
			timerRef.current = null;
			return;
		}
		idRef.current += 1;
		setToast({ id: idRef.current, label: nextLabel });
		timerRef.current = window.setTimeout(() => {
			setToast(null);
			showNextToast();
		}, 2100);
	}, []);

	const enqueueToast = useCallback(
		(label: string) => {
			queueRef.current.push(label);
			if (timerRef.current === null) showNextToast();
		},
		[showNextToast],
	);

	const unlock = useCallback(
		(id: BadgeId): boolean => {
			if (unlockedRef.current[id]) return false;
			const next = unlockBadge(unlockedRef.current, id);
			unlockedRef.current = next;
			setUnlocked(next);
			enqueueToast(BADGE_BY_ID[id].label);
			return true;
		},
		[enqueueToast, setUnlocked],
	);

	const reset = useCallback(() => {
		const cleared = emptyBadges();
		unlockedRef.current = cleared;
		setUnlocked(cleared);
		if (timerRef.current !== null) {
			window.clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		queueRef.current = [];
		idRef.current = 0;
		setToast(null);
	}, [setUnlocked]);

	useEffect(() => {
		unlockedRef.current = unlocked;
	}, [unlocked]);

	useEffect(
		() => () => {
			if (timerRef.current !== null) {
				window.clearTimeout(timerRef.current);
				timerRef.current = null;
			}
			queueRef.current = [];
		},
		[],
	);

	return { unlocked, toast, unlock, reset };
};
