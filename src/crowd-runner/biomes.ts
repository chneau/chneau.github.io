type StageBiome = {
	name: string;
	sky: string;
	fog: string;
	fogNear: number;
	fogFar: number;
	grass: string;
	road: string;
	curb: string;
	dash: string;
	post: string;
	trees: readonly string[];
	sun: string;
	hemiSky: string;
	hemiGround: string;
	accent: string;
};

const MEADOW_BIOME: StageBiome = {
	name: "Sunny Meadow",
	sky: "#7fd4ff",
	fog: "#a4e4ff",
	fogNear: 78,
	fogFar: 142,
	grass: "#74d468",
	road: "#c9ddf0",
	curb: "#f8fbff",
	dash: "#ffffff",
	post: "#1c2c4a",
	trees: ["#2f9e5f", "#3cb56f", "#278a54"],
	sun: "#fff4d8",
	hemiSky: "#ffffff",
	hemiGround: "#6a9a68",
	accent: "#3cb56f",
};

const BIOMES: readonly StageBiome[] = [
	MEADOW_BIOME,
	{
		name: "Canyon Sunset",
		sky: "#ff9e6d",
		fog: "#ffc48f",
		fogNear: 76,
		fogFar: 142,
		grass: "#d98a4f",
		road: "#e8bf93",
		curb: "#fff1d6",
		dash: "#fff8e7",
		post: "#5a2a1f",
		trees: ["#a65e2e", "#c9793c", "#7e4524"],
		sun: "#ffd9a8",
		hemiSky: "#ffe3c4",
		hemiGround: "#9c5a35",
		accent: "#ff9e6d",
	},
	{
		name: "Arctic Glaze",
		sky: "#bfe9ff",
		fog: "#e3f7ff",
		fogNear: 82,
		fogFar: 146,
		grass: "#e3f2fb",
		road: "#b9dff2",
		curb: "#ffffff",
		dash: "#3b82c4",
		post: "#1e3a5f",
		trees: ["#4fb3c9", "#7fd6e6", "#2e8ba8"],
		sun: "#ffffff",
		hemiSky: "#f2fbff",
		hemiGround: "#b7dff5",
		accent: "#5fd4f0",
	},
	{
		name: "Neon Dusk",
		sky: "#1b1040",
		fog: "#3b1d6e",
		fogNear: 78,
		fogFar: 144,
		grass: "#24164f",
		road: "#433790",
		curb: "#ff5fe0",
		dash: "#64f6ff",
		post: "#ff4fd8",
		trees: ["#7a3cff", "#ff4fd8", "#2de2e6"],
		sun: "#ff9bf0",
		hemiSky: "#b388ff",
		hemiGround: "#3a1e66",
		accent: "#b06bff",
	},
	{
		name: "Volcanic Ridge",
		sky: "#421718",
		fog: "#8c3b2a",
		fogNear: 74,
		fogFar: 140,
		grass: "#3b2b2b",
		road: "#6b463a",
		curb: "#ff7a3d",
		dash: "#ffd166",
		post: "#2a1414",
		trees: ["#ff5a2a", "#ff8a3d", "#c73b1e"],
		sun: "#ff9a5c",
		hemiSky: "#ffb38a",
		hemiGround: "#4a1f1a",
		accent: "#ff6a3d",
	},
];

export const biomeForStage = (stage: number): StageBiome => {
	const safeStage = Number.isFinite(stage) ? Math.floor(stage) : 1;
	return BIOMES[(Math.max(1, safeStage) - 1) % BIOMES.length] ?? MEADOW_BIOME;
};
