import beginnerUrl from "./assets/wet_hands_beginner.png";
import beginnerSpots from "./assets/wet_hands_beginner_notes.json";
import classicUrl from "./assets/wet_hands_sheet_music.png";

export type SheetSpot = {
	readonly midi: number;
	readonly x: number;
	readonly y: number;
	readonly w: number;
};

export type SheetArt = {
	readonly width: number;
	readonly height: number;
	readonly beginnerUrl: string;
	readonly classicUrl: string;
	readonly spots: readonly SheetSpot[];
};

export const SHEET_ART: Readonly<Record<string, SheetArt>> = {
	"wet-hands": {
		width: 1240,
		height: 1754,
		beginnerUrl,
		classicUrl,
		spots: beginnerSpots,
	},
};
