import type { HandMode } from "./pieces";

export type SharedSelection = {
	readonly pieceId: string;
	readonly rangeKey: string;
	readonly hand: HandMode;
};

const isHand = (value: string): value is HandMode =>
	value === "both" || value === "left" || value === "right";

export const readSharedSelection = (): SharedSelection | null => {
	if (typeof window === "undefined") return null;
	const raw = window.location.hash.replace(/^#/, "");
	if (!raw) return null;
	const parts = raw.split("/");
	if (parts.length !== 3) return null;
	try {
		const pieceId = decodeURIComponent(parts[0] ?? "");
		const rangeKey = decodeURIComponent(parts[1] ?? "");
		const hand = decodeURIComponent(parts[2] ?? "");
		if (!pieceId || !rangeKey || !isHand(hand)) return null;
		return { pieceId, rangeKey, hand };
	} catch {
		return null;
	}
};

export const selectionHash = (
	pieceId: string,
	rangeKey: string,
	hand: HandMode,
): string =>
	`#${encodeURIComponent(pieceId)}/${encodeURIComponent(rangeKey)}/${hand}`;

export const selectionUrl = (
	pieceId: string,
	rangeKey: string,
	hand: HandMode,
): string => {
	const base =
		typeof window === "undefined"
			? ""
			: `${window.location.origin}${window.location.pathname}`;
	return `${base}${selectionHash(pieceId, rangeKey, hand)}`;
};
