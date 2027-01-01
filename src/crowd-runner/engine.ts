import * as THREE from "three";
import { prefersReducedMotion } from "../shared";
import { createSfx } from "./audio";
import type { BadgeId } from "./badges";
import { biomeForStage } from "./biomes";
import {
	META_BASE_DAMAGE,
	META_BASE_FIRE_RATE,
	META_BASE_SQUAD,
	META_DAMAGE_STEP,
	META_FIRE_RATE_STEP,
	META_SQUAD_STEP,
	type MetaUpgradeLevels,
	metaStartDamage,
	metaStartFireRate,
	metaStartSquad,
} from "./meta";
import type { RunPerkId } from "./perks";
import { DEFAULT_SKILL_BONUSES, type SkillBonuses } from "./skill-tree";
import {
	type CrowdRunnerHandle,
	type CrowdRunnerOptions,
	type GamePhase,
	MAGNET_DURATION,
	OVERDRIVE_DURATION,
	RAPID_FIRE_DURATION,
	SHIELD_DURATION,
	type StageResult,
	WEAPON_TIER_NAMES,
	type WeaponTier,
} from "./types";

const PLAYER_LIMIT = 2.55;
const PLAYER_Z = 0;
const SQUAD_COLS = 8;
const SQUAD_CAP = 160;
const SQUAD_GAP_X = 0.34;
const SQUAD_GAP_Z = 0.32;
const SQUAD_FRONT_Z = PLAYER_Z - 1.0;
const BULLET_CAP = 8192;
const BULLET_SPEED = 58;
const BULLET_MIN_Z = -96;
const ENEMY_CAP = 180;
const PARTICLE_CAP = 520;
const PICKUP_CAP = 48;
const POPUP_CAP = 18;
const MUZZLE_CAP = 12;
const POWERUP_DROP_BARREL_CHANCE = 0.14;
const POWERUP_DROP_CORE_CHANCE = 0.42;
const POWERUP_DROP_BRUTE_CHANCE = 0.3;
const PICKUP_HOMING_RADIUS = 2.6;
const MAGNET_PICKUP_RADIUS = 7;
const RAPID_FIRE_MULT = 1.5;
const COMBO_WINDOW = 2.8;
const COMBO_STEP = 5;
const COMBO_MAX = 9;
const OVERDRIVE_FIRE_MULT = 1.6;
const OVERDRIVE_DAMAGE_MULT = 1.15;
const BOSS_HP_STAGE_CAP = 12;
const HAZARD_DAMAGE_CAP = 8;
const TWIN_POINTS = 4;
const TRIPLE_POINTS = 9;
const HEAVY_POINTS = 16;
const BASE_FOV = 56;
const MIN_FIT_ASPECT = 1.2;
const MAX_PORTRAIT_FOV = 78;
const OVERDRIVE_FOV_KICK = 5;
const RAPID_FOV_KICK = 2.5;
const MAX_FOV_KICK = 7;
const MAX_SHAKE = 1.2;
const BOSS_FINALE_SHAKE = 1.2;
const CAMERA_BASE_Y = 8.8;
const CAMERA_BASE_Z = 13.2;
const SQUAD_ZOOM_START = 40;
const SQUAD_ZOOM_RANGE = 120;
const SQUAD_ZOOM_Y = 0.8;
const SQUAD_ZOOM_Z = 2.2;
const HAZARD_CAP = 8;
const SLAM_LANE_WIDTH = 1.8;
const SLAM_LANE_LENGTH = 90;
const SLAM_TELEGRAPH_DURATION = 1.15;
const SLAM_FLASH_DURATION = 0.28;
const SLAM_HIT_HALF_WIDTH = SLAM_LANE_WIDTH / 2 + 0.05;
const SHOCKWAVE_DURATION = 0.45;
const FINALE_DURATION = 0.55;
const FINALE_TIME_SCALE = 0.35;
const BOSS_COIN_SHOWER_COUNT = 14;
const MIN_FIRE_RATE = 1;
const MAX_FIRE_RATE = 12;
const MIN_DAMAGE = 0.5;
const MAX_DAMAGE = 8;
const SPAWN_Z = -78;
const DESPAWN_Z = 9;
const GATE_X = 1.9;
const GATE_HALF_WIDTH = 0.95;
const GATE_PASS_RANGE = 1.25;
const BOSS_TARGET_Z = PLAYER_Z - 3.4;
const DASH_COUNT = 30;
const DASH_SPAN = 96;
const CHEVRON_COUNT = 16;
const CHEVRON_SPAN = 96;
const TREE_COUNT = 40;
const TREE_SPAN = 100;
const SCENERY_WRAP_Z = 8;
const MOTE_COUNT = 90;
const MOTE_SPAN = 84;
const MOTE_OPACITY = 0.42;
const MOTE_REDUCED_OPACITY = 0.14;
const LIGHT_SHAFT_OPACITY = 0.055;
const LIGHT_SHAFT_REDUCED_OPACITY = 0.035;
const BULLET_WIDTH_SCALES: readonly number[] = [0.92, 1.06, 1.22, 1.08];
const BULLET_LENGTH_SCALES: readonly number[] = [0.9, 1.08, 1.26, 1.72];
const HORIZON_PEAK_COUNT = 50;
const HORIZON_MONOLITH_COUNT = 12;

type GateKind = "squad" | "fire" | "damage" | "bonus";
type PowerupKind = "shield" | "rapid" | "magnet";
type PickupKind =
	| "squad"
	| "fire"
	| "damage"
	| "coins"
	| "weapon"
	| PowerupKind;
type EnemyKind = "runner" | "scout" | "brute" | "swarmer" | "bomber";
type MatrixBuffer = { [index: number]: number };

type Enemy = {
	x: number;
	z: number;
	hp: number;
	speed: number;
	damage: number;
	scale: number;
	flash: number;
	knockback: number;
	kind: EnemyKind;
	radius: number;
};

type Label = {
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	texture: THREE.CanvasTexture;
	material: THREE.SpriteMaterial;
	sprite: THREE.Sprite;
};

type Gate = {
	kind: GateKind;
	value: number;
	max: number;
	step: number;
	x: number;
	z: number;
	resolved: boolean;
	flash: number;
	dirty: boolean;
	labelTimer: number;
	displayed: string;
	comboCharge: number;
	maxed: boolean;
	group: THREE.Group;
	panelMaterial: THREE.MeshStandardMaterial;
	trimMaterial: THREE.MeshStandardMaterial;
	fieldMaterial: THREE.MeshBasicMaterial;
	label: Label;
};

type Barrel = {
	x: number;
	z: number;
	hp: number;
	maxHp: number;
	flash: number;
	displayedHp: number;
	special: boolean;
	group: THREE.Group;
	beacon: THREE.Mesh | null;
	label: Label;
};

type Pickup = {
	x: number;
	z: number;
	kind: PickupKind;
	amount: number;
	age: number;
	vx: number;
	vz: number;
	burst: number;
	phase: number;
};

type Popup = {
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	texture: THREE.CanvasTexture;
	material: THREE.SpriteMaterial;
	sprite: THREE.Sprite;
	active: boolean;
	life: number;
	maxLife: number;
	baseScale: number;
	vy: number;
};

type MuzzleFlash = {
	material: THREE.SpriteMaterial;
	sprite: THREE.Sprite;
	active: boolean;
	life: number;
	maxLife: number;
	baseScale: number;
};

type Boss = {
	active: boolean;
	x: number;
	z: number;
	hp: number;
	maxHp: number;
	speed: number;
	flash: number;
	attackTimer: number;
	minionTimer: number;
	slamTimer: number;
	enraged: boolean;
	group: THREE.Group;
	bodyMaterial: THREE.MeshStandardMaterial;
};

type Hazard = {
	active: boolean;
	x: number;
	z: number;
	centerX: number;
	amplitude: number;
	slideSpeed: number;
	phase: number;
	hit: boolean;
	saw: boolean;
};

type SoldierPalette = {
	armor: string;
	armorEmissive: string;
	armorEmissiveIntensity: number;
	trim: string;
	trimEmissive: string;
	trimEmissiveIntensity: number;
	visor: string;
	weapon: string;
};

type BoxPart = {
	w: number;
	h: number;
	d: number;
	x: number;
	y: number;
	z: number;
	rx?: number;
	ry?: number;
	rz?: number;
};

type GeoPart = {
	geometry: THREE.BufferGeometry;
	x: number;
	y: number;
	z: number;
	rx?: number;
	ry?: number;
	rz?: number;
};

const SQUAD_EVOLVE_DURATION = 0.55;
const ACCENT_GOLD = "#ffd166";
const ACCENT_FLAME = "#ffb347";
const ACCENT_WARM = "#ffe27a";
const ACCENT_AMBER = "#ffb000";
const ACCENT_GREEN = "#39e08a";
const PURE_WHITE = "#ffffff";

const SOLDIER_PALETTES: readonly [
	SoldierPalette,
	SoldierPalette,
	SoldierPalette,
	SoldierPalette,
] = [
	{
		armor: "#5aa7ff",
		armorEmissive: "#143a8a",
		armorEmissiveIntensity: 0.35,
		trim: "#d7e6ff",
		trimEmissive: "#1a2f55",
		trimEmissiveIntensity: 0.25,
		visor: "#7fe3ff",
		weapon: "#31415f",
	},
	{
		armor: "#3d7cff",
		armorEmissive: "#12308f",
		armorEmissiveIntensity: 0.4,
		trim: "#bfe0ff",
		trimEmissive: "#1c3f6e",
		trimEmissiveIntensity: 0.3,
		visor: "#b5f7ff",
		weapon: "#2c3a55",
	},
	{
		armor: "#3a3fd0",
		armorEmissive: "#141273",
		armorEmissiveIntensity: 0.45,
		trim: "#1fd1c1",
		trimEmissive: "#075f5c",
		trimEmissiveIntensity: 0.35,
		visor: "#8ffcff",
		weapon: "#232c4b",
	},
	{
		armor: "#272a78",
		armorEmissive: "#16114f",
		armorEmissiveIntensity: 0.5,
		trim: ACCENT_GOLD,
		trimEmissive: "#8a5a00",
		trimEmissiveIntensity: 0.6,
		visor: ACCENT_WARM,
		weapon: "#1a1c3a",
	},
];

const mergeGeoParts = (parts: readonly GeoPart[]): THREE.BufferGeometry => {
	const positions: number[] = [];
	const normals: number[] = [];
	const matrix = new THREE.Matrix4();
	const euler = new THREE.Euler();
	for (const part of parts) {
		euler.set(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0);
		matrix.makeRotationFromEuler(euler);
		matrix.setPosition(part.x, part.y, part.z);
		part.geometry.applyMatrix4(matrix);
		const source = part.geometry.index
			? part.geometry.toNonIndexed()
			: part.geometry;
		const pos = source.getAttribute("position");
		const normal = source.getAttribute("normal");
		for (let i = 0; i < pos.count; i += 1) {
			positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
			normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
		}
		part.geometry.dispose();
		if (source !== part.geometry) source.dispose();
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
	return geometry;
};

const boxGeometry = (parts: readonly BoxPart[]): THREE.BufferGeometry =>
	mergeGeoParts(
		parts.map((part) => ({
			geometry: new THREE.BoxGeometry(part.w, part.h, part.d),
			x: part.x,
			y: part.y,
			z: part.z,
			rx: part.rx,
			ry: part.ry,
			rz: part.rz,
		})),
	);

const OTHER_REWARDS: readonly PickupKind[] = [
	"squad",
	"fire",
	"damage",
	"coins",
];
const POWERUP_KINDS: readonly PowerupKind[] = ["shield", "rapid", "magnet"];
const GATE_KINDS: readonly GateKind[] = ["squad", "fire", "damage"];
const RISKY_PAIR_CHANCE = 0.42;
const BOSS_BASE_EMISSIVE = new THREE.Color("#3a0714");
const BOSS_PHASE_TWO_EMISSIVE = new THREE.Color("#ff4b2e");
const BOSS_HIT_FLASH_EMISSIVE = new THREE.Color(PURE_WHITE);
const BOSS_BASE_CORE = new THREE.Color(ACCENT_GOLD);
const BOSS_PHASE_TWO_CORE = new THREE.Color("#ff5c3c");
const SLAM_WARN_FILL = new THREE.Color("#ff5a36");
const SLAM_WARN_EDGE = new THREE.Color(ACCENT_GOLD);
const SLAM_WARN_LEAD = new THREE.Color("#fff3b0");
const ENEMY_FLASH_COLOR = new THREE.Color("#fff3c4");
const RUNNER_ARMOR_EMISSIVE = new THREE.Color(0x3a0810);
const RUNNER_TRIM_EMISSIVE = new THREE.Color(0x1c0508);
const SCOUT_ARMOR_EMISSIVE = new THREE.Color(0x6b3f00);
const SCOUT_TRIM_EMISSIVE = new THREE.Color(0x241505);
const SCOUT_HORN_EMISSIVE = new THREE.Color(0xb86b00);
const BRUTE_ARMOR_EMISSIVE = new THREE.Color(0x240b19);
const BRUTE_TRIM_EMISSIVE = new THREE.Color(0x14121c);
const BRUTE_CREST_EMISSIVE = new THREE.Color(0x5b0b1a);
const SWARMER_ARMOR_EMISSIVE = new THREE.Color(0x0a3a2c);
const SWARMER_ACCENT_BASE = new THREE.Color(0x8dffcf);
const BOMBER_ARMOR_EMISSIVE = new THREE.Color(0x7a1f38);
const BOMBER_CORE_BASE = new THREE.Color(ACCENT_AMBER);
const BOMBER_CORE_PEAK = new THREE.Color("#ff4fd8");
const BOMBER_BAND_BASE = new THREE.Color("#ff4fd8");
const BOMBER_BAND_PEAK = new THREE.Color(ACCENT_GOLD);
const MULTI_KILL_WINDOW = 1.5;
const HORDE_FOV_KICK = 2.2;
const SHIELD_CYAN = "#35e6ff";
const DANGER_RED = "#ff5c6c";
const ACCENT_ORANGE = "#ff9f43";
const RAPID_LIME = "#b6ff4a";
const MAGNET_VIOLET = "#c084fc";
const CURB_EMISSIVE_RAPID = new THREE.Color("#9bff6a");
const CURB_EMISSIVE_MAGNET = new THREE.Color("#b366ff");
const CURB_EMISSIVE_SHIELD = new THREE.Color(SHIELD_CYAN);
const CURB_EMISSIVE_OVERDRIVE = new THREE.Color(ACCENT_AMBER);
const CURB_EMISSIVE_OFF = new THREE.Color("#000000");
const LANE_OVERDRIVE_TINT = new THREE.Color(ACCENT_GOLD);
const ENEMY_KNOCKBACK_IMPULSE = 2.2;
const ENEMY_KNOCKBACK_MAX = 3.6;
const ENEMY_KNOCKBACK_DECAY = 8;
const ENEMY_KNOCKBACK_MIN_Z = SPAWN_Z - 12;

const clamp = (value: number, min: number, max: number): number =>
	Math.max(min, Math.min(max, value));

const bossTimeForStage = (stageNumber: number): number =>
	30 + Math.min(stageNumber, 6) * 2;

const displayPixelRatio = (): number => {
	const ratio = window.devicePixelRatio;
	if (!Number.isFinite(ratio) || ratio <= 0) return 1;
	return Math.max(1, Math.min(ratio, 2));
};

const cameraFovForAspect = (aspect: number): number => {
	if (!Number.isFinite(aspect) || aspect <= 0) return BASE_FOV;
	if (aspect >= MIN_FIT_ASPECT) return BASE_FOV;
	const targetTan = Math.tan((BASE_FOV * Math.PI) / 360) * MIN_FIT_ASPECT;
	return Math.min(
		MAX_PORTRAIT_FOV,
		(Math.atan(targetTan / aspect) * 360) / Math.PI,
	);
};

const writeInstanceTransform = (
	buffer: MatrixBuffer,
	index: number,
	x: number,
	y: number,
	z: number,
	scale: number,
	spin: number,
) => {
	const offset = index * 16;
	const cos = Math.cos(spin) * scale;
	const sin = Math.sin(spin) * scale;
	buffer[offset] = cos;
	buffer[offset + 1] = 0;
	buffer[offset + 2] = -sin;
	buffer[offset + 3] = 0;
	buffer[offset + 4] = 0;
	buffer[offset + 5] = scale;
	buffer[offset + 6] = 0;
	buffer[offset + 7] = 0;
	buffer[offset + 8] = sin;
	buffer[offset + 9] = 0;
	buffer[offset + 10] = cos;
	buffer[offset + 11] = 0;
	buffer[offset + 12] = x;
	buffer[offset + 13] = y;
	buffer[offset + 14] = z;
	buffer[offset + 15] = 1;
};

const syncInstanceLayers = (
	layers: readonly THREE.InstancedMesh[],
	count: number,
) => {
	for (let i = 0; i < layers.length; i += 1) {
		const layer = layers[i];
		if (!layer) continue;
		layer.count = count;
		if (count > 0) layer.instanceMatrix.needsUpdate = true;
	}
};

const writeLayeredTransform = (
	buffers: readonly MatrixBuffer[],
	index: number,
	x: number,
	y: number,
	z: number,
	scale: number,
	spin: number,
	impulse = 0,
	lean = 0,
	tilt = 0,
) => {
	const offset = index * 16;
	const horizontal = scale * (1 - impulse * 0.08);
	const vertical = scale * (1 + impulse * 0.16);
	const cos = Math.cos(spin) * horizontal;
	const sin = Math.sin(spin) * horizontal;
	const leanCos = Math.cos(lean);
	const leanSin = Math.sin(lean);
	const tiltCos = Math.cos(tilt);
	const tiltSin = Math.sin(tilt);
	for (let i = 0; i < buffers.length; i += 1) {
		const buffer = buffers[i];
		if (!buffer) continue;
		buffer[offset] = leanCos * cos;
		buffer[offset + 1] = tiltCos * leanSin * cos + tiltSin * sin;
		buffer[offset + 2] = tiltSin * leanSin * cos - tiltCos * sin;
		buffer[offset + 3] = 0;
		buffer[offset + 4] = -leanSin * vertical;
		buffer[offset + 5] = tiltCos * leanCos * vertical;
		buffer[offset + 6] = tiltSin * leanCos * vertical;
		buffer[offset + 7] = 0;
		buffer[offset + 8] = leanCos * sin;
		buffer[offset + 9] = tiltCos * leanSin * sin - tiltSin * cos;
		buffer[offset + 10] = tiltSin * leanSin * sin + tiltCos * cos;
		buffer[offset + 11] = 0;
		buffer[offset + 12] = x;
		buffer[offset + 13] = y;
		buffer[offset + 14] = z;
		buffer[offset + 15] = 1;
	}
};

export const createCrowdRunner = (
	canvas: HTMLCanvasElement,
	options: CrowdRunnerOptions,
): CrowdRunnerHandle => {
	const sfx = createSfx();
	const motionQuery =
		typeof window !== "undefined" && typeof window.matchMedia === "function"
			? window.matchMedia("(prefers-reduced-motion: reduce)")
			: null;
	let reducedMotion = motionQuery
		? motionQuery.matches
		: prefersReducedMotion();
	const onMotionPreferenceChange = () => {
		reducedMotion = motionQuery ? motionQuery.matches : prefersReducedMotion();
		if (!reducedMotion) return;
		shake = 0;
		evolveFovKick = 0;
		hitstopTimer = 0;
		bossEnragePulse = 0;
		squadRecoil = 0;
	};
	if (typeof motionQuery?.addEventListener === "function") {
		motionQuery.addEventListener("change", onMotionPreferenceChange);
	}
	const badgeChecked = new Set<BadgeId>();
	const awardBadge = (badge: BadgeId) => {
		if (badgeChecked.has(badge)) return;
		if (!options.onBadge(badge)) return;
		badgeChecked.add(badge);
		sfx.badge();
	};
	const geometries: THREE.BufferGeometry[] = [];
	const materials: THREE.Material[] = [];
	const ownedTextures: THREE.Texture[] = [];

	const makeGeometry = <T extends THREE.BufferGeometry>(geometry: T): T => {
		geometries.push(geometry);
		return geometry;
	};
	const makeMaterial = <T extends THREE.Material>(material: T): T => {
		materials.push(material);
		return material;
	};
	const makeNoiseTexture = (
		base: number,
		variance: number,
		band: number,
		seedStart: number,
		srgb: boolean,
	): THREE.CanvasTexture => {
		const canvas = document.createElement("canvas");
		canvas.width = 256;
		canvas.height = 256;
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("2D canvas context unavailable");
		const image = ctx.createImageData(256, 256);
		let seed = seedStart >>> 0;
		for (let y = 0; y < 256; y += 1) {
			const rowBand = Math.sin(y * 0.17) * band;
			for (let x = 0; x < 256; x += 1) {
				seed = (seed * 1664525 + 1013904223) >>> 0;
				const jitter = (seed / 4294967296 - 0.5) * variance;
				const value = Math.max(
					0,
					Math.min(255, Math.round(base + jitter + rowBand)),
				);
				const offset = (y * 256 + x) * 4;
				image.data[offset] = value;
				image.data[offset + 1] = value;
				image.data[offset + 2] = value;
				image.data[offset + 3] = 255;
			}
		}
		ctx.putImageData(image, 0, 0);
		const texture = new THREE.CanvasTexture(canvas);
		texture.wrapS = THREE.RepeatWrapping;
		texture.wrapT = THREE.RepeatWrapping;
		if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
		ownedTextures.push(texture);
		return texture;
	};

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		powerPreference: "high-performance",
	});
	renderer.setPixelRatio(displayPixelRatio());
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.12;

	const scene = new THREE.Scene();
	const sceneSky = new THREE.Color("#7fd4ff");
	const sceneFog = new THREE.Fog("#a4e4ff", 78, 142);
	scene.background = sceneSky;
	scene.fog = sceneFog;

	const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 240);
	camera.position.set(0, CAMERA_BASE_Y, CAMERA_BASE_Z);
	camera.lookAt(0, 0.8, -7.5);
	let squadZoom = 0;

	const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6a9a68, 1.55);
	scene.add(hemiLight);
	const sunLight = new THREE.DirectionalLight(0xfff4d8, 2.35);
	sunLight.position.set(7, 16, 8);
	scene.add(sunLight);
	const fillLight = new THREE.DirectionalLight(0x8fd0ff, 0.9);
	fillLight.position.set(-8, 6, -6);
	scene.add(fillLight);

	const envCanvas = document.createElement("canvas");
	envCanvas.width = 256;
	envCanvas.height = 128;
	const envContext = envCanvas.getContext("2d");
	if (!envContext) throw new Error("2D canvas context unavailable");
	const envTexture = new THREE.CanvasTexture(envCanvas);
	envTexture.mapping = THREE.EquirectangularReflectionMapping;
	envTexture.colorSpace = THREE.SRGBColorSpace;
	ownedTextures.push(envTexture);
	const pmremGenerator = new THREE.PMREMGenerator(renderer);
	let envTarget: THREE.WebGLRenderTarget | null = null;
	scene.environmentIntensity = 0.65;
	const updateEnvironment = (
		sky: string,
		fog: string,
		ground: string,
		dash: string,
		accent: string,
	) => {
		envContext.clearRect(0, 0, 256, 128);
		const vertical = envContext.createLinearGradient(0, 0, 0, 128);
		vertical.addColorStop(0, sky);
		vertical.addColorStop(0.4, fog);
		vertical.addColorStop(0.5, dash);
		vertical.addColorStop(0.56, accent);
		vertical.addColorStop(0.64, ground);
		vertical.addColorStop(1, ground);
		envContext.fillStyle = vertical;
		envContext.fillRect(0, 0, 256, 128);
		const glow = envContext.createRadialGradient(198, 26, 2, 198, 26, 62);
		glow.addColorStop(0, "rgba(255, 250, 235, 0.95)");
		glow.addColorStop(0.3, "rgba(255, 244, 214, 0.35)");
		glow.addColorStop(1, "rgba(255, 244, 214, 0)");
		envContext.fillStyle = glow;
		envContext.fillRect(0, 0, 256, 128);
		envTexture.needsUpdate = true;
		if (envTarget) {
			envTarget.dispose();
			envTarget = null;
		}
		envTarget = pmremGenerator.fromEquirectangular(envTexture);
		scene.environment = envTarget.texture;
	};

	const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
	const roadAlbedoTexture = makeNoiseTexture(242, 22, 5, 1337, true);
	roadAlbedoTexture.repeat.set(2.5, 26);
	roadAlbedoTexture.anisotropy = maxAnisotropy;
	const roadRoughnessTexture = makeNoiseTexture(210, 72, 10, 7331, false);
	roadRoughnessTexture.repeat.set(2.5, 26);
	roadRoughnessTexture.anisotropy = maxAnisotropy;
	const grassAlbedoTexture = makeNoiseTexture(238, 26, 7, 4201, true);
	grassAlbedoTexture.repeat.set(14, 26);
	grassAlbedoTexture.anisotropy = maxAnisotropy;
	const grassRoughnessTexture = makeNoiseTexture(222, 66, 12, 9157, false);
	grassRoughnessTexture.repeat.set(14, 26);
	grassRoughnessTexture.anisotropy = maxAnisotropy;

	const grassGeometry = makeGeometry(new THREE.PlaneGeometry(120, 220));
	const grassMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x74d468,
			map: grassAlbedoTexture,
			bumpMap: grassRoughnessTexture,
			bumpScale: 0.055,
			roughnessMap: grassRoughnessTexture,
			roughness: 1,
		}),
	);
	const grass = new THREE.Mesh(grassGeometry, grassMaterial);
	grass.rotation.x = -Math.PI / 2;
	grass.position.set(0, -0.04, -40);
	scene.add(grass);

	const roadGeometry = makeGeometry(new THREE.PlaneGeometry(8.4, 200));
	const roadMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xc9ddf0,
			map: roadAlbedoTexture,
			bumpMap: roadRoughnessTexture,
			bumpScale: 0.03,
			roughnessMap: roadRoughnessTexture,
			roughness: 0.92,
		}),
	);
	const road = new THREE.Mesh(roadGeometry, roadMaterial);
	road.rotation.x = -Math.PI / 2;
	road.position.set(0, 0, -40);
	scene.add(road);

	const curbGeometry = makeGeometry(new THREE.BoxGeometry(0.34, 0.22, 200));
	const curbMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.7 }),
	);
	const curbLeft = new THREE.Mesh(curbGeometry, curbMaterial);
	curbLeft.position.set(-4.35, 0.11, -40);
	scene.add(curbLeft);
	const curbRight = new THREE.Mesh(curbGeometry, curbMaterial);
	curbRight.position.set(4.35, 0.11, -40);
	scene.add(curbRight);

	const contactAoCanvas = document.createElement("canvas");
	contactAoCanvas.width = 64;
	contactAoCanvas.height = 4;
	const contactAoContext = contactAoCanvas.getContext("2d");
	if (!contactAoContext) throw new Error("2D canvas context unavailable");
	const contactAoGradient = contactAoContext.createLinearGradient(0, 0, 64, 0);
	contactAoGradient.addColorStop(0, "rgba(3, 8, 16, 0)");
	contactAoGradient.addColorStop(0.5, "rgba(3, 8, 16, 0.9)");
	contactAoGradient.addColorStop(1, "rgba(3, 8, 16, 0)");
	contactAoContext.fillStyle = contactAoGradient;
	contactAoContext.fillRect(0, 0, 64, 4);
	const contactAoTexture = new THREE.CanvasTexture(contactAoCanvas);
	contactAoTexture.colorSpace = THREE.SRGBColorSpace;
	ownedTextures.push(contactAoTexture);
	const contactAoMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			map: contactAoTexture,
			transparent: true,
			opacity: 0.45,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	const contactAoGeometry = makeGeometry(new THREE.PlaneGeometry(0.46, 200));
	const contactAoLeft = new THREE.Mesh(contactAoGeometry, contactAoMaterial);
	contactAoLeft.rotation.x = -Math.PI / 2;
	contactAoLeft.position.set(-4.18, 0.012, -40);
	scene.add(contactAoLeft);
	const contactAoRight = new THREE.Mesh(contactAoGeometry, contactAoMaterial);
	contactAoRight.rotation.x = -Math.PI / 2;
	contactAoRight.position.set(4.18, 0.012, -40);
	scene.add(contactAoRight);

	const moteCanvas = document.createElement("canvas");
	moteCanvas.width = 32;
	moteCanvas.height = 32;
	const moteContext = moteCanvas.getContext("2d");
	if (!moteContext) throw new Error("2D canvas context unavailable");
	const moteGradient = moteContext.createRadialGradient(16, 16, 0, 16, 16, 16);
	moteGradient.addColorStop(0, "rgba(255, 255, 255, 1)");
	moteGradient.addColorStop(0.45, "rgba(255, 255, 255, 0.65)");
	moteGradient.addColorStop(1, "rgba(255, 255, 255, 0)");
	moteContext.fillStyle = moteGradient;
	moteContext.fillRect(0, 0, 32, 32);
	const moteTexture = new THREE.CanvasTexture(moteCanvas);
	moteTexture.colorSpace = THREE.SRGBColorSpace;
	ownedTextures.push(moteTexture);
	const motePositions = new Float32Array(MOTE_COUNT * 3);
	const moteBaseX = new Float32Array(MOTE_COUNT);
	const moteBaseY = new Float32Array(MOTE_COUNT);
	const moteZ = new Float32Array(MOTE_COUNT);
	const motePhase = new Float32Array(MOTE_COUNT);
	for (let i = 0; i < MOTE_COUNT; i += 1) {
		const baseX = (Math.random() - 0.5) * 24;
		const baseY = 0.4 + Math.random() * 5.4;
		const z = SCENERY_WRAP_Z - Math.random() * MOTE_SPAN;
		const phase = Math.random() * Math.PI * 2;
		const offset = i * 3;
		moteBaseX[i] = baseX;
		moteBaseY[i] = baseY;
		moteZ[i] = z;
		motePhase[i] = phase;
		motePositions[offset] = baseX + Math.sin(phase) * 0.42;
		motePositions[offset + 1] = baseY + Math.sin(phase * 1.7) * 0.18;
		motePositions[offset + 2] = z;
	}
	const motePositionAttribute = new THREE.BufferAttribute(motePositions, 3);
	const moteGeometry = makeGeometry(new THREE.BufferGeometry());
	moteGeometry.setAttribute("position", motePositionAttribute);
	const moteMaterial = makeMaterial(
		new THREE.PointsMaterial({
			color: 0xffffff,
			map: moteTexture,
			size: 0.2,
			sizeAttenuation: true,
			transparent: true,
			opacity: reducedMotion ? MOTE_REDUCED_OPACITY : MOTE_OPACITY,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			toneMapped: false,
		}),
	);
	const motePoints = new THREE.Points(moteGeometry, moteMaterial);
	motePoints.frustumCulled = false;
	scene.add(motePoints);

	const shaftCanvas = document.createElement("canvas");
	shaftCanvas.width = 64;
	shaftCanvas.height = 128;
	const shaftContext = shaftCanvas.getContext("2d");
	if (!shaftContext) throw new Error("2D canvas context unavailable");
	const shaftHorizontal = shaftContext.createLinearGradient(0, 0, 64, 0);
	shaftHorizontal.addColorStop(0, "rgba(255, 255, 255, 0)");
	shaftHorizontal.addColorStop(0.42, "rgba(255, 255, 255, 0.55)");
	shaftHorizontal.addColorStop(0.58, "rgba(255, 255, 255, 0.55)");
	shaftHorizontal.addColorStop(1, "rgba(255, 255, 255, 0)");
	shaftContext.fillStyle = shaftHorizontal;
	shaftContext.fillRect(0, 0, 64, 128);
	const shaftVertical = shaftContext.createLinearGradient(0, 0, 0, 128);
	shaftVertical.addColorStop(0, "rgba(255, 255, 255, 0)");
	shaftVertical.addColorStop(0.18, "rgba(255, 255, 255, 0.85)");
	shaftVertical.addColorStop(0.72, "rgba(255, 255, 255, 0.55)");
	shaftVertical.addColorStop(1, "rgba(255, 255, 255, 0)");
	shaftContext.globalCompositeOperation = "destination-in";
	shaftContext.fillStyle = shaftVertical;
	shaftContext.fillRect(0, 0, 64, 128);
	const shaftTexture = new THREE.CanvasTexture(shaftCanvas);
	shaftTexture.colorSpace = THREE.SRGBColorSpace;
	ownedTextures.push(shaftTexture);
	const shaftMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			map: shaftTexture,
			transparent: true,
			opacity: reducedMotion
				? LIGHT_SHAFT_REDUCED_OPACITY
				: LIGHT_SHAFT_OPACITY,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			toneMapped: false,
			side: THREE.DoubleSide,
			fog: false,
		}),
	);
	const shaftGeometry = makeGeometry(new THREE.PlaneGeometry(1, 1));
	const shaftLeft = new THREE.Mesh(shaftGeometry, shaftMaterial);
	shaftLeft.position.set(-20, 13, -72);
	shaftLeft.scale.set(6, 26, 1);
	shaftLeft.rotation.z = 0.24;
	shaftLeft.rotation.y = 0.18;
	scene.add(shaftLeft);
	const shaftCentre = new THREE.Mesh(shaftGeometry, shaftMaterial);
	shaftCentre.position.set(-2, 14, -80);
	shaftCentre.scale.set(8, 28, 1);
	shaftCentre.rotation.z = -0.16;
	shaftCentre.rotation.y = -0.08;
	scene.add(shaftCentre);
	const shaftRight = new THREE.Mesh(shaftGeometry, shaftMaterial);
	shaftRight.position.set(22, 12, -66);
	shaftRight.scale.set(5, 22, 1);
	shaftRight.rotation.z = 0.3;
	shaftRight.rotation.y = -0.22;
	scene.add(shaftRight);

	const dummy = new THREE.Object3D();
	const tempColor = new THREE.Color();
	const victoryBiomeColor = new THREE.Color(PURE_WHITE);
	const biomeDashColor = new THREE.Color(PURE_WHITE);

	const dashGeometry = makeGeometry(new THREE.BoxGeometry(0.18, 0.04, 1.7));
	const dashMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
	);
	const dashMesh = new THREE.InstancedMesh(
		dashGeometry,
		dashMaterial,
		DASH_COUNT,
	);
	dashMesh.frustumCulled = false;
	const dashMatrixArray = dashMesh.instanceMatrix.array;
	const dashZ = new Float32Array(DASH_COUNT);
	for (let i = 0; i < DASH_COUNT; i += 1) {
		const z = -86 + i * (DASH_SPAN / DASH_COUNT);
		dashZ[i] = z;
		dummy.position.set(0, 0.03, z);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(1, 1, 1);
		dummy.updateMatrix();
		dashMesh.setMatrixAt(i, dummy.matrix);
	}
	dashMesh.instanceMatrix.needsUpdate = true;
	scene.add(dashMesh);

	const chevronGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.09, h: 0.025, d: 0.44, x: -0.14, y: 0, z: 0, ry: -0.6 },
			{ w: 0.09, h: 0.025, d: 0.44, x: 0.14, y: 0, z: 0, ry: 0.6 },
		]),
	);
	const chevronMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xffffff,
			transparent: true,
			opacity: 0.17,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	const chevronMesh = new THREE.InstancedMesh(
		chevronGeometry,
		chevronMaterial,
		CHEVRON_COUNT,
	);
	chevronMesh.frustumCulled = false;
	const chevronMatrixArray = chevronMesh.instanceMatrix.array;
	const chevronZ = new Float32Array(CHEVRON_COUNT);
	for (let i = 0; i < CHEVRON_COUNT; i += 1) {
		const lane = i % 2;
		const z = 10 - Math.floor(i / 2) * 12;
		chevronZ[i] = z;
		writeInstanceTransform(
			chevronMatrixArray,
			i,
			lane === 0 ? -2.1 : 2.1,
			0.032,
			z,
			1,
			0,
		);
	}
	chevronMesh.instanceMatrix.needsUpdate = true;
	scene.add(chevronMesh);

	const treeGeometry = makeGeometry(new THREE.ConeGeometry(0.9, 2.5, 6));
	const treeMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
	);
	const treeMesh = new THREE.InstancedMesh(
		treeGeometry,
		treeMaterial,
		TREE_COUNT,
	);
	treeMesh.frustumCulled = false;
	const treeMatrixArray = treeMesh.instanceMatrix.array;
	const treeX = new Float32Array(TREE_COUNT);
	const treeZ = new Float32Array(TREE_COUNT);
	const treeScale = new Float32Array(TREE_COUNT);
	const initialTrees = biomeForStage(1).trees;
	for (let i = 0; i < TREE_COUNT; i += 1) {
		const side = i % 2 === 0 ? -1 : 1;
		const x = side * (6.0 + (((i * 37) % 100) / 100) * 3.6);
		const z = -90 + Math.floor(i / 2) * (TREE_SPAN / (TREE_COUNT / 2));
		const scale = 0.85 + (((i * 13) % 10) / 10) * 0.55;
		treeX[i] = x;
		treeZ[i] = z;
		treeScale[i] = scale;
		dummy.position.set(x, 1.23 * scale, z);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(scale, scale, scale);
		dummy.updateMatrix();
		treeMesh.setMatrixAt(i, dummy.matrix);
		const treeColor = initialTrees[i % initialTrees.length] ?? "#2f9e5f";
		treeMesh.setColorAt(i, tempColor.set(treeColor));
	}
	treeMesh.instanceMatrix.needsUpdate = true;
	if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
	scene.add(treeMesh);

	const horizonPeakGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.ConeGeometry(0.95, 1, 5, 1, true),
				x: 0,
				y: 0.5,
				z: 0,
			},
			{
				geometry: new THREE.ConeGeometry(0.55, 0.68, 5, 1, true),
				x: 0.72,
				y: 0.34,
				z: 0.12,
				ry: 0.4,
			},
		]),
	);
	const horizonPeakMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff }),
	);
	const horizonPeakMesh = new THREE.InstancedMesh(
		horizonPeakGeometry,
		horizonPeakMaterial,
		HORIZON_PEAK_COUNT,
	);
	horizonPeakMesh.frustumCulled = false;
	const peakHalfCount = HORIZON_PEAK_COUNT / 2;
	for (let i = 0; i < HORIZON_PEAK_COUNT; i += 1) {
		const side = i % 2 === 0 ? -1 : 1;
		const rank = Math.floor(i / 2);
		const along = rank / (peakHalfCount - 1);
		const x = side * (17 + along * 44 + ((i * 7) % 5) * 1.1);
		const z = -94 - ((i * 37) % 23) - (rank % 3) * 5;
		const width = 5 + ((i * 17) % 7) * 0.8;
		const height = 10 + ((i * 23) % 9) * 1.8;
		const depth = width * (0.8 + ((i * 11) % 5) * 0.08);
		dummy.position.set(x, -0.05, z);
		dummy.rotation.set(0, (((i * 41) % 100) / 100) * Math.PI * 2, 0);
		dummy.scale.set(width, height, depth);
		dummy.updateMatrix();
		horizonPeakMesh.setMatrixAt(i, dummy.matrix);
	}
	horizonPeakMesh.instanceMatrix.needsUpdate = true;
	scene.add(horizonPeakMesh);

	const horizonMonolithGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.CylinderGeometry(0.28, 0.46, 1, 4, 1),
				x: 0,
				y: 0.5,
				z: 0,
				ry: Math.PI / 4,
			},
			{
				geometry: new THREE.CylinderGeometry(0.12, 0.2, 0.55, 4, 1),
				x: 0.52,
				y: 0.275,
				z: 0.08,
				ry: Math.PI / 4,
			},
		]),
	);
	const horizonMonolithMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff }),
	);
	const horizonMonolithMesh = new THREE.InstancedMesh(
		horizonMonolithGeometry,
		horizonMonolithMaterial,
		HORIZON_MONOLITH_COUNT,
	);
	horizonMonolithMesh.frustumCulled = false;
	const monolithHalfCount = HORIZON_MONOLITH_COUNT / 2;
	for (let i = 0; i < HORIZON_MONOLITH_COUNT; i += 1) {
		const side = i % 2 === 0 ? -1 : 1;
		const rank = Math.floor(i / 2);
		const along = rank / (monolithHalfCount - 1);
		const x = side * (11.5 + along * 14 + ((i * 5) % 4) * 0.8);
		const z = -88 - ((i * 29) % 16) - (rank % 2) * 4;
		const height = 5.5 + ((i * 19) % 5) * 1.1;
		const width = 1.4 + ((i * 7) % 4) * 0.25;
		dummy.position.set(x, 0, z);
		dummy.rotation.set(0, (((i * 31) % 100) / 100) * Math.PI * 2, 0);
		dummy.scale.set(width, height, width);
		dummy.updateMatrix();
		horizonMonolithMesh.setMatrixAt(i, dummy.matrix);
	}
	horizonMonolithMesh.instanceMatrix.needsUpdate = true;
	scene.add(horizonMonolithMesh);

	const basePalette = SOLDIER_PALETTES[0];
	const soldierArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: basePalette.armor,
			emissive: basePalette.armorEmissive,
			emissiveIntensity: basePalette.armorEmissiveIntensity,
			metalness: 0.28,
			roughness: 0.42,
			envMapIntensity: 1.15,
		}),
	);
	const soldierTrimMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: basePalette.trim,
			emissive: basePalette.trimEmissive,
			emissiveIntensity: basePalette.trimEmissiveIntensity,
			metalness: 0.38,
			roughness: 0.35,
			envMapIntensity: 1.3,
		}),
	);
	const soldierWeaponMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: basePalette.weapon,
			emissive: 0x080c18,
			emissiveIntensity: 0.2,
			metalness: 0.58,
			roughness: 0.32,
			envMapIntensity: 1.4,
		}),
	);
	const soldierVisorMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: basePalette.visor,
			toneMapped: false,
		}),
	);

	const bootParts: readonly BoxPart[] = [
		{ w: 0.085, h: 0.055, d: 0.13, x: -0.07, y: 0.028, z: -0.015 },
		{ w: 0.085, h: 0.055, d: 0.13, x: 0.07, y: 0.028, z: -0.015 },
	];

	const bodyGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.075, h: 0.2, d: 0.095, x: -0.07, y: 0.11, z: 0.01 },
			{ w: 0.075, h: 0.2, d: 0.095, x: 0.07, y: 0.11, z: 0.01 },
			{ w: 0.21, h: 0.09, d: 0.145, x: 0, y: 0.235, z: 0.005 },
			{ w: 0.23, h: 0.25, d: 0.155, x: 0, y: 0.39, z: 0 },
			{ w: 0.17, h: 0.2, d: 0.085, x: 0, y: 0.41, z: 0.115 },
			{ w: 0.065, h: 0.17, d: 0.085, x: -0.16, y: 0.39, z: -0.015 },
			{ w: 0.065, h: 0.17, d: 0.085, x: 0.16, y: 0.39, z: -0.015 },
		]),
	);

	const plateGeometries = [
		makeGeometry(
			boxGeometry([
				...bootParts,
				{ w: 0.222, h: 0.045, d: 0.17, x: 0, y: 0.255, z: 0 },
				{ w: 0.205, h: 0.1, d: 0.05, x: 0, y: 0.405, z: -0.088 },
				{ w: 0.205, h: 0.085, d: 0.04, x: 0, y: 0.405, z: 0.09 },
			]),
		),
		makeGeometry(
			boxGeometry([
				...bootParts,
				{ w: 0.23, h: 0.05, d: 0.18, x: 0, y: 0.255, z: 0 },
				{ w: 0.245, h: 0.15, d: 0.06, x: 0, y: 0.41, z: -0.095 },
				{ w: 0.225, h: 0.13, d: 0.045, x: 0, y: 0.41, z: 0.098 },
				{ w: 0.19, h: 0.04, d: 0.16, x: 0, y: 0.535, z: 0.005 },
				{ w: 0.05, h: 0.07, d: 0.05, x: -0.09, y: 0.32, z: -0.085 },
				{ w: 0.05, h: 0.07, d: 0.05, x: 0.09, y: 0.32, z: -0.085 },
			]),
		),
		makeGeometry(
			boxGeometry([
				...bootParts,
				{ w: 0.235, h: 0.05, d: 0.185, x: 0, y: 0.255, z: 0 },
				{ w: 0.255, h: 0.165, d: 0.065, x: 0, y: 0.42, z: -0.1 },
				{ w: 0.235, h: 0.15, d: 0.05, x: 0, y: 0.42, z: 0.102 },
				{ w: 0.2, h: 0.045, d: 0.17, x: 0, y: 0.54, z: 0.005 },
				{ w: 0.06, h: 0.11, d: 0.07, x: -0.11, y: 0.17, z: -0.02 },
				{ w: 0.06, h: 0.11, d: 0.07, x: 0.11, y: 0.17, z: -0.02 },
			]),
		),
		makeGeometry(
			boxGeometry([
				...bootParts,
				{ w: 0.24, h: 0.055, d: 0.19, x: 0, y: 0.255, z: 0 },
				{ w: 0.265, h: 0.16, d: 0.065, x: 0, y: 0.42, z: -0.102 },
				{ w: 0.245, h: 0.15, d: 0.05, x: 0, y: 0.42, z: 0.104 },
				{ w: 0.21, h: 0.05, d: 0.175, x: 0, y: 0.542, z: 0.005 },
				{ w: 0.065, h: 0.19, d: 0.04, x: 0, y: 0.41, z: 0.155 },
				{ w: 0.035, h: 0.15, d: 0.11, x: -0.135, y: 0.4, z: 0 },
				{ w: 0.035, h: 0.15, d: 0.11, x: 0.135, y: 0.4, z: 0 },
			]),
		),
	] as const;

	const headGeometries = [
		makeGeometry(
			boxGeometry([
				{ w: 0.085, h: 0.055, d: 0.085, x: 0, y: 0.54, z: 0 },
				{ w: 0.135, h: 0.135, d: 0.135, x: 0, y: 0.62, z: 0 },
				{ w: 0.17, h: 0.075, d: 0.165, x: 0, y: 0.71, z: 0 },
				{ w: 0.2, h: 0.028, d: 0.18, x: 0, y: 0.675, z: -0.01 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.085, h: 0.055, d: 0.085, x: 0, y: 0.54, z: 0 },
				{ w: 0.135, h: 0.135, d: 0.135, x: 0, y: 0.62, z: 0 },
				{ w: 0.18, h: 0.08, d: 0.175, x: 0, y: 0.715, z: 0 },
				{ w: 0.215, h: 0.03, d: 0.19, x: 0, y: 0.677, z: -0.012 },
				{ w: 0.022, h: 0.1, d: 0.022, x: -0.1, y: 0.745, z: 0.04 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.085, h: 0.055, d: 0.085, x: 0, y: 0.54, z: 0 },
				{ w: 0.135, h: 0.135, d: 0.135, x: 0, y: 0.62, z: 0 },
				{ w: 0.19, h: 0.085, d: 0.185, x: 0, y: 0.72, z: 0 },
				{ w: 0.225, h: 0.032, d: 0.2, x: 0, y: 0.68, z: -0.012 },
				{ w: 0.035, h: 0.085, d: 0.07, x: -0.095, y: 0.625, z: 0 },
				{ w: 0.035, h: 0.085, d: 0.07, x: 0.095, y: 0.625, z: 0 },
				{ w: 0.035, h: 0.075, d: 0.13, x: 0, y: 0.76, z: 0.035 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.085, h: 0.055, d: 0.085, x: 0, y: 0.54, z: 0 },
				{ w: 0.135, h: 0.135, d: 0.135, x: 0, y: 0.62, z: 0 },
				{ w: 0.2, h: 0.09, d: 0.195, x: 0, y: 0.725, z: 0 },
				{ w: 0.235, h: 0.034, d: 0.21, x: 0, y: 0.682, z: -0.012 },
				{ w: 0.042, h: 0.09, d: 0.08, x: -0.1, y: 0.625, z: 0 },
				{ w: 0.042, h: 0.09, d: 0.08, x: 0.1, y: 0.625, z: 0 },
				{ w: 0.05, h: 0.095, d: 0.16, x: 0, y: 0.765, z: 0.03 },
			]),
		),
	] as const;

	const visorGeometries = [
		makeGeometry(
			boxGeometry([{ w: 0.165, h: 0.034, d: 0.155, x: 0, y: 0.64, z: 0 }]),
		),
		makeGeometry(
			boxGeometry([{ w: 0.185, h: 0.04, d: 0.165, x: 0, y: 0.642, z: 0 }]),
		),
		makeGeometry(
			boxGeometry([{ w: 0.195, h: 0.045, d: 0.175, x: 0, y: 0.645, z: 0 }]),
		),
		makeGeometry(
			boxGeometry([{ w: 0.205, h: 0.05, d: 0.185, x: 0, y: 0.647, z: 0 }]),
		),
	] as const;

	const weaponBodyGeometries = [
		makeGeometry(
			boxGeometry([
				{ w: 0.075, h: 0.075, d: 0.24, x: 0.15, y: 0.4, z: -0.06 },
				{ w: 0.06, h: 0.07, d: 0.11, x: 0.15, y: 0.39, z: 0.1 },
				{ w: 0.045, h: 0.09, d: 0.05, x: 0.15, y: 0.335, z: 0.01 },
				{ w: 0.03, h: 0.03, d: 0.07, x: 0.15, y: 0.46, z: -0.04 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.09, h: 0.08, d: 0.27, x: 0.15, y: 0.4, z: -0.08 },
				{ w: 0.065, h: 0.075, d: 0.11, x: 0.15, y: 0.39, z: 0.1 },
				{ w: 0.05, h: 0.09, d: 0.05, x: 0.15, y: 0.335, z: 0.01 },
				{ w: 0.038, h: 0.038, d: 0.11, x: 0.15, y: 0.462, z: -0.09 },
				{ w: 0.05, h: 0.085, d: 0.06, x: 0.15, y: 0.3, z: -0.02 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.115, h: 0.095, d: 0.3, x: 0.15, y: 0.4, z: -0.1 },
				{ w: 0.07, h: 0.08, d: 0.12, x: 0.15, y: 0.39, z: 0.1 },
				{ w: 0.055, h: 0.095, d: 0.055, x: 0.15, y: 0.33, z: 0.01 },
				{ w: 0.05, h: 0.035, d: 0.17, x: 0.15, y: 0.468, z: -0.1 },
				{ w: 0.09, h: 0.05, d: 0.14, x: 0.15, y: 0.335, z: -0.23 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.135, h: 0.11, d: 0.37, x: 0.15, y: 0.4, z: -0.12 },
				{ w: 0.08, h: 0.09, d: 0.15, x: 0.15, y: 0.39, z: 0.11 },
				{ w: 0.06, h: 0.1, d: 0.06, x: 0.15, y: 0.325, z: 0.01 },
				{ w: 0.06, h: 0.05, d: 0.17, x: 0.15, y: 0.478, z: -0.12 },
				{ w: 0.11, h: 0.055, d: 0.24, x: 0.15, y: 0.325, z: -0.28 },
				{ w: 0.085, h: 0.095, d: 0.12, x: 0.15, y: 0.36, z: 0.07 },
			]),
		),
	] as const;

	const weaponBarrelGeometries = [
		makeGeometry(
			boxGeometry([
				{ w: 0.034, h: 0.034, d: 0.22, x: 0.15, y: 0.405, z: -0.29 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.03, h: 0.03, d: 0.25, x: 0.12, y: 0.405, z: -0.315 },
				{ w: 0.03, h: 0.03, d: 0.25, x: 0.18, y: 0.405, z: -0.315 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.032, h: 0.032, d: 0.29, x: 0.1, y: 0.405, z: -0.34 },
				{ w: 0.032, h: 0.032, d: 0.29, x: 0.15, y: 0.405, z: -0.34 },
				{ w: 0.032, h: 0.032, d: 0.29, x: 0.2, y: 0.405, z: -0.34 },
			]),
		),
		makeGeometry(
			boxGeometry([
				{ w: 0.065, h: 0.065, d: 0.42, x: 0.15, y: 0.405, z: -0.44 },
				{ w: 0.028, h: 0.04, d: 0.34, x: 0.09, y: 0.405, z: -0.39 },
				{ w: 0.028, h: 0.04, d: 0.34, x: 0.21, y: 0.405, z: -0.39 },
				{ w: 0.03, h: 0.03, d: 0.28, x: 0.15, y: 0.46, z: -0.39 },
			]),
		),
	] as const;

	const pauldronGeometries = [
		makeGeometry(
			boxGeometry([
				{
					w: 0.115,
					h: 0.09,
					d: 0.17,
					x: -0.205,
					y: 0.5,
					z: 0,
					rz: 0.22,
				},
				{
					w: 0.115,
					h: 0.09,
					d: 0.17,
					x: 0.205,
					y: 0.5,
					z: 0,
					rz: -0.22,
				},
			]),
		),
		makeGeometry(
			boxGeometry([
				{
					w: 0.155,
					h: 0.115,
					d: 0.21,
					x: -0.23,
					y: 0.515,
					z: 0,
					rz: 0.22,
				},
				{
					w: 0.155,
					h: 0.115,
					d: 0.21,
					x: 0.23,
					y: 0.515,
					z: 0,
					rz: -0.22,
				},
			]),
		),
	] as const;

	const soldierGroup = new THREE.Group();
	scene.add(soldierGroup);
	const makeSoldierMesh = (
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
	) => {
		const mesh = new THREE.InstancedMesh(geometry, material, SQUAD_CAP);
		mesh.frustumCulled = false;
		mesh.count = 0;
		soldierGroup.add(mesh);
		return mesh;
	};

	const bodyMesh = makeSoldierMesh(bodyGeometry, soldierArmorMaterial);
	const plateMesh = makeSoldierMesh(plateGeometries[0], soldierTrimMaterial);
	const headMesh = makeSoldierMesh(headGeometries[0], soldierArmorMaterial);
	const visorMesh = makeSoldierMesh(visorGeometries[0], soldierVisorMaterial);
	const weaponBodyMesh = makeSoldierMesh(
		weaponBodyGeometries[0],
		soldierWeaponMaterial,
	);
	const weaponBarrelMesh = makeSoldierMesh(
		weaponBarrelGeometries[0],
		soldierTrimMaterial,
	);
	const pauldronMesh = makeSoldierMesh(
		pauldronGeometries[0],
		soldierTrimMaterial,
	);
	const bodyMatrixArray = bodyMesh.instanceMatrix.array;
	const plateMatrixArray = plateMesh.instanceMatrix.array;
	const headMatrixArray = headMesh.instanceMatrix.array;
	const visorMatrixArray = visorMesh.instanceMatrix.array;
	const weaponBodyMatrixArray = weaponBodyMesh.instanceMatrix.array;
	const weaponBarrelMatrixArray = weaponBarrelMesh.instanceMatrix.array;
	const pauldronMatrixArray = pauldronMesh.instanceMatrix.array;
	const soldierMatrixBuffers: readonly MatrixBuffer[] = [
		bodyMatrixArray,
		plateMatrixArray,
		headMatrixArray,
		visorMatrixArray,
		weaponBodyMatrixArray,
		weaponBarrelMatrixArray,
		pauldronMatrixArray,
	];
	const soldierTintColor = new THREE.Color();

	const applySoldierPalette = (tier: WeaponTier, tintState: number) => {
		const palette = SOLDIER_PALETTES[tier];
		const tint =
			tintState === 1
				? SHIELD_CYAN
				: tintState === 2
					? RAPID_LIME
					: tintState === 3
						? MAGNET_VIOLET
						: tintState === 4
							? ACCENT_GOLD
							: null;
		if (!tint) {
			soldierArmorMaterial.color.set(palette.armor);
			soldierArmorMaterial.emissive.set(palette.armorEmissive);
			soldierArmorMaterial.emissiveIntensity = palette.armorEmissiveIntensity;
			soldierTrimMaterial.color.set(palette.trim);
			soldierTrimMaterial.emissive.set(palette.trimEmissive);
			soldierTrimMaterial.emissiveIntensity = palette.trimEmissiveIntensity;
			soldierWeaponMaterial.color.set(palette.weapon);
			soldierVisorMaterial.color.set(palette.visor);
			return;
		}
		soldierTintColor.set(tint);
		soldierArmorMaterial.color.set(palette.armor).lerp(soldierTintColor, 0.62);
		soldierArmorMaterial.emissive
			.set(palette.armorEmissive)
			.lerp(soldierTintColor, 0.35);
		soldierArmorMaterial.emissiveIntensity = 0.55;
		soldierTrimMaterial.color.set(palette.trim).lerp(soldierTintColor, 0.45);
		soldierTrimMaterial.emissive
			.set(palette.trimEmissive)
			.lerp(soldierTintColor, 0.35);
		soldierTrimMaterial.emissiveIntensity = 0.45;
		soldierWeaponMaterial.color
			.set(palette.weapon)
			.lerp(soldierTintColor, 0.18);
		soldierVisorMaterial.color.set(tint);
	};

	const buffRingGeometry = makeGeometry(new THREE.RingGeometry(0.95, 1.16, 40));
	buffRingGeometry.rotateX(-Math.PI / 2);
	const buffRingMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0x35e6ff,
			transparent: true,
			opacity: 0.6,
			side: THREE.DoubleSide,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	const buffRing = new THREE.Mesh(buffRingGeometry, buffRingMaterial);
	buffRing.position.set(0, 0.09, SQUAD_FRONT_Z + 0.4);
	buffRing.visible = false;
	scene.add(buffRing);

	const reticleGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.RingGeometry(0.5, 0.6, 28),
				x: 0,
				y: 0,
				z: 0,
				rx: -Math.PI / 2,
			},
			{
				geometry: new THREE.RingGeometry(0.08, 0.14, 16),
				x: 0,
				y: 0,
				z: 0,
				rx: -Math.PI / 2,
			},
			{
				geometry: new THREE.BoxGeometry(0.035, 0.025, 0.24),
				x: 0,
				y: 0,
				z: -0.78,
			},
			{
				geometry: new THREE.BoxGeometry(0.035, 0.025, 0.24),
				x: 0,
				y: 0,
				z: 0.78,
			},
			{
				geometry: new THREE.BoxGeometry(0.24, 0.025, 0.035),
				x: -0.78,
				y: 0,
				z: 0,
			},
			{
				geometry: new THREE.BoxGeometry(0.24, 0.025, 0.035),
				x: 0.78,
				y: 0,
				z: 0,
			},
		]),
	);
	const reticleMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0x7fe3ff,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	const reticle = new THREE.Mesh(reticleGeometry, reticleMaterial);
	reticle.position.set(0, 0.075, PLAYER_Z - 3.8);
	reticle.visible = false;
	reticle.renderOrder = 2;
	scene.add(reticle);

	const runnerArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xc92b3d,
			emissive: 0x3a0810,
			emissiveIntensity: 0.55,
			metalness: 0.15,
			roughness: 0.5,
		}),
	);
	const runnerTrimMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x5e1b2a,
			emissive: 0x1c0508,
			emissiveIntensity: 0.3,
			metalness: 0.25,
			roughness: 0.55,
		}),
	);
	const runnerVisorMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xff4d5e, toneMapped: false }),
	);
	const scoutArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xe6a21a,
			emissive: 0x6b3f00,
			emissiveIntensity: 0.45,
			metalness: 0.12,
			roughness: 0.45,
		}),
	);
	const scoutTrimMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x5b3a12,
			emissive: 0x241505,
			emissiveIntensity: 0.3,
			metalness: 0.22,
			roughness: 0.55,
		}),
	);
	const scoutHornMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xffc233,
			emissive: 0xb86b00,
			emissiveIntensity: 0.7,
			metalness: 0.2,
			roughness: 0.35,
		}),
	);
	const scoutVisorMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffef6a, toneMapped: false }),
	);
	const bruteArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x6b2747,
			emissive: 0x240b19,
			emissiveIntensity: 0.45,
			metalness: 0.15,
			roughness: 0.45,
		}),
	);
	const bruteTrimMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x3a3548,
			emissive: 0x14121c,
			emissiveIntensity: 0.35,
			metalness: 0.35,
			roughness: 0.4,
		}),
	);
	const bruteCrestMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xb32640,
			emissive: 0x5b0b1a,
			emissiveIntensity: 0.6,
			metalness: 0.18,
			roughness: 0.4,
		}),
	);
	const bruteCoreMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xff5c6c, toneMapped: false }),
	);
	const swarmerArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x1c8f78,
			emissive: 0x0a3a2c,
			emissiveIntensity: 0.55,
			metalness: 0.18,
			roughness: 0.45,
		}),
	);
	const swarmerAccentMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0x8dffcf, toneMapped: false }),
	);
	const bomberArmorMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x9a3566,
			emissive: 0x7a1f38,
			emissiveIntensity: 0.6,
			metalness: 0.22,
			roughness: 0.4,
		}),
	);
	const bomberCoreMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffb000, toneMapped: false }),
	);
	const bomberBandMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false }),
	);

	const runnerBodyGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.095, h: 0.2, d: 0.11, x: -0.095, y: 0.1, z: 0 },
			{ w: 0.095, h: 0.2, d: 0.11, x: 0.095, y: 0.1, z: 0 },
			{ w: 0.25, h: 0.09, d: 0.18, x: 0, y: 0.22, z: 0 },
			{ w: 0.32, h: 0.28, d: 0.21, x: 0, y: 0.38, z: 0 },
			{ w: 0.08, h: 0.22, d: 0.1, x: -0.2, y: 0.39, z: 0 },
			{ w: 0.08, h: 0.22, d: 0.1, x: 0.2, y: 0.39, z: 0 },
			{ w: 0.22, h: 0.16, d: 0.06, x: 0, y: 0.4, z: -0.13 },
		]),
	);
	const runnerTrimGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.28, h: 0.18, d: 0.045, x: 0, y: 0.4, z: 0.12 },
			{ w: 0.26, h: 0.045, d: 0.2, x: 0, y: 0.24, z: 0 },
			{ w: 0.1, h: 0.07, d: 0.14, x: -0.23, y: 0.5, z: 0, rz: 0.2 },
			{ w: 0.1, h: 0.07, d: 0.14, x: 0.23, y: 0.5, z: 0, rz: -0.2 },
			{ w: 0.1, h: 0.05, d: 0.13, x: -0.095, y: 0.025, z: 0.02 },
			{ w: 0.1, h: 0.05, d: 0.13, x: 0.095, y: 0.025, z: 0.02 },
		]),
	);
	const runnerHeadGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.085, h: 0.06, d: 0.085, x: 0, y: 0.54, z: 0 },
			{ w: 0.16, h: 0.15, d: 0.15, x: 0, y: 0.62, z: 0 },
			{ w: 0.2, h: 0.095, d: 0.19, x: 0, y: 0.7, z: 0 },
			{ w: 0.23, h: 0.03, d: 0.2, x: 0, y: 0.655, z: 0.01 },
			{ w: 0.04, h: 0.05, d: 0.14, x: 0, y: 0.75, z: -0.02 },
		]),
	);
	const runnerVisorGeometry = makeGeometry(
		boxGeometry([{ w: 0.195, h: 0.045, d: 0.175, x: 0, y: 0.642, z: 0.005 }]),
	);

	const scoutBodyGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.18, h: 0.14, d: 0.22, x: 0, y: 0.4, z: -0.06 },
			{ w: 0.22, h: 0.16, d: 0.36, x: 0, y: 0.3, z: 0.04 },
			{ w: 0.18, h: 0.14, d: 0.16, x: 0, y: 0.34, z: 0.24 },
			{ w: 0.12, h: 0.1, d: 0.16, x: 0, y: 0.35, z: -0.2 },
		]),
	);
	const scoutLegGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.04, h: 0.2, d: 0.05, x: -0.12, y: 0.1, z: 0.15, rx: -0.35 },
			{ w: 0.04, h: 0.2, d: 0.05, x: 0.12, y: 0.1, z: 0.15, rx: -0.35 },
			{ w: 0.04, h: 0.2, d: 0.05, x: -0.12, y: 0.1, z: -0.1, rx: 0.35 },
			{ w: 0.04, h: 0.2, d: 0.05, x: 0.12, y: 0.1, z: -0.1, rx: 0.35 },
		]),
	);
	const scoutHornGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.ConeGeometry(0.045, 0.28, 4),
				x: -0.105,
				y: 0.53,
				z: 0.17,
				rx: 0.35,
				rz: 0.28,
			},
			{
				geometry: new THREE.ConeGeometry(0.045, 0.28, 4),
				x: 0.105,
				y: 0.53,
				z: 0.17,
				rx: 0.35,
				rz: -0.28,
			},
		]),
	);
	const scoutVisorGeometry = makeGeometry(
		boxGeometry([{ w: 0.17, h: 0.045, d: 0.06, x: 0, y: 0.4, z: 0.3 }]),
	);

	const bruteBodyGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.17, h: 0.26, d: 0.22, x: -0.17, y: 0.13, z: 0 },
			{ w: 0.17, h: 0.26, d: 0.22, x: 0.17, y: 0.13, z: 0 },
			{ w: 0.44, h: 0.2, d: 0.32, x: 0, y: 0.31, z: 0 },
			{ w: 0.6, h: 0.34, d: 0.38, x: 0, y: 0.54, z: 0 },
			{ w: 0.16, h: 0.34, d: 0.22, x: -0.4, y: 0.54, z: 0 },
			{ w: 0.16, h: 0.34, d: 0.22, x: 0.4, y: 0.54, z: 0 },
			{ w: 0.4, h: 0.3, d: 0.16, x: 0, y: 0.56, z: -0.26 },
		]),
	);
	const brutePlateGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.26, h: 0.16, d: 0.34, x: -0.43, y: 0.72, z: 0, rz: 0.18 },
			{ w: 0.26, h: 0.16, d: 0.34, x: 0.43, y: 0.72, z: 0, rz: -0.18 },
			{ w: 0.32, h: 0.26, d: 0.06, x: 0, y: 0.55, z: 0.2 },
			{ w: 0.48, h: 0.1, d: 0.35, x: 0, y: 0.25, z: 0 },
			{ w: 0.18, h: 0.1, d: 0.08, x: -0.17, y: 0.18, z: 0.13 },
			{ w: 0.18, h: 0.1, d: 0.08, x: 0.17, y: 0.18, z: 0.13 },
		]),
	);
	const bruteHeadGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.17, h: 0.07, d: 0.17, x: 0, y: 0.71, z: 0 },
			{ w: 0.26, h: 0.18, d: 0.24, x: 0, y: 0.79, z: 0.03 },
			{ w: 0.31, h: 0.085, d: 0.28, x: 0, y: 0.88, z: 0.02 },
			{ w: 0.07, h: 0.14, d: 0.1, x: -0.15, y: 0.8, z: 0.1 },
			{ w: 0.07, h: 0.14, d: 0.1, x: 0.15, y: 0.8, z: 0.1 },
		]),
	);
	const bruteCrestGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.ConeGeometry(0.075, 0.28, 4),
				x: -0.19,
				y: 0.95,
				z: 0.04,
				rx: 0.18,
				rz: 0.38,
			},
			{
				geometry: new THREE.ConeGeometry(0.075, 0.28, 4),
				x: 0.19,
				y: 0.95,
				z: 0.04,
				rx: 0.18,
				rz: -0.38,
			},
			{
				geometry: new THREE.BoxGeometry(0.055, 0.17, 0.24),
				x: 0,
				y: 0.98,
				z: -0.04,
				rx: -0.15,
			},
		]),
	);
	const bruteCoreGeometry = makeGeometry(
		boxGeometry([{ w: 0.2, h: 0.16, d: 0.06, x: 0, y: 0.55, z: 0.235 }]),
	);

	const swarmerBodyGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.42, h: 0.12, d: 0.28, x: 0, y: 0.16, z: 0 },
			{ w: 0.16, h: 0.08, d: 0.2, x: -0.29, y: 0.14, z: 0 },
			{ w: 0.16, h: 0.08, d: 0.2, x: 0.29, y: 0.14, z: 0 },
			{ w: 0.2, h: 0.09, d: 0.2, x: 0, y: 0.25, z: -0.02 },
			{ w: 0.06, h: 0.1, d: 0.07, x: -0.14, y: 0.05, z: 0.08 },
			{ w: 0.06, h: 0.1, d: 0.07, x: 0.14, y: 0.05, z: 0.08 },
			{ w: 0.06, h: 0.1, d: 0.07, x: -0.14, y: 0.05, z: -0.08 },
			{ w: 0.06, h: 0.1, d: 0.07, x: 0.14, y: 0.05, z: -0.08 },
		]),
	);
	const swarmerAccentGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.3, h: 0.05, d: 0.06, x: 0, y: 0.2, z: 0.16 },
			{ w: 0.08, h: 0.04, d: 0.18, x: -0.36, y: 0.14, z: 0 },
			{ w: 0.08, h: 0.04, d: 0.18, x: 0.36, y: 0.14, z: 0 },
		]),
	);
	const bomberBodyGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.IcosahedronGeometry(0.32, 0),
				x: 0,
				y: 0.38,
				z: 0,
			},
			{
				geometry: new THREE.BoxGeometry(0.16, 0.1, 0.16),
				x: -0.2,
				y: 0.14,
				z: 0,
			},
			{
				geometry: new THREE.BoxGeometry(0.16, 0.1, 0.16),
				x: 0.2,
				y: 0.14,
				z: 0,
			},
			{
				geometry: new THREE.ConeGeometry(0.07, 0.18, 4),
				x: 0,
				y: 0.76,
				z: 0,
			},
		]),
	);
	const bomberCoreGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.IcosahedronGeometry(0.15, 0),
				x: 0,
				y: 0.4,
				z: 0.25,
			},
		]),
	);
	const bomberBandGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.74, h: 0.045, d: 0.08, x: 0, y: 0.4, z: 0 },
			{ w: 0.08, h: 0.045, d: 0.74, x: 0, y: 0.4, z: 0 },
		]),
	);

	const enemyGroup = new THREE.Group();
	scene.add(enemyGroup);
	const makeEnemyMesh = (
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
	) => {
		const mesh = new THREE.InstancedMesh(geometry, material, ENEMY_CAP);
		mesh.frustumCulled = false;
		mesh.count = 0;
		enemyGroup.add(mesh);
		return mesh;
	};

	const runnerBodyMesh = makeEnemyMesh(runnerBodyGeometry, runnerArmorMaterial);
	const runnerTrimMesh = makeEnemyMesh(runnerTrimGeometry, runnerTrimMaterial);
	const runnerHeadMesh = makeEnemyMesh(runnerHeadGeometry, runnerArmorMaterial);
	const runnerVisorMesh = makeEnemyMesh(
		runnerVisorGeometry,
		runnerVisorMaterial,
	);
	const scoutBodyMesh = makeEnemyMesh(scoutBodyGeometry, scoutArmorMaterial);
	const scoutLegMesh = makeEnemyMesh(scoutLegGeometry, scoutTrimMaterial);
	const scoutHornMesh = makeEnemyMesh(scoutHornGeometry, scoutHornMaterial);
	const scoutVisorMesh = makeEnemyMesh(scoutVisorGeometry, scoutVisorMaterial);
	const bruteBodyMesh = makeEnemyMesh(bruteBodyGeometry, bruteArmorMaterial);
	const brutePlateMesh = makeEnemyMesh(brutePlateGeometry, bruteTrimMaterial);
	const bruteHeadMesh = makeEnemyMesh(bruteHeadGeometry, bruteArmorMaterial);
	const bruteCrestMesh = makeEnemyMesh(bruteCrestGeometry, bruteCrestMaterial);
	const bruteCoreMesh = makeEnemyMesh(bruteCoreGeometry, bruteCoreMaterial);
	const swarmerBodyMesh = makeEnemyMesh(
		swarmerBodyGeometry,
		swarmerArmorMaterial,
	);
	const swarmerAccentMesh = makeEnemyMesh(
		swarmerAccentGeometry,
		swarmerAccentMaterial,
	);
	const bomberBodyMesh = makeEnemyMesh(bomberBodyGeometry, bomberArmorMaterial);
	const bomberCoreMesh = makeEnemyMesh(bomberCoreGeometry, bomberCoreMaterial);
	const bomberBandMesh = makeEnemyMesh(bomberBandGeometry, bomberBandMaterial);

	const runnerBuffers: readonly MatrixBuffer[] = [
		runnerBodyMesh.instanceMatrix.array,
		runnerTrimMesh.instanceMatrix.array,
		runnerHeadMesh.instanceMatrix.array,
		runnerVisorMesh.instanceMatrix.array,
	];
	const scoutBuffers: readonly MatrixBuffer[] = [
		scoutBodyMesh.instanceMatrix.array,
		scoutLegMesh.instanceMatrix.array,
		scoutHornMesh.instanceMatrix.array,
		scoutVisorMesh.instanceMatrix.array,
	];
	const bruteBuffers: readonly MatrixBuffer[] = [
		bruteBodyMesh.instanceMatrix.array,
		brutePlateMesh.instanceMatrix.array,
		bruteHeadMesh.instanceMatrix.array,
		bruteCrestMesh.instanceMatrix.array,
		bruteCoreMesh.instanceMatrix.array,
	];
	const runnerLayers = [
		runnerBodyMesh,
		runnerTrimMesh,
		runnerHeadMesh,
		runnerVisorMesh,
	] as const;
	const scoutLayers = [
		scoutBodyMesh,
		scoutLegMesh,
		scoutHornMesh,
		scoutVisorMesh,
	] as const;
	const bruteLayers = [
		bruteBodyMesh,
		brutePlateMesh,
		bruteHeadMesh,
		bruteCrestMesh,
		bruteCoreMesh,
	] as const;
	const swarmerBuffers: readonly MatrixBuffer[] = [
		swarmerBodyMesh.instanceMatrix.array,
		swarmerAccentMesh.instanceMatrix.array,
	];
	const bomberBuffers: readonly MatrixBuffer[] = [
		bomberBodyMesh.instanceMatrix.array,
		bomberCoreMesh.instanceMatrix.array,
		bomberBandMesh.instanceMatrix.array,
	];
	const swarmerLayers = [swarmerBodyMesh, swarmerAccentMesh] as const;
	const bomberLayers = [
		bomberBodyMesh,
		bomberCoreMesh,
		bomberBandMesh,
	] as const;

	const bulletGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.BoxGeometry(0.12, 0.12, 1.0),
				x: 0,
				y: 0,
				z: 0,
			},
			{
				geometry: new THREE.ConeGeometry(0.085, 0.3, 4),
				x: 0,
				y: 0,
				z: -0.63,
				rx: -Math.PI / 2,
			},
			{
				geometry: new THREE.ConeGeometry(0.06, 0.16, 4),
				x: 0,
				y: 0,
				z: 0.56,
				rx: Math.PI / 2,
			},
		]),
	);
	const bulletMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
	);
	const bulletTintFallback = new THREE.Color("#ffe66d");
	const bulletNormalTints: readonly THREE.Color[] = [
		new THREE.Color("#ffe66d"),
		new THREE.Color("#fff6c8"),
		new THREE.Color("#7df7ff"),
		new THREE.Color(ACCENT_GOLD),
	];
	const bulletOverdriveTints: readonly THREE.Color[] = [
		new THREE.Color("#ffc93c"),
		new THREE.Color("#ffde86"),
		new THREE.Color("#5fe3ff"),
		new THREE.Color("#ffb03a"),
	];
	const bulletTintFor = (tier: number, overdrive: boolean): THREE.Color => {
		const tints = overdrive ? bulletOverdriveTints : bulletNormalTints;
		return tints[tier] ?? bulletTintFallback;
	};
	const bulletMesh = new THREE.InstancedMesh(
		bulletGeometry,
		bulletMaterial,
		BULLET_CAP,
	);
	bulletMesh.frustumCulled = false;
	bulletMesh.count = 0;
	const bulletMatrixArray = bulletMesh.instanceMatrix.array;
	const bulletInitialTint = bulletNormalTints[0] ?? bulletTintFallback;
	for (let i = 0; i < BULLET_CAP; i += 1) {
		const offset = i * 16;
		bulletMatrixArray[offset] = 1;
		bulletMatrixArray[offset + 5] = 1;
		bulletMatrixArray[offset + 10] = 1;
		bulletMatrixArray[offset + 15] = 1;
		bulletMesh.setColorAt(i, bulletInitialTint);
	}
	bulletMesh.instanceMatrix.needsUpdate = true;
	if (bulletMesh.instanceColor) bulletMesh.instanceColor.needsUpdate = true;
	scene.add(bulletMesh);

	const particleGeometry = makeGeometry(new THREE.TetrahedronGeometry(0.14, 0));
	const particleMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
	);
	const particleMesh = new THREE.InstancedMesh(
		particleGeometry,
		particleMaterial,
		PARTICLE_CAP,
	);
	particleMesh.frustumCulled = false;
	particleMesh.count = PARTICLE_CAP;
	const particleMatrixArray = particleMesh.instanceMatrix.array;
	const particleX = new Float32Array(PARTICLE_CAP);
	const particleY = new Float32Array(PARTICLE_CAP);
	const particleZ = new Float32Array(PARTICLE_CAP);
	const particleVx = new Float32Array(PARTICLE_CAP);
	const particleVy = new Float32Array(PARTICLE_CAP);
	const particleVz = new Float32Array(PARTICLE_CAP);
	const particleLife = new Float32Array(PARTICLE_CAP);
	const particleMaxLife = new Float32Array(PARTICLE_CAP);
	const particleSize = new Float32Array(PARTICLE_CAP);
	const particleAlive = new Uint8Array(PARTICLE_CAP);
	let particleCursor = 0;
	let particleDirty = false;
	const particleWhite = new THREE.Color(PURE_WHITE);
	for (let i = 0; i < PARTICLE_CAP; i += 1) {
		dummy.position.set(0, -50, 0);
		dummy.rotation.set(0, 0, 0);
		dummy.scale.set(0, 0, 0);
		dummy.updateMatrix();
		particleMesh.setMatrixAt(i, dummy.matrix);
		particleMesh.setColorAt(i, particleWhite);
	}
	particleMesh.instanceMatrix.needsUpdate = true;
	if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
	scene.add(particleMesh);

	const pickupColors: Record<PickupKind, THREE.Color> = {
		squad: new THREE.Color(ACCENT_GREEN),
		fire: new THREE.Color(ACCENT_FLAME),
		damage: new THREE.Color(DANGER_RED),
		coins: new THREE.Color(ACCENT_GOLD),
		weapon: new THREE.Color("#ff5fe0"),
		shield: new THREE.Color(SHIELD_CYAN),
		rapid: new THREE.Color(RAPID_LIME),
		magnet: new THREE.Color(MAGNET_VIOLET),
	};
	const pickupGeometry = makeGeometry(new THREE.OctahedronGeometry(0.3, 0));
	const pickupMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
	);
	const pickupMesh = new THREE.InstancedMesh(
		pickupGeometry,
		pickupMaterial,
		PICKUP_CAP,
	);
	pickupMesh.frustumCulled = false;
	pickupMesh.count = 0;
	const pickupMatrixArray = pickupMesh.instanceMatrix.array;
	for (let i = 0; i < PICKUP_CAP; i += 1) {
		pickupMesh.setColorAt(i, pickupColors.coins);
	}
	if (pickupMesh.instanceColor) pickupMesh.instanceColor.needsUpdate = true;
	scene.add(pickupMesh);

	const SHADOW_CAP = SQUAD_CAP + ENEMY_CAP;
	const shadowGeometry = makeGeometry(new THREE.CircleGeometry(1, 10));
	shadowGeometry.rotateX(-Math.PI / 2);
	const shadowMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0x0a1830,
			transparent: true,
			opacity: 0.22,
			depthWrite: false,
			side: THREE.DoubleSide,
		}),
	);
	const shadowMesh = new THREE.InstancedMesh(
		shadowGeometry,
		shadowMaterial,
		SHADOW_CAP,
	);
	shadowMesh.frustumCulled = false;
	shadowMesh.count = 0;
	const shadowMatrixArray = shadowMesh.instanceMatrix.array;
	scene.add(shadowMesh);

	const hazardGeometry = makeGeometry(new THREE.BoxGeometry(1.6, 0.5, 0.42));
	const hazardMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xffffff,
			emissive: 0x5a2200,
			emissiveIntensity: 0.45,
			roughness: 0.55,
		}),
	);
	const hazardMesh = new THREE.InstancedMesh(
		hazardGeometry,
		hazardMaterial,
		HAZARD_CAP,
	);
	hazardMesh.frustumCulled = false;
	hazardMesh.count = HAZARD_CAP;
	const hazardMatrixArray = hazardMesh.instanceMatrix.array;
	for (let i = 0; i < HAZARD_CAP; i += 1) {
		writeInstanceTransform(hazardMatrixArray, i, 0, -50, 0, 0, 0);
		hazardMesh.setColorAt(
			i,
			tempColor.set(i % 2 === 0 ? "#ff8a1f" : ACCENT_GOLD),
		);
	}
	hazardMesh.instanceMatrix.needsUpdate = true;
	if (hazardMesh.instanceColor) hazardMesh.instanceColor.needsUpdate = true;
	scene.add(hazardMesh);

	const sawBodyGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.CylinderGeometry(0.5, 0.5, 0.12, 10),
				x: 0,
				y: 0.09,
				z: 0,
			},
			{
				geometry: new THREE.CylinderGeometry(0.17, 0.2, 0.18, 6),
				x: 0,
				y: 0.14,
				z: 0,
			},
			{
				geometry: new THREE.BoxGeometry(0.08, 0.05, 0.86),
				x: 0,
				y: 0.17,
				z: 0,
			},
			{
				geometry: new THREE.BoxGeometry(0.08, 0.05, 0.86),
				x: 0,
				y: 0.17,
				z: 0,
				ry: Math.PI / 2,
			},
		]),
	);
	const sawTeethParts: GeoPart[] = [];
	for (let i = 0; i < 10; i += 1) {
		const angle = (i / 10) * Math.PI * 2;
		sawTeethParts.push({
			geometry: new THREE.BoxGeometry(0.18, 0.11, 0.3),
			x: Math.cos(angle) * 0.56,
			y: 0.1,
			z: Math.sin(angle) * 0.56,
			ry: Math.PI / 2 - angle,
		});
	}
	const sawTeethGeometry = makeGeometry(mergeGeoParts(sawTeethParts));
	const sawBodyMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xc7d5ea,
			metalness: 0.75,
			roughness: 0.3,
			emissive: 0x18294a,
			emissiveIntensity: 0.4,
		}),
	);
	const sawTeethMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xffb347,
			emissive: 0x8a2b00,
			emissiveIntensity: 0.85,
			metalness: 0.25,
			roughness: 0.35,
		}),
	);
	const sawBodyMesh = new THREE.InstancedMesh(
		sawBodyGeometry,
		sawBodyMaterial,
		HAZARD_CAP,
	);
	sawBodyMesh.frustumCulled = false;
	sawBodyMesh.count = HAZARD_CAP;
	const sawBodyMatrixArray = sawBodyMesh.instanceMatrix.array;
	const sawTeethMesh = new THREE.InstancedMesh(
		sawTeethGeometry,
		sawTeethMaterial,
		HAZARD_CAP,
	);
	sawTeethMesh.frustumCulled = false;
	sawTeethMesh.count = HAZARD_CAP;
	const sawTeethMatrixArray = sawTeethMesh.instanceMatrix.array;
	for (let i = 0; i < HAZARD_CAP; i += 1) {
		writeInstanceTransform(sawBodyMatrixArray, i, 0, -50, 0, 0, 0);
		writeInstanceTransform(sawTeethMatrixArray, i, 0, -50, 0, 0, 0);
	}
	sawBodyMesh.instanceMatrix.needsUpdate = true;
	sawTeethMesh.instanceMatrix.needsUpdate = true;
	scene.add(sawBodyMesh);
	scene.add(sawTeethMesh);
	const writeSawMatrices = (
		index: number,
		x: number,
		z: number,
		spin: number,
	) => {
		writeInstanceTransform(sawBodyMatrixArray, index, x, 0, z, 1, spin);
		writeInstanceTransform(sawTeethMatrixArray, index, x, 0, z, 1, spin);
	};
	const hideHazardSlot = (index: number) => {
		writeInstanceTransform(hazardMatrixArray, index, 0, -50, 0, 0, 0);
		writeInstanceTransform(sawBodyMatrixArray, index, 0, -50, 0, 0, 0);
		writeInstanceTransform(sawTeethMatrixArray, index, 0, -50, 0, 0, 0);
	};

	const gatePanelGeometry = makeGeometry(
		new THREE.BoxGeometry(GATE_HALF_WIDTH * 2, 2.0, 0.22),
	);
	const gatePillarGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.22, h: 2.5, d: 0.22, x: 0, y: 0, z: 0 },
			{ w: 0.32, h: 0.18, d: 0.32, x: 0, y: -1.16, z: 0 },
		]),
	);
	const gateTrimGeometry = makeGeometry(
		boxGeometry([
			{ w: 0.32, h: 0.14, d: 0.32, x: -1.07, y: 2.55, z: 0 },
			{ w: 0.32, h: 0.14, d: 0.32, x: 1.07, y: 2.55, z: 0 },
			{ w: 0.34, h: 0.1, d: 0.34, x: -1.07, y: 0.16, z: 0 },
			{ w: 0.34, h: 0.1, d: 0.34, x: 1.07, y: 0.16, z: 0 },
			{ w: 0.045, h: 2.1, d: 0.26, x: -0.94, y: 1.35, z: 0 },
			{ w: 0.045, h: 2.1, d: 0.26, x: 0.94, y: 1.35, z: 0 },
		]),
	);
	const gateEnergyGeometry = makeGeometry(
		new THREE.BoxGeometry(GATE_HALF_WIDTH * 2 - 0.08, 1.82, 0.03),
	);
	const gatePostMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x1c2c4a,
			metalness: 0.25,
			roughness: 0.45,
		}),
	);

	const barrelBodyGeometry = makeGeometry(
		new THREE.CylinderGeometry(0.4, 0.45, 0.88, 8),
	);
	const barrelHoopGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.TorusGeometry(0.43, 0.05, 4, 8),
				x: 0,
				y: -0.25,
				z: 0,
				rx: Math.PI / 2,
			},
			{
				geometry: new THREE.TorusGeometry(0.43, 0.05, 4, 8),
				x: 0,
				y: 0,
				z: 0,
				rx: Math.PI / 2,
			},
			{
				geometry: new THREE.TorusGeometry(0.41, 0.05, 4, 8),
				x: 0,
				y: 0.25,
				z: 0,
				rx: Math.PI / 2,
			},
			{
				geometry: new THREE.TorusGeometry(0.34, 0.045, 4, 8),
				x: 0,
				y: 0.43,
				z: 0,
				rx: Math.PI / 2,
			},
		]),
	);
	const coreCrateGeometry = makeGeometry(
		new THREE.BoxGeometry(0.82, 0.74, 0.82),
	);
	const coreBracketGeometry = makeGeometry(
		boxGeometry([
			{
				w: 0.16,
				h: 0.15,
				d: 0.16,
				x: -0.36,
				y: -0.3,
				z: -0.36,
				ry: Math.PI / 4,
			},
			{
				w: 0.16,
				h: 0.15,
				d: 0.16,
				x: 0.36,
				y: -0.3,
				z: -0.36,
				ry: Math.PI / 4,
			},
			{
				w: 0.16,
				h: 0.15,
				d: 0.16,
				x: -0.36,
				y: -0.3,
				z: 0.36,
				ry: Math.PI / 4,
			},
			{ w: 0.16, h: 0.15, d: 0.16, x: 0.36, y: -0.3, z: 0.36, ry: Math.PI / 4 },
			{
				w: 0.16,
				h: 0.15,
				d: 0.16,
				x: -0.36,
				y: 0.3,
				z: -0.36,
				ry: Math.PI / 4,
			},
			{ w: 0.16, h: 0.15, d: 0.16, x: 0.36, y: 0.3, z: -0.36, ry: Math.PI / 4 },
			{ w: 0.16, h: 0.15, d: 0.16, x: -0.36, y: 0.3, z: 0.36, ry: Math.PI / 4 },
			{ w: 0.16, h: 0.15, d: 0.16, x: 0.36, y: 0.3, z: 0.36, ry: Math.PI / 4 },
			{ w: 0.78, h: 0.06, d: 0.08, x: 0, y: 0.36, z: -0.36 },
			{ w: 0.78, h: 0.06, d: 0.08, x: 0, y: 0.36, z: 0.36 },
			{ w: 0.08, h: 0.06, d: 0.78, x: -0.36, y: 0.36, z: 0 },
			{ w: 0.08, h: 0.06, d: 0.78, x: 0.36, y: 0.36, z: 0 },
		]),
	);
	const coreBeaconGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.TorusGeometry(0.25, 0.045, 5, 10),
				x: 0,
				y: 0,
				z: 0,
				rx: Math.PI / 2,
			},
			{
				geometry: new THREE.BoxGeometry(0.06, 0.1, 0.06),
				x: 0,
				y: -0.05,
				z: 0,
			},
			{
				geometry: new THREE.OctahedronGeometry(0.12, 0),
				x: 0,
				y: 0.08,
				z: 0,
			},
		]),
	);
	const barrelMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xb9793c,
			metalness: 0.1,
			roughness: 0.75,
		}),
	);
	const barrelHoopMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x2b3140,
			emissive: 0x0a0e18,
			emissiveIntensity: 0.25,
			metalness: 0.65,
			roughness: 0.38,
		}),
	);
	const barrelCoreMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xd9a11b,
			emissive: 0x5a3500,
			emissiveIntensity: 0.45,
			metalness: 0.25,
			roughness: 0.4,
		}),
	);
	const coreBracketMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0xffe08a,
			emissive: 0x9a6500,
			emissiveIntensity: 0.8,
			metalness: 0.55,
			roughness: 0.3,
		}),
	);
	const coreBeaconMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xffe680,
			transparent: true,
			opacity: 0.85,
			depthWrite: false,
			toneMapped: false,
		}),
	);

	const bossGroup = new THREE.Group();
	const bossBodyMaterial = makeMaterial(
		new THREE.MeshStandardMaterial({
			color: 0x8f1d33,
			emissive: 0x3a0714,
			emissiveIntensity: 0.55,
			metalness: 0.36,
			roughness: 0.44,
			envMapIntensity: 1.25,
		}),
	);
	const bossBody = new THREE.Mesh(
		makeGeometry(new THREE.DodecahedronGeometry(1.5, 0)),
		bossBodyMaterial,
	);
	bossBody.position.y = 1.6;
	bossGroup.add(bossBody);
	const bossHead = new THREE.Mesh(
		makeGeometry(new THREE.OctahedronGeometry(0.75, 0)),
		bossBodyMaterial,
	);
	bossHead.position.y = 3.15;
	bossHead.scale.set(1, 0.9, 1);
	bossGroup.add(bossHead);
	const bossHornGeometry = makeGeometry(new THREE.ConeGeometry(0.24, 0.9, 5));
	const bossHornLeft = new THREE.Mesh(bossHornGeometry, bossBodyMaterial);
	bossHornLeft.position.set(-0.72, 3.6, 0);
	bossHornLeft.rotation.z = 0.45;
	bossGroup.add(bossHornLeft);
	const bossHornRight = new THREE.Mesh(bossHornGeometry, bossBodyMaterial);
	bossHornRight.position.set(0.72, 3.6, 0);
	bossHornRight.rotation.z = -0.45;
	bossGroup.add(bossHornRight);
	const bossEyeGeometry = makeGeometry(new THREE.SphereGeometry(0.14, 6, 4));
	const bossEyeMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffe14d, toneMapped: false }),
	);
	const bossEyeLeft = new THREE.Mesh(bossEyeGeometry, bossEyeMaterial);
	bossEyeLeft.position.set(-0.3, 3.15, 0.66);
	bossGroup.add(bossEyeLeft);
	const bossEyeRight = new THREE.Mesh(bossEyeGeometry, bossEyeMaterial);
	bossEyeRight.position.set(0.3, 3.15, 0.66);
	bossGroup.add(bossEyeRight);
	const bossArmorGeometry = makeGeometry(
		new THREE.BoxGeometry(1.05, 0.52, 1.15),
	);
	const bossShoulderLeft = new THREE.Mesh(bossArmorGeometry, bossBodyMaterial);
	bossShoulderLeft.position.set(-1.5, 2.45, 0);
	bossShoulderLeft.rotation.z = 0.3;
	bossGroup.add(bossShoulderLeft);
	const bossShoulderRight = new THREE.Mesh(bossArmorGeometry, bossBodyMaterial);
	bossShoulderRight.position.set(1.5, 2.45, 0);
	bossShoulderRight.rotation.z = -0.3;
	bossGroup.add(bossShoulderRight);
	const bossShoulderSpikeLeft = new THREE.Mesh(
		bossHornGeometry,
		bossBodyMaterial,
	);
	bossShoulderSpikeLeft.position.set(-1.55, 2.95, 0);
	bossShoulderSpikeLeft.scale.set(1, 0.8, 1);
	bossShoulderSpikeLeft.rotation.z = -0.25;
	bossGroup.add(bossShoulderSpikeLeft);
	const bossShoulderSpikeRight = new THREE.Mesh(
		bossHornGeometry,
		bossBodyMaterial,
	);
	bossShoulderSpikeRight.position.set(1.55, 2.95, 0);
	bossShoulderSpikeRight.scale.set(1, 0.8, 1);
	bossShoulderSpikeRight.rotation.z = 0.25;
	bossGroup.add(bossShoulderSpikeRight);
	const bossCrownGeometry = makeGeometry(new THREE.ConeGeometry(0.3, 1.25, 5));
	const bossCrownCenter = new THREE.Mesh(bossCrownGeometry, bossBodyMaterial);
	bossCrownCenter.position.set(0, 4.35, 0);
	bossGroup.add(bossCrownCenter);
	const bossCrownLeft = new THREE.Mesh(bossCrownGeometry, bossBodyMaterial);
	bossCrownLeft.position.set(-0.5, 4.0, 0);
	bossCrownLeft.scale.setScalar(0.7);
	bossCrownLeft.rotation.z = 0.35;
	bossGroup.add(bossCrownLeft);
	const bossCrownRight = new THREE.Mesh(bossCrownGeometry, bossBodyMaterial);
	bossCrownRight.position.set(0.5, 4.0, 0);
	bossCrownRight.scale.setScalar(0.7);
	bossCrownRight.rotation.z = -0.35;
	bossGroup.add(bossCrownRight);
	const bossCoreMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({ color: 0xffd166, toneMapped: false }),
	);
	const bossCoreGeometry = makeGeometry(new THREE.IcosahedronGeometry(0.58, 0));
	const bossCore = new THREE.Mesh(bossCoreGeometry, bossCoreMaterial);
	bossCore.position.set(0, 1.75, 1.3);
	bossGroup.add(bossCore);
	bossGroup.visible = false;
	scene.add(bossGroup);

	const slamLaneGeometry = makeGeometry(
		new THREE.PlaneGeometry(SLAM_LANE_WIDTH, SLAM_LANE_LENGTH),
	);
	const slamEdgeGeometry = makeGeometry(
		new THREE.PlaneGeometry(0.1, SLAM_LANE_LENGTH),
	);
	const slamLaneFillMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xff3b30,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			side: THREE.DoubleSide,
		}),
	);
	const slamLaneEdgeMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xff5c6c,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			side: THREE.DoubleSide,
		}),
	);
	const slamLaneGroup = new THREE.Group();
	slamLaneGroup.position.set(0, 0, -35);
	const slamLaneFill = new THREE.Mesh(slamLaneGeometry, slamLaneFillMaterial);
	slamLaneFill.rotation.x = -Math.PI / 2;
	slamLaneFill.position.y = 0.09;
	slamLaneFill.renderOrder = 1;
	slamLaneGroup.add(slamLaneFill);
	const slamEdgeLeft = new THREE.Mesh(slamEdgeGeometry, slamLaneEdgeMaterial);
	slamEdgeLeft.rotation.x = -Math.PI / 2;
	slamEdgeLeft.position.set(-SLAM_LANE_WIDTH / 2, 0.1, 0);
	slamEdgeLeft.renderOrder = 2;
	slamLaneGroup.add(slamEdgeLeft);
	const slamEdgeRight = new THREE.Mesh(slamEdgeGeometry, slamLaneEdgeMaterial);
	slamEdgeRight.rotation.x = -Math.PI / 2;
	slamEdgeRight.position.set(SLAM_LANE_WIDTH / 2, 0.1, 0);
	slamEdgeRight.renderOrder = 2;
	slamLaneGroup.add(slamEdgeRight);
	const slamLeadGeometry = makeGeometry(
		new THREE.PlaneGeometry(SLAM_LANE_WIDTH * 0.86, 0.32),
	);
	const slamLeadMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xfff3b0,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			toneMapped: false,
			side: THREE.DoubleSide,
		}),
	);
	const slamLead = new THREE.Mesh(slamLeadGeometry, slamLeadMaterial);
	slamLead.rotation.x = -Math.PI / 2;
	slamLead.position.set(0, 0.11, 35);
	slamLead.renderOrder = 3;
	slamLaneGroup.add(slamLead);
	slamLaneGroup.visible = false;
	scene.add(slamLaneGroup);

	const shockwaveGeometry = makeGeometry(
		mergeGeoParts([
			{
				geometry: new THREE.RingGeometry(0.86, 0.98, 40),
				x: 0,
				y: 0,
				z: 0,
				rx: -Math.PI / 2,
			},
			{
				geometry: new THREE.RingGeometry(1.1, 1.16, 40),
				x: 0,
				y: 0,
				z: 0,
				rx: -Math.PI / 2,
			},
		]),
	);
	const shockwaveMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xffb000,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			toneMapped: false,
			side: THREE.DoubleSide,
		}),
	);
	const shockwaveRing = new THREE.Mesh(shockwaveGeometry, shockwaveMaterial);
	shockwaveRing.position.set(0, 0.09, 0);
	shockwaveRing.visible = false;
	shockwaveRing.renderOrder = 2;
	scene.add(shockwaveRing);

	const bossShadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
	bossShadow.position.set(0, 0.065, 0);
	bossShadow.scale.setScalar(2.4);
	bossShadow.visible = false;
	scene.add(bossShadow);

	const bossAuraInnerGeometry = makeGeometry(
		new THREE.RingGeometry(1.45, 1.68, 18),
	);
	bossAuraInnerGeometry.rotateX(-Math.PI / 2);
	const bossAuraOuterGeometry = makeGeometry(
		new THREE.RingGeometry(1.95, 2.08, 18),
	);
	bossAuraOuterGeometry.rotateX(-Math.PI / 2);
	const bossAuraInnerMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xff3b4f,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			toneMapped: false,
			side: THREE.DoubleSide,
		}),
	);
	const bossAuraOuterMaterial = makeMaterial(
		new THREE.MeshBasicMaterial({
			color: 0xffb000,
			transparent: true,
			opacity: 0,
			depthWrite: false,
			toneMapped: false,
			side: THREE.DoubleSide,
		}),
	);
	const bossAuraInner = new THREE.Mesh(
		bossAuraInnerGeometry,
		bossAuraInnerMaterial,
	);
	bossAuraInner.position.set(0, 0.075, 0);
	bossAuraInner.visible = false;
	bossAuraInner.renderOrder = 3;
	scene.add(bossAuraInner);
	const bossAuraOuter = new THREE.Mesh(
		bossAuraOuterGeometry,
		bossAuraOuterMaterial,
	);
	bossAuraOuter.position.set(0, 0.075, 0);
	bossAuraOuter.visible = false;
	bossAuraOuter.renderOrder = 3;
	scene.add(bossAuraOuter);

	const boss: Boss = {
		active: false,
		x: 0,
		z: 0,
		hp: 0,
		maxHp: 0,
		speed: 1.7,
		flash: 0,
		attackTimer: 0,
		minionTimer: 0,
		slamTimer: 0,
		enraged: false,
		group: bossGroup,
		bodyMaterial: bossBodyMaterial,
	};

	const popupPool: Popup[] = [];
	for (let i = 0; i < POPUP_CAP; i += 1) {
		const popupCanvas = document.createElement("canvas");
		popupCanvas.width = 380;
		popupCanvas.height = 116;
		const ctx = popupCanvas.getContext("2d");
		if (!ctx) throw new Error("2D canvas context unavailable");
		const texture = new THREE.CanvasTexture(popupCanvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		ownedTextures.push(texture);
		const material = makeMaterial(
			new THREE.SpriteMaterial({
				map: texture,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				toneMapped: false,
			}),
		);
		const sprite = new THREE.Sprite(material);
		sprite.renderOrder = 11;
		sprite.visible = false;
		scene.add(sprite);
		popupPool.push({
			canvas: popupCanvas,
			ctx,
			texture,
			material,
			sprite,
			active: false,
			life: 0,
			maxLife: 1,
			baseScale: 1,
			vy: 1.9,
		});
	}
	let popupCursor = 0;

	const muzzleCanvas = document.createElement("canvas");
	muzzleCanvas.width = 64;
	muzzleCanvas.height = 64;
	const muzzleContext = muzzleCanvas.getContext("2d");
	if (!muzzleContext) throw new Error("2D canvas context unavailable");
	const muzzleGradient = muzzleContext.createRadialGradient(
		32,
		32,
		2,
		32,
		32,
		32,
	);
	muzzleGradient.addColorStop(0, "rgba(255, 255, 255, 1)");
	muzzleGradient.addColorStop(0.35, "rgba(255, 240, 160, 0.9)");
	muzzleGradient.addColorStop(1, "rgba(255, 200, 80, 0)");
	muzzleContext.fillStyle = muzzleGradient;
	muzzleContext.fillRect(0, 0, 64, 64);
	const muzzleTexture = new THREE.CanvasTexture(muzzleCanvas);
	muzzleTexture.colorSpace = THREE.SRGBColorSpace;
	ownedTextures.push(muzzleTexture);
	const muzzleFlashes: MuzzleFlash[] = [];
	for (let i = 0; i < MUZZLE_CAP; i += 1) {
		const material = makeMaterial(
			new THREE.SpriteMaterial({
				map: muzzleTexture,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				toneMapped: false,
				blending: THREE.AdditiveBlending,
			}),
		);
		const sprite = new THREE.Sprite(material);
		sprite.renderOrder = 12;
		sprite.visible = false;
		scene.add(sprite);
		muzzleFlashes.push({
			material,
			sprite,
			active: false,
			life: 0,
			maxLife: 0.11,
			baseScale: 0.7,
		});
	}
	let muzzleCursor = 0;

	const drawPopup = (popup: Popup, text: string, accent: string) => {
		const { ctx, canvas: popupCanvas, texture } = popup;
		ctx.clearRect(0, 0, popupCanvas.width, popupCanvas.height);
		ctx.fillStyle = "rgba(8, 14, 30, 0.88)";
		ctx.beginPath();
		ctx.roundRect(8, 12, popupCanvas.width - 16, popupCanvas.height - 24, 28);
		ctx.fill();
		ctx.lineWidth = 7;
		ctx.strokeStyle = accent;
		ctx.stroke();
		ctx.fillStyle = PURE_WHITE;
		let fontSize = text.length <= 6 ? 54 : text.length <= 11 ? 42 : 32;
		ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
		while (fontSize > 20 && ctx.measureText(text).width > 330) {
			fontSize -= 2;
			ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
		}
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(text, popupCanvas.width / 2, popupCanvas.height / 2, 330);
		texture.needsUpdate = true;
	};

	const spawnPopup = (
		text: string,
		x: number,
		y: number,
		z: number,
		accent: string,
		scale: number,
	) => {
		const popup = popupPool[popupCursor];
		popupCursor = (popupCursor + 1) % POPUP_CAP;
		if (!popup) return;
		drawPopup(popup, text, accent);
		popup.active = true;
		popup.life = 0.95;
		popup.maxLife = 0.95;
		popup.baseScale = scale;
		popup.vy = 1.9;
		const distance = Math.max(4, 13.2 - z);
		const factor = scale * (distance / 14);
		const visibleHalf =
			Math.tan((camera.fov * Math.PI) / 360) *
			distance *
			Math.max(0.2, camera.aspect);
		const maxX = Math.max(0, visibleHalf - 1.2 * factor - 0.12);
		popup.sprite.position.set(clamp(x, -maxX, maxX), y, z);
		popup.material.opacity = 1;
		popup.sprite.visible = true;
		popup.sprite.scale.set(2.4 * factor, 0.72 * factor, 1);
	};

	const updatePopups = (dt: number) => {
		for (let i = 0; i < popupPool.length; i += 1) {
			const popup = popupPool[i];
			if (!popup?.active) continue;
			popup.life -= dt;
			if (popup.life <= 0) {
				popup.active = false;
				popup.sprite.visible = false;
				continue;
			}
			if (!reducedMotion) {
				popup.sprite.position.y += popup.vy * dt;
			}
			const ratio = popup.life / popup.maxLife;
			popup.material.opacity = ratio > 0.55 ? 1 : ratio / 0.55;
			const distance = Math.max(4, 13.2 - popup.sprite.position.z);
			const factor = reducedMotion
				? popup.baseScale * (distance / 14)
				: popup.baseScale * (distance / 14) * (1.12 - ratio * 0.12);
			popup.sprite.scale.set(2.4 * factor, 0.72 * factor, 1);
		}
	};

	const resetPopups = () => {
		for (const popup of popupPool) {
			popup.active = false;
			popup.sprite.visible = false;
		}
	};

	const spawnMuzzleFlash = (
		x: number,
		y: number,
		z: number,
		scale: number,
		gold: boolean,
	) => {
		const flash = muzzleFlashes[muzzleCursor];
		muzzleCursor = (muzzleCursor + 1) % MUZZLE_CAP;
		if (!flash) return;
		flash.active = true;
		flash.life = 0.11;
		flash.maxLife = 0.11;
		flash.baseScale = scale;
		flash.material.color.set(gold ? "#ffb300" : "#fff3b0");
		flash.material.opacity = reducedMotion ? 0.35 : 1;
		flash.sprite.position.set(x, y, z);
		flash.sprite.scale.set(scale, scale, 1);
		flash.sprite.visible = true;
	};

	const updateMuzzleFlashes = (dt: number) => {
		for (let i = 0; i < muzzleFlashes.length; i += 1) {
			const flash = muzzleFlashes[i];
			if (!flash?.active) continue;
			flash.life -= dt;
			if (flash.life <= 0) {
				flash.active = false;
				flash.sprite.visible = false;
				continue;
			}
			const ratio = flash.life / flash.maxLife;
			const size = flash.baseScale * (1.25 - ratio * 0.45);
			flash.sprite.scale.set(size, size, 1);
			flash.material.opacity = (reducedMotion ? 0.35 : 1) * ratio;
		}
	};

	const resetMuzzleFlashes = () => {
		for (const flash of muzzleFlashes) {
			flash.active = false;
			flash.sprite.visible = false;
		}
	};

	const particleColors = {
		yellow: new THREE.Color("#ffe14d"),
		orange: new THREE.Color(ACCENT_ORANGE),
		red: new THREE.Color("#ff4d5e"),
		green: new THREE.Color(ACCENT_GREEN),
		cyan: new THREE.Color("#6fe3ff"),
		lime: new THREE.Color(RAPID_LIME),
		violet: new THREE.Color(MAGNET_VIOLET),
		white: new THREE.Color(PURE_WHITE),
		gold: new THREE.Color(ACCENT_GOLD),
		steel: new THREE.Color("#c9d6e6"),
	};

	let phase: GamePhase = "ready";
	let stage = 1;
	let score = 0;
	let squad = META_BASE_SQUAD;
	let fireRate = META_BASE_FIRE_RATE;
	let damage = META_BASE_DAMAGE;
	let pendingCoins = 0;
	let runCoinsEarned = 0;
	let runEnemiesDefeated = 0;
	let runCratesBroken = 0;
	let runPeakCombo = 0;
	let muted = false;
	let hitstopTimer = 0;
	let finaleTimer = 0;
	let slamTelegraphTimer = 0;
	let slamFlashTimer = 0;
	let slamLaneX = 0;
	let shockwaveTimer = 0;
	let hazardTimer = 0;
	let hazardSerial = 0;
	let upgrades: MetaUpgradeLevels = { squad: 0, fireRate: 0, damage: 0 };
	let skillBonuses: SkillBonuses = { ...DEFAULT_SKILL_BONUSES };
	const activePerks = new Set<RunPerkId>();
	let vampireKills = 0;
	let playerX = 0;
	let targetX = 0;
	let elapsed = 0;
	let stageTime = 0;
	let gateTimer = 0;
	let barrelTimer = 0;
	let waveTimer = 0;
	let fireAccum = 0;
	let shake = 0;
	const raiseShake = (amount: number) => {
		shake = Math.min(MAX_SHAKE, Math.max(shake, amount));
	};
	const triggerShockwave = (x: number, z: number, color: string) => {
		if (!Number.isFinite(x) || !Number.isFinite(z)) return;
		shockwaveTimer = SHOCKWAVE_DURATION;
		shockwaveRing.position.set(x, 0.09, z);
		shockwaveRing.scale.set(0.6, 1, 0.6);
		shockwaveMaterial.color.set(color);
		shockwaveMaterial.opacity = 0.95;
		shockwaveRing.visible = true;
	};
	const resetHazardGlow = () => {
		sawTeethMaterial.emissiveIntensity = 0.95;
		sawBodyMaterial.emissiveIntensity = 0.5;
		hazardMaterial.emissiveIntensity = 0.55;
	};
	let toast = "";
	let toastId = 0;
	let toastTimer = 0;
	let stageBanner = "";
	let stageBannerId = 0;
	let stageBannerTimer = 0;
	let hurtId = 0;
	let hudTimer = 0;
	let bulletCount = 0;
	let bulletOverdrive = false;
	let combo = 0;
	let comboTimer = 0;
	let hordeTimer = 0;
	let multiKillTimer = 0;
	let multiKillCount = 0;
	let fever = 0;
	let overdriveTimer = 0;
	let weaponTier: WeaponTier = 0;
	let weaponPoints = 0;
	let popupCooldown = 0;
	let specialCrateCounter = 0;
	let shieldTimer = 0;
	let rapidTimer = 0;
	let magnetTimer = 0;
	let squadLean = 0;
	let squadRecoil = 0;
	let evolveFovKick = 0;
	let bossEnragePulse = 0;
	let squadEvolveTimer = 0;
	let squadTintState = 0;
	let squadPaletteTier: WeaponTier | -1 = -1;
	let soldierGearTier: WeaponTier | -1 = -1;
	let ringTintState = 0;
	let resizeObserver: ResizeObserver | null = null;
	let lastFrame = performance.now();
	let dragging = false;
	let dragPointerId = -1;
	let dragStartX = 0;
	let dragStartTarget = 0;
	let dragSpan = 220;
	let reticleOpacity = 0;

	const keys = { left: false, right: false };
	const clearSteering = () => {
		keys.left = false;
		keys.right = false;
	};
	const releaseDrag = () => {
		if (!dragging && dragPointerId < 0) return;
		const pointerId = dragPointerId;
		dragging = false;
		dragPointerId = -1;
		if (pointerId < 0) return;
		try {
			canvas.releasePointerCapture(pointerId);
		} catch {
			dragging = false;
		}
	};
	const clearReticle = () => {
		reticleOpacity = 0;
		reticleMaterial.opacity = 0;
		reticle.visible = false;
	};
	const bulletX = new Float32Array(BULLET_CAP);
	const bulletZ = new Float32Array(BULLET_CAP);
	const bulletVx = new Float32Array(BULLET_CAP);
	const bulletDamage = new Float32Array(BULLET_CAP);
	const bulletRadius = new Float32Array(BULLET_CAP);
	const bulletTier = new Uint8Array(BULLET_CAP);
	const chainBomberX = new Float32Array(ENEMY_CAP);
	const chainBomberZ = new Float32Array(ENEMY_CAP);
	const paintBullet = (index: number) => {
		bulletMesh.setColorAt(
			index,
			bulletTintFor(bulletTier[index] ?? 0, bulletOverdrive),
		);
		if (bulletMesh.instanceColor) {
			bulletMesh.instanceColor.needsUpdate = true;
		}
	};
	const enemies: Enemy[] = [];
	const gates: Gate[] = [];
	const barrels: Barrel[] = [];
	const pickups: Pickup[] = [];
	const hazards: Hazard[] = [];
	for (let i = 0; i < HAZARD_CAP; i += 1) {
		hazards.push({
			active: false,
			x: 0,
			z: 0,
			centerX: 0,
			amplitude: 1.5,
			slideSpeed: 1.4,
			phase: 0,
			hit: false,
			saw: false,
		});
	}

	const SPAWN_Z_GAP = 3.5;
	const pickSpawnZ = (range: number, gap: number): number => {
		let candidate = SPAWN_Z - Math.random() * range;
		for (let attempt = 0; attempt < 6; attempt += 1) {
			const z = SPAWN_Z - Math.random() * range;
			let blocked = false;
			for (const gate of gates) {
				if (Math.abs(gate.z - z) < gap) {
					blocked = true;
					break;
				}
			}
			if (!blocked) {
				for (const barrel of barrels) {
					if (Math.abs(barrel.z - z) < gap) {
						blocked = true;
						break;
					}
				}
			}
			if (!blocked) {
				for (const hazard of hazards) {
					if (hazard.active && Math.abs(hazard.z - z) < gap) {
						blocked = true;
						break;
					}
				}
			}
			candidate = z;
			if (!blocked) return candidate;
		}
		return candidate;
	};

	const clamp01 = (value: number): number => {
		if (!Number.isFinite(value)) return 0;
		return Math.max(0, Math.min(1, value));
	};

	const comboWindowDuration = () => COMBO_WINDOW * skillBonuses.comboWindowMult;

	const overdriveDuration = () =>
		OVERDRIVE_DURATION *
		skillBonuses.overdriveDurationMult *
		(activePerks.has("overdrive-fuel") ? 1.35 : 1);

	const startingSquad = (levels: MetaUpgradeLevels) =>
		clamp(
			Math.round(metaStartSquad(levels) * skillBonuses.startSquadMult) +
				skillBonuses.startSquad,
			1,
			SQUAD_CAP,
		);

	const startingFireRate = (levels: MetaUpgradeLevels) =>
		clamp(
			metaStartFireRate(levels) * skillBonuses.fireRateMult,
			MIN_FIRE_RATE,
			MAX_FIRE_RATE,
		);

	const startingDamage = (levels: MetaUpgradeLevels) =>
		clamp(
			metaStartDamage(levels) * skillBonuses.damageMult,
			MIN_DAMAGE,
			MAX_DAMAGE,
		);

	const runCritChance = (overdrive: boolean): number => {
		const base = overdrive ? 0.4 : 0.15;
		const perk = activePerks.has("crit-surge") ? 0.15 : 0;
		return clamp01(base + skillBonuses.critChance + perk);
	};

	const emitHud = () => {
		const stageProgress =
			phase === "won"
				? 1
				: phase === "ready"
					? 0
					: clamp01(stageTime / bossTimeForStage(stage));
		options.onHud({
			phase,
			stage,
			score: Math.floor(score),
			squad: Math.floor(squad),
			fireRate: Math.round(fireRate * 100) / 100,
			damage: Math.round(damage * 100) / 100,
			bossHp: Math.max(0, Math.ceil(boss.hp)),
			bossMaxHp: Math.ceil(boss.maxHp),
			bossActive: boss.active,
			hurtId,
			toast,
			toastId,
			stageBanner,
			stageBannerId,
			combo,
			comboMultiplier: comboBoost(),
			comboRatio:
				comboTimer > 0 ? clamp01(comboTimer / comboWindowDuration()) : 0,
			fever: clamp01(
				overdriveTimer > 0
					? clamp01(overdriveTimer / overdriveDuration())
					: fever,
			),
			overdrive: overdriveTimer > 0,
			weaponTier,
			stageProgress,
			biome: biomeForStage(stage).name,
			pendingCoins,
			enemiesDefeated: runEnemiesDefeated,
			cratesBroken: runCratesBroken,
			peakCombo: runPeakCombo,
			peakComboMultiplier: Math.min(
				COMBO_MAX,
				1 + Math.floor(runPeakCombo / COMBO_STEP),
			),
			runCoinsEarned,
			shield: Math.max(0, Math.round(shieldTimer * 100) / 100),
			rapidFire: Math.max(0, Math.round(rapidTimer * 100) / 100),
			magnet: Math.max(0, Math.round(magnetTimer * 100) / 100),
		});
	};

	const showToast = (text: string) => {
		toast = text;
		toastId += 1;
		toastTimer = 1.7;
		emitHud();
	};

	const LABEL_POOL_CAP = 8;
	const labelPool: Label[] = [];

	const makeLabel = (): Label => {
		const reused = labelPool.pop();
		if (reused) return reused;
		const labelCanvas = document.createElement("canvas");
		labelCanvas.width = 320;
		labelCanvas.height = 128;
		const ctx = labelCanvas.getContext("2d");
		if (!ctx) throw new Error("2D canvas context unavailable");
		const texture = new THREE.CanvasTexture(labelCanvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		const material = new THREE.SpriteMaterial({
			map: texture,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			toneMapped: false,
		});
		const sprite = new THREE.Sprite(material);
		sprite.renderOrder = 10;
		return { canvas: labelCanvas, ctx, texture, material, sprite };
	};

	const drawLabel = (label: Label, text: string, accent: string) => {
		const { ctx, canvas: labelCanvas, texture } = label;
		ctx.clearRect(0, 0, labelCanvas.width, labelCanvas.height);
		ctx.fillStyle = "rgba(9, 16, 32, 0.88)";
		ctx.beginPath();
		ctx.roundRect(10, 14, 300, 100, 26);
		ctx.fill();
		ctx.lineWidth = 8;
		ctx.strokeStyle = accent;
		ctx.stroke();
		ctx.fillStyle = PURE_WHITE;
		let fontSize = text.length > 8 ? 44 : 54;
		ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
		while (fontSize > 20 && ctx.measureText(text).width > 284) {
			fontSize -= 2;
			ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
		}
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(text, 160, 66, 284);
		texture.needsUpdate = true;
	};

	const disposeLabelResources = (label: Label) => {
		label.texture.dispose();
		label.material.dispose();
	};

	const disposeLabel = (label: Label) => {
		label.sprite.removeFromParent();
		if (labelPool.length >= LABEL_POOL_CAP) {
			disposeLabelResources(label);
			return;
		}
		labelPool.push(label);
	};

	const spawnParticles = (
		x: number,
		y: number,
		z: number,
		count: number,
		tint: THREE.Color,
		speed: number,
		lift: number,
		lifeMultiplier = 1,
		sizeMultiplier = 1,
	) => {
		if (
			!Number.isFinite(count) ||
			count <= 0 ||
			!Number.isFinite(x) ||
			!Number.isFinite(y) ||
			!Number.isFinite(z) ||
			!Number.isFinite(speed) ||
			!Number.isFinite(lift)
		) {
			return;
		}
		const lifeScale =
			Number.isFinite(lifeMultiplier) && lifeMultiplier > 0
				? lifeMultiplier
				: 1;
		const sizeScale =
			Number.isFinite(sizeMultiplier) && sizeMultiplier > 0
				? sizeMultiplier
				: 1;
		const requested = reducedMotion ? Math.ceil(count * 0.6) : Math.ceil(count);
		const spawnCount = Math.min(PARTICLE_CAP, Math.max(1, requested));
		const motionScale = reducedMotion ? 0.6 : 1;
		for (let n = 0; n < spawnCount; n += 1) {
			const index = particleCursor;
			particleCursor = (particleCursor + 1) % PARTICLE_CAP;
			particleX[index] = x;
			particleY[index] = y;
			particleZ[index] = z;
			const angle = Math.random() * Math.PI * 2;
			const magnitude = speed * motionScale * (0.4 + Math.random() * 0.8);
			particleVx[index] = Math.cos(angle) * magnitude;
			particleVz[index] = Math.sin(angle) * magnitude;
			particleVy[index] = lift * motionScale * (0.5 + Math.random());
			const life = (0.32 + Math.random() * 0.34) * lifeScale;
			particleLife[index] = life;
			particleMaxLife[index] = life;
			particleSize[index] = (0.6 + Math.random() * 0.9) * sizeScale;
			particleAlive[index] = 1;
			particleMesh.setColorAt(index, tint);
		}
		if (particleMesh.instanceColor)
			particleMesh.instanceColor.needsUpdate = true;
		particleDirty = true;
	};

	const resetParticles = () => {
		for (let i = 0; i < PARTICLE_CAP; i += 1) {
			particleAlive[i] = 0;
			particleLife[i] = 0;
			writeInstanceTransform(particleMatrixArray, i, 0, -50, 0, 0, 0);
		}
		particleCursor = 0;
		particleDirty = false;
		particleMesh.count = 0;
		particleMesh.instanceMatrix.needsUpdate = true;
	};

	const spawnVictoryFountain = () => {
		const count = Number.isFinite(squad)
			? Math.min(Math.max(1, Math.floor(squad)), SQUAD_CAP)
			: 1;
		const rows = Math.max(1, Math.ceil(count / SQUAD_COLS));
		const halfWidth = ((SQUAD_COLS - 1) * SQUAD_GAP_X) / 2 + 0.22;
		const frontZ = SQUAD_FRONT_Z - 0.1;
		const backZ = SQUAD_FRONT_Z + (rows - 1) * SQUAD_GAP_Z + 0.1;
		const spanZ = Math.max(0.25, backZ - frontZ);
		const burst = reducedMotion ? 4 : 8;
		const centerBurst = reducedMotion ? 7 : 14;
		for (let side = -1; side <= 1; side += 2) {
			for (let lane = 0; lane < 4; lane += 1) {
				const t = lane / 3;
				const slot = (lane + (side > 0 ? 1 : 0)) % 3;
				const tint =
					slot === 0
						? particleColors.gold
						: slot === 1
							? particleColors.cyan
							: victoryBiomeColor;
				spawnParticles(
					playerX + side * (halfWidth + 0.3),
					1.0,
					frontZ + t * spanZ,
					burst,
					tint,
					7.2,
					11.5,
					3.0,
					1.65,
				);
			}
		}
		const centerZ = frontZ + spanZ * 0.5;
		spawnParticles(
			playerX,
			1.3,
			centerZ,
			centerBurst,
			particleColors.gold,
			4.5,
			15.5,
			2.8,
			1.7,
		);
		spawnParticles(
			playerX,
			1.3,
			centerZ,
			centerBurst,
			particleColors.cyan,
			4.0,
			14.5,
			2.8,
			1.7,
		);
		spawnParticles(
			playerX,
			1.3,
			centerZ,
			centerBurst,
			victoryBiomeColor,
			4.2,
			16.2,
			2.7,
			1.7,
		);
	};

	const comboBoost = (): number =>
		Number.isFinite(combo)
			? Math.min(COMBO_MAX, 1 + Math.floor(combo / COMBO_STEP))
			: 1;

	const vibrate = (pattern: number | number[]) => {
		if (reducedMotion || muted || typeof navigator === "undefined") return;
		if (typeof navigator.vibrate !== "function") return;
		try {
			navigator.vibrate(pattern);
		} catch {
			return;
		}
	};

	const addScore = (amount: number) => {
		if (!Number.isFinite(amount) || amount <= 0) return;
		const base = Number.isFinite(score) ? Math.max(0, score) : 0;
		score = Math.min(Number.MAX_SAFE_INTEGER, base + amount);
	};

	const awardCoins = (amount: number) => {
		if (!Number.isFinite(amount) || amount <= 0) return;
		const multiplier =
			skillBonuses.coinMult * (activePerks.has("coin-fever") ? 1.3 : 1);
		const coins = Math.round(amount * multiplier);
		pendingCoins = Math.min(Number.MAX_SAFE_INTEGER, pendingCoins + coins);
		runCoinsEarned = Math.min(Number.MAX_SAFE_INTEGER, runCoinsEarned + coins);
	};

	const setOverdriveVisual = (active: boolean) => {
		bulletOverdrive = active;
		for (let i = 0; i < bulletCount; i += 1) paintBullet(i);
	};

	const startOverdrive = () => {
		if (overdriveTimer > 0) return;
		overdriveTimer = overdriveDuration();
		fever = 0;
		setOverdriveVisual(true);
		awardBadge("overdrive");
		sfx.overdrive();
		showToast("Overdrive!");
		spawnPopup("OVERDRIVE", playerX, 2.4, PLAYER_Z - 1.1, ACCENT_AMBER, 1.3);
		spawnParticles(
			playerX,
			1.2,
			PLAYER_Z - 0.6,
			reducedMotion ? 10 : 24,
			particleColors.yellow,
			5.5,
			3.4,
		);
		triggerShockwave(playerX, PLAYER_Z - 0.7, ACCENT_GOLD);
		raiseShake(0.32);
		emitHud();
	};

	const triggerComboMilestone = (milestone: number) => {
		const bonus = milestone >= 50 ? 300 : milestone >= 25 ? 150 : 50;
		addScore(bonus);
		const big = milestone >= 50;
		spawnPopup(
			`COMBO ${milestone}!`,
			playerX,
			2.4,
			PLAYER_Z - 1.05,
			milestone === 10
				? ACCENT_WARM
				: milestone === 25
					? ACCENT_ORANGE
					: DANGER_RED,
			milestone === 10 ? 1.15 : milestone === 25 ? 1.35 : 1.55,
		);
		spawnPopup(
			`+${bonus}`,
			playerX,
			3,
			PLAYER_Z - 1.15,
			ACCENT_WARM,
			milestone === 10 ? 0.72 : 0.9,
		);
		spawnParticles(
			playerX,
			1,
			PLAYER_Z - 0.8,
			big ? 26 : milestone === 25 ? 18 : 12,
			particleColors.yellow,
			big ? 5.2 : 4.4,
			3,
		);
		spawnParticles(
			playerX,
			1,
			PLAYER_Z - 0.8,
			big ? 14 : 8,
			particleColors.orange,
			big ? 4.6 : 3.8,
			2.6,
		);
		triggerShockwave(
			playerX,
			PLAYER_Z - 0.8,
			milestone >= 50
				? ACCENT_WARM
				: milestone >= 25
					? ACCENT_FLAME
					: "#7dfcff",
		);
		if (big) {
			sfx.evolve();
			if (!reducedMotion) hitstopTimer = Math.max(hitstopTimer, 0.05);
		} else {
			sfx.gate();
		}
		raiseShake(big ? 0.32 : 0.18);
	};

	const registerCombo = (amount: number, feverGain: number) => {
		if (!Number.isFinite(amount) || amount <= 0) return;
		const safeCombo = Number.isFinite(combo) ? Math.max(0, combo) : 0;
		const previousCombo = safeCombo;
		const nextCombo = safeCombo + amount;
		combo = Number.isFinite(nextCombo) ? nextCombo : safeCombo;
		comboTimer = comboWindowDuration();
		if (combo > runPeakCombo) runPeakCombo = combo;
		if (previousCombo < 10 && combo >= 10) triggerComboMilestone(10);
		if (previousCombo < 25 && combo >= 25) triggerComboMilestone(25);
		if (previousCombo < 50 && combo >= 50) triggerComboMilestone(50);
		if (combo >= 25) awardBadge("combo-25");
		if (overdriveTimer > 0) return;
		const gain = Number.isFinite(feverGain) ? Math.max(0, feverGain) : 0;
		const baseFever = Number.isFinite(fever) ? Math.max(0, fever) : 0;
		fever = Math.min(1, baseFever + gain);
		if (fever >= 1) startOverdrive();
	};

	const addWeaponPoints = (amount: number): WeaponTier | null => {
		if (!Number.isFinite(amount) || amount <= 0) return null;
		if (weaponTier >= 3) return null;
		const basePoints = Number.isFinite(weaponPoints)
			? Math.max(0, weaponPoints)
			: 0;
		const nextPoints = basePoints + amount;
		weaponPoints = Number.isFinite(nextPoints) ? nextPoints : HEAVY_POINTS;
		const nextTier: WeaponTier =
			weaponPoints >= HEAVY_POINTS
				? 3
				: weaponPoints >= TRIPLE_POINTS
					? 2
					: weaponPoints >= TWIN_POINTS
						? 1
						: 0;
		if (nextTier <= weaponTier) return null;
		weaponTier = nextTier;
		const name = WEAPON_TIER_NAMES[weaponTier];
		const accent =
			weaponTier === 3 ? ACCENT_GOLD : weaponTier === 2 ? "#7dfcff" : "#b8ecff";
		const burstColor =
			weaponTier === 3
				? particleColors.yellow
				: weaponTier === 2
					? particleColors.cyan
					: particleColors.white;
		squadEvolveTimer = SQUAD_EVOLVE_DURATION;
		sfx.evolve();
		showToast(`Weapon evolved: ${name}`);
		spawnPopup("EVOLVED!", playerX, 2.95, PLAYER_Z - 1.25, ACCENT_GOLD, 1.25);
		spawnPopup(
			name.toUpperCase(),
			playerX,
			2.25,
			PLAYER_Z - 1.25,
			accent,
			1.12 + weaponTier * 0.04,
		);
		spawnParticles(playerX, 1.1, PLAYER_Z - 0.7, 32, burstColor, 6.4, 3.8);
		spawnParticles(
			playerX,
			1.1,
			PLAYER_Z - 0.7,
			16,
			particleColors.white,
			4.2,
			2.6,
		);
		triggerShockwave(playerX, PLAYER_Z - 0.7, accent);
		if (!reducedMotion) {
			evolveFovKick = 2.2 + weaponTier * 0.45;
			hitstopTimer = Math.max(hitstopTimer, weaponTier === 3 ? 0.07 : 0.05);
		}
		raiseShake(0.3 + weaponTier * 0.05);
		vibrate(weaponTier === 3 ? [18, 24, 18, 24, 36] : [14, 22, 14]);
		emitHud();
		return weaponTier;
	};

	const applyBiome = (stageNumber: number) => {
		const biome = biomeForStage(stageNumber);
		sceneSky.set(biome.sky);
		sceneFog.color.set(biome.fog);
		sceneFog.near = biome.fogNear;
		sceneFog.far = biome.fogFar;
		grassMaterial.color.set(biome.grass);
		roadMaterial.color.set(biome.road);
		curbMaterial.color.set(biome.curb);
		biomeDashColor.set(biome.dash);
		dashMaterial.color.copy(biomeDashColor);
		chevronMaterial.color.copy(biomeDashColor);
		chevronMaterial.opacity = 0.17;
		curbMaterial.emissive.copy(CURB_EMISSIVE_OFF);
		curbMaterial.emissiveIntensity = 0;
		gatePostMaterial.color.set(biome.post);
		sunLight.color.set(biome.sun).lerp(sceneFog.color, 0.1);
		hemiLight.color.set(biome.hemiSky).lerp(sceneSky, 0.14);
		hemiLight.groundColor
			.set(biome.hemiGround)
			.lerp(tempColor.set(biome.grass), 0.18);
		fillLight.color.set(biome.hemiSky).lerp(sceneSky, 0.4);
		victoryBiomeColor
			.set(biome.trees[0] ?? biome.curb)
			.lerp(particleColors.white, 0.15);
		horizonMonolithMaterial.color.set(biome.post).lerp(sceneFog.color, 0.24);
		moteMaterial.color.set(biome.accent).lerp(sceneFog.color, 0.3);
		shaftMaterial.color.set(biome.sun).lerp(tempColor.set(biome.accent), 0.35);
		updateEnvironment(
			biome.sky,
			biome.fog,
			biome.grass,
			biome.dash,
			biome.accent,
		);
		for (let i = 0; i < TREE_COUNT; i += 1) {
			const treeColor = biome.trees[i % biome.trees.length] ?? "#2f9e5f";
			treeMesh.setColorAt(i, tempColor.set(treeColor));
		}
		if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
		for (let i = 0; i < HORIZON_PEAK_COUNT; i += 1) {
			const peakBase = biome.trees[i % biome.trees.length] ?? biome.post;
			const haze = 0.5 + ((i * 13) % 5) * 0.045;
			tempColor.set(peakBase).lerp(sceneFog.color, haze);
			horizonPeakMesh.setColorAt(i, tempColor);
		}
		if (horizonPeakMesh.instanceColor) {
			horizonPeakMesh.instanceColor.needsUpdate = true;
		}
	};

	const gateText = (gate: Gate): string => {
		const safeValue = Number.isFinite(gate.value) ? gate.value : 0;
		if (gate.kind === "squad") {
			const value = Math.round(safeValue);
			return value > 0 ? `+${value}` : `${value}`;
		}
		if (gate.kind === "fire") {
			const rounded = Math.round(safeValue * 100) / 100;
			return `RATE x${(Object.is(rounded, -0) ? 0 : rounded).toFixed(2)}`;
		}
		if (gate.kind === "bonus") {
			const value = Math.round(safeValue);
			return value < 0 ? `LOCK ${value}` : `+${value}`;
		}
		const rounded = Math.round(safeValue * 100) / 100;
		return `DMG x${(Object.is(rounded, -0) ? 0 : rounded).toFixed(2)}`;
	};

	const gateAccent = (gate: Gate): string => {
		const safeValue = Number.isFinite(gate.value) ? gate.value : 0;
		if (gate.kind === "squad") {
			return Math.round(safeValue) >= 0 ? ACCENT_GREEN : DANGER_RED;
		}
		if (gate.kind === "fire") return "#36c5ff";
		if (gate.kind === "bonus") {
			const value = Math.round(safeValue);
			if (value < 0) return "#ff3b4f";
			return value >= 10 ? ACCENT_GOLD : ACCENT_GREEN;
		}
		return ACCENT_ORANGE;
	};

	const refreshGateLabel = (gate: Gate, force = false) => {
		const text = gateText(gate);
		const accent = gateAccent(gate);
		if (!force && text === gate.displayed) return;
		gate.displayed = text;
		gate.panelMaterial.color.set(accent);
		gate.panelMaterial.emissive.set(accent);
		gate.trimMaterial.color.set(accent);
		gate.trimMaterial.emissive.set(accent);
		gate.fieldMaterial.color.set(accent);
		drawLabel(gate.label, text, accent);
	};

	const spawnGate = (kind: GateKind, x: number, z: number, safe = false) => {
		let value = 0;
		let max = 0;
		let step = 0;
		if (kind === "squad") {
			value = safe ? 3 : -(2 + Math.min(stage, 6));
			max = 10;
			step = 0.25;
		} else if (kind === "fire") {
			value = safe ? 1.1 : 0.8;
			max = 2.2;
			step = 0.05;
		} else if (kind === "damage") {
			value = safe ? 1.1 : 0.85;
			max = 2.4;
			step = 0.05;
		} else {
			value = -(4 + Math.min(stage, 3));
			max = 20;
			step = 0.6;
		}
		const panelMaterial = new THREE.MeshStandardMaterial({
			color: 0x39e08a,
			emissive: 0x0c3a22,
			emissiveIntensity: 0.5,
			transparent: true,
			opacity: 0.62,
			roughness: 0.35,
		});
		const trimMaterial = new THREE.MeshStandardMaterial({
			color: 0x39e08a,
			emissive: 0x0c3a22,
			emissiveIntensity: 0.8,
			metalness: 0.35,
			roughness: 0.35,
		});
		const fieldMaterial = new THREE.MeshBasicMaterial({
			color: 0x39e08a,
			transparent: true,
			opacity: 0.2,
			depthWrite: false,
			toneMapped: false,
			blending: THREE.AdditiveBlending,
		});
		const group = new THREE.Group();
		group.position.set(x, 0, z);
		const panel = new THREE.Mesh(gatePanelGeometry, panelMaterial);
		panel.position.y = 1.15;
		group.add(panel);
		const field = new THREE.Mesh(gateEnergyGeometry, fieldMaterial);
		field.position.set(0, 1.15, 0.135);
		group.add(field);
		const trim = new THREE.Mesh(gateTrimGeometry, trimMaterial);
		group.add(trim);
		const postLeft = new THREE.Mesh(gatePillarGeometry, gatePostMaterial);
		postLeft.position.set(-GATE_HALF_WIDTH - 0.12, 1.25, 0);
		group.add(postLeft);
		const postRight = new THREE.Mesh(gatePillarGeometry, gatePostMaterial);
		postRight.position.set(GATE_HALF_WIDTH + 0.12, 1.25, 0);
		group.add(postRight);
		const label = makeLabel();
		label.sprite.position.set(0, 2.95, 0);
		label.sprite.scale.set(2.2, 0.88, 1);
		group.add(label.sprite);
		const gate: Gate = {
			kind,
			value,
			max,
			step,
			x,
			z,
			resolved: false,
			flash: 0,
			dirty: false,
			labelTimer: 0,
			displayed: "",
			comboCharge: 0,
			maxed: false,
			group,
			panelMaterial,
			trimMaterial,
			fieldMaterial,
			label,
		};
		refreshGateLabel(gate, true);
		gates.push(gate);
		scene.add(group);
	};

	const spawnGatePair = () => {
		const z = pickSpawnZ(2, SPAWN_Z_GAP);
		if (Math.random() < RISKY_PAIR_CHANCE) {
			const safeKind =
				GATE_KINDS[Math.floor(Math.random() * GATE_KINDS.length)] ?? "squad";
			const bonusOnLeft = Math.random() < 0.5;
			spawnGate(safeKind, bonusOnLeft ? GATE_X : -GATE_X, z, true);
			spawnGate("bonus", bonusOnLeft ? -GATE_X : GATE_X, z);
			return;
		}
		const first =
			GATE_KINDS[Math.floor(Math.random() * GATE_KINDS.length)] ?? "squad";
		let second =
			GATE_KINDS[Math.floor(Math.random() * GATE_KINDS.length)] ?? "fire";
		if (second === first) {
			const nextIndex = (GATE_KINDS.indexOf(first) + 1) % GATE_KINDS.length;
			second = GATE_KINDS[nextIndex] ?? "damage";
		}
		spawnGate(first, -GATE_X, z);
		spawnGate(second, GATE_X, z);
	};

	const removeGateAt = (index: number) => {
		const gate = gates[index];
		if (!gate) return;
		scene.remove(gate.group);
		gate.panelMaterial.dispose();
		gate.trimMaterial.dispose();
		gate.fieldMaterial.dispose();
		disposeLabel(gate.label);
		gates.splice(index, 1);
	};

	const refreshBarrelLabel = (barrel: Barrel, force = false) => {
		const hp = Math.max(0, Math.ceil(barrel.hp));
		if (!force && hp === barrel.displayedHp) return;
		barrel.displayedHp = hp;
		drawLabel(
			barrel.label,
			barrel.special ? `CORE ${hp}` : `HP ${hp}`,
			ACCENT_GOLD,
		);
	};

	const spawnBarrel = (): boolean => {
		if (barrels.length >= 4) return false;
		specialCrateCounter += 1;
		const special = specialCrateCounter % 2 === 0;
		const x = (Math.random() * 2 - 1) * 2.5;
		const z = pickSpawnZ(6, SPAWN_Z_GAP);
		const hp = Math.round((8 + stage * 5) * (special ? 1.4 : 1));
		const group = new THREE.Group();
		group.position.set(x, 0, z);
		let beacon: THREE.Mesh | null = null;
		if (special) {
			const crate = new THREE.Mesh(coreCrateGeometry, barrelCoreMaterial);
			crate.position.y = 0.44;
			group.add(crate);
			const brackets = new THREE.Mesh(coreBracketGeometry, coreBracketMaterial);
			brackets.position.y = 0.44;
			group.add(brackets);
			beacon = new THREE.Mesh(coreBeaconGeometry, coreBeaconMaterial);
			beacon.position.y = 0.84;
			group.add(beacon);
		} else {
			const body = new THREE.Mesh(barrelBodyGeometry, barrelMaterial);
			body.position.y = 0.46;
			group.add(body);
			const hoops = new THREE.Mesh(barrelHoopGeometry, barrelHoopMaterial);
			hoops.position.y = 0.46;
			group.add(hoops);
		}
		const label = makeLabel();
		label.sprite.position.set(0, 1.55, 0);
		label.sprite.scale.set(1.6, 0.64, 1);
		group.add(label.sprite);
		const barrel: Barrel = {
			x,
			z,
			hp,
			maxHp: hp,
			flash: 0,
			displayedHp: -1,
			special,
			group,
			beacon,
			label,
		};
		refreshBarrelLabel(barrel, true);
		barrels.push(barrel);
		scene.add(group);
		return true;
	};

	const spawnPickup = (
		x: number,
		z: number,
		kind: PickupKind,
		amount: number,
	) => {
		if (
			pickups.length >= PICKUP_CAP ||
			!Number.isFinite(x) ||
			!Number.isFinite(z) ||
			!Number.isFinite(amount) ||
			amount <= 0
		) {
			return;
		}
		pickups.push({
			x: clamp(x, -3.4, 3.4),
			z,
			kind,
			amount,
			age: 0,
			vx: 0,
			vz: 0,
			burst: 0,
			phase: Math.random() * Math.PI * 2,
		});
	};

	const spawnBossCoinShower = (x: number, z: number) => {
		for (let i = 0; i < BOSS_COIN_SHOWER_COUNT; i += 1) {
			if (pickups.length >= PICKUP_CAP) break;
			const angle = (i / BOSS_COIN_SHOWER_COUNT) * Math.PI * 2;
			const radius = 0.2 + (i % 3) * 0.16;
			const speed = 6.8 + (i % 4) * 0.9;
			pickups.push({
				x: clamp(x + Math.cos(angle) * radius, -3.4, 3.4),
				z: z + Math.sin(angle) * radius,
				kind: "coins",
				amount: 3 + (i % 2),
				age: 0,
				vx: Math.cos(angle) * speed,
				vz: Math.sin(angle) * speed,
				burst: 0.42,
				phase: angle * 1.7,
			});
		}
		spawnParticles(x, 1.6, z, 16, particleColors.gold, 8.2, 5.2, 1.9, 1.15);
	};

	const spawnPowerupDrop = (x: number, z: number) => {
		const kind =
			POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)] ??
			"shield";
		spawnPickup(
			clamp(x + (Math.random() * 2 - 1) * 0.5, -3.2, 3.2),
			z,
			kind,
			1,
		);
		const color =
			kind === "shield"
				? particleColors.cyan
				: kind === "rapid"
					? particleColors.lime
					: particleColors.violet;
		spawnParticles(x, 0.9, z, 14, color, 3.8, 2.4);
	};

	const breakBarrel = (index: number) => {
		const barrel = barrels[index];
		if (!barrel) return;
		const special = barrel.special;
		if (special) {
			spawnPickup(barrel.x, barrel.z, "weapon", 3);
		} else {
			const kind =
				OTHER_REWARDS[Math.floor(Math.random() * OTHER_REWARDS.length)] ??
				"coins";
			const amount =
				kind === "squad"
					? 4
					: kind === "fire"
						? 0.35
						: kind === "damage"
							? 0.25
							: 50 * stage;
			spawnPickup(barrel.x, barrel.z, kind, amount);
		}
		if (
			Math.random() <
			(special ? POWERUP_DROP_CORE_CHANCE : POWERUP_DROP_BARREL_CHANCE)
		) {
			spawnPowerupDrop(barrel.x, barrel.z - 0.4);
		}
		registerCombo(special ? 4 : 2, special ? 0.18 : 0.12);
		runCratesBroken += 1;
		vibrate(special ? [16, 28, 22] : 16);
		const gained = Math.round(
			(12 + stage * 3) * (special ? 2 : 1) * comboBoost(),
		);
		addScore(gained);
		awardCoins(special ? 10 : 4);
		spawnPopup(
			special ? "CORE OPEN" : `+${gained}`,
			barrel.x,
			1.7,
			barrel.z,
			special ? ACCENT_GOLD : ACCENT_FLAME,
			special ? 1.05 : 0.9,
		);
		spawnParticles(
			barrel.x,
			0.9,
			barrel.z,
			special ? 24 : 14,
			special ? particleColors.yellow : particleColors.orange,
			special ? 5.5 : 4.5,
			3.5,
		);
		if (special) {
			spawnParticles(
				barrel.x,
				0.8,
				barrel.z,
				10,
				particleColors.orange,
				4,
				2.8,
			);
			spawnParticles(
				barrel.x,
				1.3,
				barrel.z,
				12,
				particleColors.gold,
				6,
				4.8,
				1.3,
				1.15,
			);
			triggerShockwave(barrel.x, barrel.z, ACCENT_WARM);
		}
		sfx.barrel();
		if (special) sfx.evolve();
		raiseShake(special ? 0.5 : 0.34);
		scene.remove(barrel.group);
		disposeLabel(barrel.label);
		barrels.splice(index, 1);
		emitHud();
	};

	const spawnEnemy = (kind: EnemyKind, x: number, z: number) => {
		if (enemies.length >= ENEMY_CAP) return;
		const baseHp = 3 + stage * 1.7;
		const baseSpeed = 3.4 + Math.min(stage, 8) * 0.28;
		let hp = Math.round(baseHp * (0.9 + Math.random() * 0.25));
		let speed = baseSpeed + Math.random() * 0.7;
		let enemyDamage = 1;
		let scale = 1;
		let radius = 0.38;
		if (kind === "scout") {
			hp = Math.max(1, Math.round(baseHp * 0.52 * (0.9 + Math.random() * 0.2)));
			speed = baseSpeed * 1.5 + 1.3;
			scale = 0.78;
			radius = 0.32;
		} else if (kind === "brute") {
			hp = Math.round(baseHp * 3.2 * (0.95 + Math.random() * 0.12));
			speed = baseSpeed * 0.52;
			enemyDamage = 2;
			scale = 1.5;
			radius = 0.46;
		} else if (kind === "swarmer") {
			hp = Math.max(
				1,
				Math.round(baseHp * 0.22 * (0.85 + Math.random() * 0.3)),
			);
			speed = baseSpeed * 1.85 + Math.random() * 0.8;
			scale = 0.62;
			radius = 0.24;
		} else if (kind === "bomber") {
			hp = Math.max(2, Math.round(baseHp * 0.85 * (0.9 + Math.random() * 0.2)));
			speed = baseSpeed * 0.82 + Math.random() * 0.3;
			scale = 0.95;
			radius = 0.36;
		}
		const maxSpawnX = kind === "brute" || kind === "bomber" ? 3.2 : 3.4;
		const spawnX = clamp(x, -maxSpawnX, maxSpawnX);
		enemies.push({
			x: spawnX,
			z,
			hp,
			speed,
			damage: enemyDamage,
			scale,
			flash: 0,
			knockback: 0,
			kind,
			radius,
		});
	};

	const spawnEnemyWave = (): boolean => {
		if (enemies.length >= ENEMY_CAP) return false;
		const count = Math.min(9, 2 + Math.floor(stage * 0.8));
		const scoutChance =
			stage < 2 ? 0.06 : Math.min(0.34, 0.1 + (stage - 2) * 0.045);
		const bruteChance =
			stage < 2 ? 0 : Math.min(0.24, 0.06 + (stage - 2) * 0.035);
		const swarmerChance =
			stage < 1 ? 0 : Math.min(0.42, 0.2 + (stage - 1) * 0.02);
		const bomberChance =
			stage < 2 ? 0 : Math.min(0.2, 0.06 + (stage - 2) * 0.02);
		const baseX = (Math.random() * 2 - 1) * 2.4;
		const formation = Math.random();
		const startZ = SPAWN_Z - Math.random() * 3;
		for (let i = 0; i < count; i += 1) {
			let x =
				formation < 0.45
					? baseX + (i - (count - 1) / 2) * 0.9
					: (Math.random() * 2 - 1) * 3.2;
			x = clamp(x, -3.4, 3.4);
			const roll = Math.random();
			const kind: EnemyKind =
				roll < bruteChance
					? "brute"
					: roll < bruteChance + scoutChance
						? "scout"
						: roll < bruteChance + scoutChance + bomberChance
							? "bomber"
							: roll < bruteChance + scoutChance + bomberChance + swarmerChance
								? "swarmer"
								: "runner";
			if (kind === "swarmer") {
				const z = startZ - i * 0.8 - Math.random() * 1.2;
				for (let p = 0; p < 3; p += 1) {
					spawnEnemy("swarmer", x + (p - 1) * 0.46, z - p * 0.55);
				}
			} else {
				spawnEnemy(kind, x, startZ - i * 0.8 - Math.random() * 1.2);
			}
		}
		return true;
	};

	const triggerHordeRush = () => {
		const count = 12 + Math.min(8, Math.floor(stage * 0.6));
		for (let i = 0; i < count; i += 1) {
			const col = i % 5;
			const row = Math.floor(i / 5);
			const x = clamp(
				(col - 2) * 0.66 + (Math.random() * 0.24 - 0.12),
				-3.3,
				3.3,
			);
			const z = SPAWN_Z - 1 - row * 1 - (row % 2) * 0.45 - Math.random() * 0.3;
			spawnEnemy("swarmer", x, z);
		}
		showToast("HORDE RUSH!");
		if (!reducedMotion) {
			evolveFovKick = Math.max(evolveFovKick, HORDE_FOV_KICK);
		}
		sfx.gate();
	};

	const deactivateHazards = () => {
		for (let i = 0; i < HAZARD_CAP; i += 1) {
			const hazard = hazards[i];
			if (!hazard?.active) continue;
			hazard.active = false;
			hazard.hit = false;
			hideHazardSlot(i);
			hazardMesh.instanceMatrix.needsUpdate = true;
			sawBodyMesh.instanceMatrix.needsUpdate = true;
			sawTeethMesh.instanceMatrix.needsUpdate = true;
		}
	};

	const clearArenaObstacles = () => {
		while (gates.length > 0) removeGateAt(gates.length - 1);
		while (barrels.length > 0) {
			const barrel = barrels.pop();
			if (barrel) {
				scene.remove(barrel.group);
				disposeLabel(barrel.label);
			}
		}
		enemies.length = 0;
		deactivateHazards();
	};

	const spawnBoss = () => {
		if (boss.active) return;
		clearArenaObstacles();
		boss.active = true;
		boss.enraged = false;
		bossEnragePulse = 0;
		const bossHpStage = Math.min(stage, BOSS_HP_STAGE_CAP);
		boss.maxHp = Math.round(
			700 * 1.55 ** (bossHpStage - 1) + bossHpStage * 120,
		);
		boss.hp = boss.maxHp;
		boss.x = 0;
		boss.z = BOSS_TARGET_Z;
		boss.speed = 1.55 + Math.min(stage, 8) * 0.1;
		boss.flash = 0;
		boss.attackTimer = 1.4;
		boss.minionTimer = 2.4;
		boss.slamTimer = 1.8;
		boss.bodyMaterial.color.set("#8f1d33");
		boss.bodyMaterial.emissive.copy(BOSS_BASE_EMISSIVE);
		boss.bodyMaterial.emissiveIntensity = 0.55;
		bossCoreMaterial.color.set(ACCENT_GOLD);
		bossCore.scale.setScalar(1);
		bossShadow.visible = true;
		bossShadow.position.set(0, 0.065, boss.z);
		bossAuraInner.visible = false;
		bossAuraOuter.visible = false;
		bossAuraInnerMaterial.opacity = 0;
		bossAuraOuterMaterial.opacity = 0;
		bossAuraInner.position.set(boss.x, 0.075, boss.z);
		bossAuraOuter.position.set(boss.x, 0.075, boss.z);
		slamTelegraphTimer = 0;
		slamFlashTimer = 0;
		slamLaneGroup.visible = false;
		boss.group.visible = true;
		boss.group.position.set(boss.x, 0, boss.z);
		boss.group.scale.setScalar(1);
		showToast("Stage boss incoming!");
		spawnPopup("BOSS!", boss.x, 2.4, PLAYER_Z - 14, DANGER_RED, 1.95);
		spawnParticles(boss.x, 2.2, boss.z, 26, particleColors.red, 6, 3.8);
		spawnParticles(boss.x, 1.6, boss.z, 16, particleColors.orange, 5, 3.2);
		triggerShockwave(boss.x, boss.z, "#ff8f4a");
		raiseShake(0.55);
		if (!reducedMotion) hitstopTimer = Math.max(hitstopTimer, 0.07);
		vibrate([26, 32, 26, 32, 60]);
		sfx.boss();
		emitHud();
	};

	const collectPickup = (pickup: Pickup) => {
		spawnParticles(
			pickup.x,
			0.6,
			pickup.z,
			reducedMotion ? 2 : 4,
			pickupColors[pickup.kind],
			2.8,
			2.2,
			0.65,
			0.75,
		);
		if (pickup.kind === "squad") {
			squad = Math.min(SQUAD_CAP, squad + Math.round(pickup.amount));
			if (squad >= 50) awardBadge("crowd-50");
			showToast(`Squad +${Math.round(pickup.amount)}`);
		} else if (pickup.kind === "fire") {
			fireRate = Math.min(
				MAX_FIRE_RATE,
				Math.round((fireRate + pickup.amount) * 100) / 100,
			);
			if (addWeaponPoints(1) === null) {
				showToast(`Fire rate +${pickup.amount.toFixed(2)}`);
			}
		} else if (pickup.kind === "damage") {
			damage = Math.min(
				MAX_DAMAGE,
				Math.round((damage + pickup.amount) * 100) / 100,
			);
			if (addWeaponPoints(1) === null) {
				showToast(`Damage +${pickup.amount.toFixed(2)}`);
			}
		} else if (pickup.kind === "shield") {
			shieldTimer = SHIELD_DURATION;
			showToast("Shield active");
			spawnPopup("SHIELD", playerX, 2.05, PLAYER_Z - 1, SHIELD_CYAN, 1);
			spawnParticles(
				pickup.x,
				0.9,
				pickup.z,
				reducedMotion ? 8 : 16,
				particleColors.cyan,
				4.4,
				2.8,
			);
			triggerShockwave(pickup.x, pickup.z, SHIELD_CYAN);
		} else if (pickup.kind === "rapid") {
			rapidTimer = RAPID_FIRE_DURATION;
			showToast("Rapid Fire active");
			spawnPopup("RAPID FIRE", playerX, 2.05, PLAYER_Z - 1, RAPID_LIME, 1);
			spawnParticles(
				pickup.x,
				0.9,
				pickup.z,
				reducedMotion ? 8 : 16,
				particleColors.lime,
				4.4,
				2.8,
			);
			triggerShockwave(pickup.x, pickup.z, RAPID_LIME);
		} else if (pickup.kind === "magnet") {
			magnetTimer = MAGNET_DURATION;
			showToast("Magnet active");
			spawnPopup("MAGNET", playerX, 2.05, PLAYER_Z - 1, MAGNET_VIOLET, 1);
			spawnParticles(
				pickup.x,
				0.9,
				pickup.z,
				reducedMotion ? 8 : 16,
				particleColors.violet,
				4.4,
				2.8,
			);
			triggerShockwave(pickup.x, pickup.z, MAGNET_VIOLET);
		} else if (pickup.kind === "weapon") {
			if (addWeaponPoints(Math.round(pickup.amount)) === null) {
				showToast(`Weapon +${Math.round(pickup.amount)}`);
			}
		} else {
			const boosted = Math.round(pickup.amount * comboBoost());
			addScore(boosted);
			showToast(`+${boosted} score`);
		}
		sfx.pickup();
		emitHud();
	};

	const absorbWithShield = (x: number, z: number): boolean => {
		if (shieldTimer <= 0) return false;
		shieldTimer = 0;
		raiseShake(0.3);
		sfx.gate();
		vibrate(14);
		spawnParticles(
			x,
			0.8,
			z,
			reducedMotion ? 8 : 18,
			particleColors.cyan,
			4.4,
			2.8,
		);
		triggerShockwave(playerX, PLAYER_Z - 0.7, SHIELD_CYAN);
		spawnPopup("SHIELD BLOCK", x, 2, z, SHIELD_CYAN, 0.98);
		emitHud();
		return true;
	};

	const applyGate = (gate: Gate) => {
		const gateValue = Number.isFinite(gate.value) ? gate.value : 0;
		const multiplier = gateValue > 0 ? gateValue : 1;
		const negative = gateValue < 0;
		if (negative) {
			sfx.hit();
		} else {
			sfx.gate();
		}
		vibrate(14);
		registerCombo(2, 0.1);
		spawnParticles(
			gate.x,
			1.2,
			PLAYER_Z,
			negative ? 8 : 18,
			negative ? particleColors.red : particleColors.green,
			negative ? 3.6 : 4.4,
			2.8,
		);
		if (gateValue > 0) {
			spawnParticles(
				gate.x,
				0.9,
				gate.z,
				reducedMotion ? 6 : 16,
				gate.panelMaterial.color,
				reducedMotion ? 0.8 : 1.6,
				reducedMotion ? 5.5 : 9.5,
				0.85,
				0.9,
			);
			triggerShockwave(gate.x, gate.z, gateAccent(gate));
		} else if (negative) {
			hurtId += 1;
			raiseShake(0.16);
			spawnParticles(
				gate.x,
				0.75,
				gate.z,
				reducedMotion ? 3 : 6,
				particleColors.orange,
				2.6,
				4.2,
				0.7,
				0.85,
			);
		}
		let bigUpgrade = false;
		let popupText = "";
		let popupAccent = ACCENT_GREEN;
		if (gate.kind === "squad") {
			const delta = Math.round(gateValue);
			squad = clamp(squad + delta, 1, SQUAD_CAP);
			popupText =
				delta === 0 ? "SQUAD 0" : delta > 0 ? `+${delta}` : `${delta}`;
			popupAccent = delta >= 0 ? ACCENT_GREEN : DANGER_RED;
			bigUpgrade = delta >= 5;
			showToast(
				delta === 0
					? "Squad unchanged"
					: delta > 0
						? `Squad +${delta}`
						: `Squad ${delta}`,
			);
		} else if (gate.kind === "fire") {
			fireRate = clamp(fireRate * multiplier, MIN_FIRE_RATE, MAX_FIRE_RATE);
			popupText = `${gateValue >= 1 ? "+" : ""}FIRE x${multiplier.toFixed(2)}`;
			popupAccent = gateValue >= 1 ? "#36c5ff" : DANGER_RED;
			bigUpgrade = gateValue >= 1.5;
			if (addWeaponPoints(1) === null) {
				showToast(`Fire rate x${multiplier.toFixed(2)}`);
			}
		} else if (gate.kind === "bonus") {
			const delta = Math.round(gateValue);
			squad = clamp(squad + delta, 1, SQUAD_CAP);
			popupText = delta === 0 ? "LOCK 0" : delta > 0 ? `+${delta}` : `${delta}`;
			popupAccent =
				delta >= 10 ? ACCENT_GOLD : delta > 0 ? ACCENT_GREEN : DANGER_RED;
			bigUpgrade = delta >= 5;
			showToast(
				delta === 0
					? "Locked gate"
					: delta > 0
						? `Bonus squad +${delta}`
						: `Squad ${delta}`,
			);
			if (delta >= 10) {
				registerCombo(2, 0.05);
				addWeaponPoints(1);
			}
		} else {
			damage = clamp(damage * multiplier, MIN_DAMAGE, MAX_DAMAGE);
			popupText = `${gateValue >= 1 ? "+" : ""}DMG x${multiplier.toFixed(2)}`;
			popupAccent = gateValue >= 1 ? ACCENT_ORANGE : DANGER_RED;
			bigUpgrade = gateValue >= 1.5;
			if (addWeaponPoints(1) === null) {
				showToast(`Damage x${multiplier.toFixed(2)}`);
			}
		}
		if (squad >= 50) awardBadge("crowd-50");
		if (gateValue >= 1) {
			const baseScore = gate.kind === "bonus" ? 40 + stage * 8 : 18 + stage * 4;
			addScore(Math.round(baseScore * comboBoost()));
		}
		spawnPopup(
			popupText,
			playerX,
			2.1,
			PLAYER_Z - 0.8,
			popupAccent,
			bigUpgrade ? 1.1 : 0.95,
		);
		raiseShake(bigUpgrade ? 0.45 : 0.26);
		emitHud();
	};

	const endStage = (outcome: "won" | "lost") => {
		if (phase !== "playing") return;
		const earnedCoins = pendingCoins;
		pendingCoins = 0;
		phase = outcome === "won" ? "won" : "lost";
		finaleTimer = 0;
		clearSteering();
		releaseDrag();
		clearReticle();
		shake = 0;
		hurtId = 0;
		vibrate(outcome === "won" ? [16, 36, 16, 36, 56] : [44, 48, 84]);
		combo = 0;
		comboTimer = 0;
		hordeTimer = 0;
		multiKillTimer = 0;
		multiKillCount = 0;
		fever = 0;
		overdriveTimer = 0;
		hitstopTimer = 0;
		slamTelegraphTimer = 0;
		slamFlashTimer = 0;
		slamLaneGroup.visible = false;
		resetMuzzleFlashes();
		resetPopups();
		resetParticles();
		boss.active = false;
		boss.enraged = false;
		bossShadow.visible = false;
		bossAuraInner.visible = false;
		bossAuraOuter.visible = false;
		bossAuraInnerMaterial.opacity = 0;
		bossAuraOuterMaterial.opacity = 0;
		shieldTimer = 0;
		rapidTimer = 0;
		magnetTimer = 0;
		squadLean = 0;
		squadRecoil = 0;
		evolveFovKick = 0;
		squadEvolveTimer = 0;
		buffRing.visible = false;
		setOverdriveVisual(false);
		shockwaveTimer = 0;
		shockwaveMaterial.opacity = 0;
		shockwaveRing.visible = false;
		resetHazardGlow();
		if (outcome === "won") {
			addScore(250 + stage * 150);
			sfx.win();
			clearStageEntities();
			if (stage >= 5) awardBadge("stage-5");
			if (stage === 1) awardBadge("first-blood");
		} else {
			sfx.lose();
		}
		emitHud();
		const result: StageResult = {
			outcome,
			stage,
			score: Math.floor(score),
			coins: earnedCoins,
			enemiesDefeated: runEnemiesDefeated,
			cratesBroken: runCratesBroken,
			peakCombo: runPeakCombo,
		};
		options.onStageEnd(result);
	};

	const clearStageEntities = () => {
		clearArenaObstacles();
		pickups.length = 0;
		bodyMesh.count = 0;
		plateMesh.count = 0;
		headMesh.count = 0;
		visorMesh.count = 0;
		weaponBodyMesh.count = 0;
		weaponBarrelMesh.count = 0;
		pauldronMesh.count = 0;
		syncInstanceLayers(runnerLayers, 0);
		syncInstanceLayers(scoutLayers, 0);
		syncInstanceLayers(bruteLayers, 0);
		syncInstanceLayers(swarmerLayers, 0);
		syncInstanceLayers(bomberLayers, 0);
		bulletMesh.count = 0;
		pickupMesh.count = 0;
		particleMesh.count = 0;
		hazardMesh.count = 0;
		sawBodyMesh.count = 0;
		sawTeethMesh.count = 0;
		bulletCount = 0;
		boss.active = false;
		boss.hp = 0;
		boss.maxHp = 0;
		boss.flash = 0;
		boss.enraged = false;
		bossEnragePulse = 0;
		boss.slamTimer = 0;
		boss.bodyMaterial.color.set("#8f1d33");
		boss.bodyMaterial.emissive.copy(BOSS_BASE_EMISSIVE);
		boss.bodyMaterial.emissiveIntensity = 0.55;
		bossCoreMaterial.color.set(ACCENT_GOLD);
		bossCore.scale.setScalar(1);
		boss.group.visible = false;
		bossShadow.visible = false;
		shadowMesh.count = 0;
		bossAuraInner.visible = false;
		bossAuraOuter.visible = false;
		bossAuraInnerMaterial.opacity = 0;
		bossAuraOuterMaterial.opacity = 0;
		slamTelegraphTimer = 0;
		slamFlashTimer = 0;
		slamLaneGroup.visible = false;
		hitstopTimer = 0;
		shockwaveTimer = 0;
		shockwaveMaterial.opacity = 0;
		shockwaveRing.visible = false;
	};

	const startBossFinale = () => {
		if (finaleTimer > 0) return;
		const bossX = boss.x;
		const bossZ = boss.z;
		boss.hp = 0;
		boss.active = false;
		boss.group.visible = false;
		bossShadow.visible = false;
		clearStageEntities();
		finaleTimer = FINALE_DURATION;
		hitstopTimer = 0;
		triggerShockwave(bossX, bossZ, ACCENT_WARM);
		spawnParticles(
			bossX,
			1.8,
			bossZ,
			48,
			particleColors.orange,
			7,
			5,
			1.4,
			1.35,
		);
		spawnParticles(bossX, 1.2, bossZ, 32, particleColors.red, 6, 4, 1.5, 1.3);
		spawnParticles(
			bossX,
			1.6,
			bossZ,
			20,
			particleColors.yellow,
			5.5,
			4.5,
			1.7,
			1.4,
		);
		spawnParticles(bossX, 2, bossZ, 18, particleColors.gold, 8.5, 6, 1.8, 1.4);
		spawnBossCoinShower(bossX, bossZ);
		spawnVictoryFountain();
		spawnPopup("BOSS DOWN", bossX, 3.4, bossZ, ACCENT_GOLD, 1.35);
		sfx.barrel();
		shake = Math.max(shake, BOSS_FINALE_SHAKE);
		vibrate([30, 40, 30, 40, 90]);
		addScore(Math.round((400 * stage + 200) * comboBoost()));
		awardCoins(40 + stage * 10);
		emitHud();
	};

	const beginStage = () => {
		stageTime = 0;
		gateTimer = 2.0;
		barrelTimer = 3.6;
		waveTimer = 1.2;
		hordeTimer = stage === 1 ? 9 : Math.max(7, 11 - stage * 0.15);
		multiKillTimer = 0;
		multiKillCount = 0;
		fireAccum = 0;
		toast = "";
		toastTimer = 0;
		shake = 0;
		hurtId = 0;
		combo = 0;
		comboTimer = 0;
		fever = 0;
		overdriveTimer = 0;
		popupCooldown = 0;
		hitstopTimer = 0;
		finaleTimer = 0;
		hazardTimer = stage === 1 ? 12 : Math.max(4, 9 - stage * 0.8);
		hazardSerial = 0;
		shockwaveTimer = 0;
		shockwaveMaterial.opacity = 0;
		shockwaveRing.visible = false;
		resetHazardGlow();
		shieldTimer = activePerks.has("shield-charge") ? SHIELD_DURATION : 0;
		rapidTimer = 0;
		magnetTimer = 0;
		squadLean = 0;
		squadRecoil = 0;
		evolveFovKick = 0;
		squadEvolveTimer = 0;
		buffRing.visible = false;
		setOverdriveVisual(false);
		resetPopups();
		resetMuzzleFlashes();
		resetParticles();
		clearStageEntities();
		const biome = biomeForStage(stage);
		applyBiome(stage);
		triggerShockwave(playerX, PLAYER_Z - 0.7, biome.accent);
		spawnParticles(
			playerX,
			0.9,
			PLAYER_Z - 0.7,
			10,
			tempColor.set(biome.accent),
			3.2,
			2.4,
		);
		sfx.gate();
		stageBanner = `Stage ${stage} · ${biome.name}`;
		stageBannerId += 1;
		stageBannerTimer = 1.8;
		if (stage >= 5) awardBadge("stage-5");
		phase = "playing";
		emitHud();
	};

	const startRun = (startStage = 1) => {
		if (phase === "playing") return;
		if (phase === "paused") {
			const earnedCoins = pendingCoins;
			pendingCoins = 0;
			options.onStageEnd({
				outcome: "lost",
				stage,
				score: Math.floor(score),
				coins: earnedCoins,
				enemiesDefeated: runEnemiesDefeated,
				cratesBroken: runCratesBroken,
				peakCombo: runPeakCombo,
			});
		}
		options.onRunStarted();
		stage = Number.isFinite(startStage)
			? Math.max(1, Math.floor(startStage))
			: 1;
		activePerks.clear();
		vampireKills = 0;
		score = 0;
		squad = startingSquad(upgrades);
		fireRate = startingFireRate(upgrades);
		damage = startingDamage(upgrades);
		pendingCoins = 0;
		runCoinsEarned = 0;
		runEnemiesDefeated = 0;
		runCratesBroken = 0;
		runPeakCombo = 0;
		weaponTier = 0;
		weaponPoints = 0;
		soldierGearTier = -1;
		specialCrateCounter = 0;
		playerX = 0;
		targetX = 0;
		squadZoom = 0;
		clearSteering();
		releaseDrag();
		sfx.resume();
		beginStage();
		if (skillBonuses.startShield) {
			shieldTimer = SHIELD_DURATION;
			emitHud();
		}
	};

	const nextStage = () => {
		if (phase !== "won") return;
		stage += 1;
		playerX = 0;
		targetX = 0;
		clearSteering();
		releaseDrag();
		beginStage();
	};

	const setUpgrades = (levels: MetaUpgradeLevels) => {
		const previous = upgrades;
		upgrades = levels;
		if (phase === "ready") {
			squad = startingSquad(levels);
			fireRate = startingFireRate(levels);
			damage = startingDamage(levels);
			emitHud();
			return;
		}
		if (phase === "won") {
			const squadGain = Math.max(0, levels.squad - previous.squad);
			const rateGain = Math.max(0, levels.fireRate - previous.fireRate);
			const damageGain = Math.max(0, levels.damage - previous.damage);
			if (squadGain > 0) {
				squad = Math.min(SQUAD_CAP, squad + squadGain * META_SQUAD_STEP);
			}
			if (rateGain > 0) {
				fireRate = Math.min(
					MAX_FIRE_RATE,
					fireRate + rateGain * META_FIRE_RATE_STEP,
				);
			}
			if (damageGain > 0) {
				damage = Math.min(MAX_DAMAGE, damage + damageGain * META_DAMAGE_STEP);
			}
			if (squadGain > 0 || rateGain > 0 || damageGain > 0) emitHud();
		}
	};

	const setSkillBonuses = (bonuses: SkillBonuses) => {
		skillBonuses = {
			startSquad: Number.isFinite(bonuses.startSquad)
				? Math.max(0, bonuses.startSquad)
				: 0,
			startSquadMult:
				Number.isFinite(bonuses.startSquadMult) && bonuses.startSquadMult > 0
					? clamp(bonuses.startSquadMult, 0.1, 4)
					: 1,
			fireRateMult:
				Number.isFinite(bonuses.fireRateMult) && bonuses.fireRateMult > 0
					? clamp(bonuses.fireRateMult, 0.1, 4)
					: 1,
			damageMult:
				Number.isFinite(bonuses.damageMult) && bonuses.damageMult > 0
					? clamp(bonuses.damageMult, 0.1, 4)
					: 1,
			critChance: Number.isFinite(bonuses.critChance)
				? clamp(bonuses.critChance, -1, 1)
				: 0,
			coinMult:
				Number.isFinite(bonuses.coinMult) && bonuses.coinMult > 0
					? clamp(bonuses.coinMult, 0.1, 4)
					: 1,
			comboWindowMult:
				Number.isFinite(bonuses.comboWindowMult) && bonuses.comboWindowMult > 0
					? clamp(bonuses.comboWindowMult, 0.1, 4)
					: 1,
			overdriveDurationMult:
				Number.isFinite(bonuses.overdriveDurationMult) &&
				bonuses.overdriveDurationMult > 0
					? clamp(bonuses.overdriveDurationMult, 0.1, 4)
					: 1,
			startShield: Boolean(bonuses.startShield),
		};
		if (phase === "ready") {
			squad = startingSquad(upgrades);
			fireRate = startingFireRate(upgrades);
			damage = startingDamage(upgrades);
			emitHud();
		} else {
			emitHud();
		}
	};

	const applyPerk = (id: RunPerkId) => {
		if (activePerks.has(id)) return;
		activePerks.add(id);
		if (id === "reinforcements") {
			squad = Math.min(SQUAD_CAP, squad + 8);
			spawnPopup("+8 SQUAD", playerX, 2.05, PLAYER_Z - 1, ACCENT_GREEN, 1);
		} else if (id === "rapid-coil") {
			fireRate = clamp(
				Math.round(fireRate * 1.18 * 100) / 100,
				MIN_FIRE_RATE,
				MAX_FIRE_RATE,
			);
			spawnPopup("RAPID COIL", playerX, 2.05, PLAYER_Z - 1, RAPID_LIME, 1);
		} else if (id === "heavy-slugs") {
			damage = clamp(
				Math.round(damage * 1.22 * 100) / 100,
				MIN_DAMAGE,
				MAX_DAMAGE,
			);
			spawnPopup("HEAVY SLUGS", playerX, 2.05, PLAYER_Z - 1, ACCENT_ORANGE, 1);
		} else if (id === "crit-surge") {
			spawnPopup("CRIT SURGE", playerX, 2.05, PLAYER_Z - 1, ACCENT_GOLD, 1);
		} else if (id === "vampire-rounds") {
			vampireKills = 0;
			spawnPopup("VAMPIRE ROUNDS", playerX, 2.05, PLAYER_Z - 1, DANGER_RED, 1);
		} else if (id === "coin-fever") {
			spawnPopup("COIN FEVER", playerX, 2.05, PLAYER_Z - 1, ACCENT_WARM, 1);
		} else if (id === "shield-charge") {
			shieldTimer = Math.max(shieldTimer, SHIELD_DURATION);
			spawnPopup("SHIELD ACTIVE", playerX, 2.05, PLAYER_Z - 1, SHIELD_CYAN, 1);
		} else if (id === "overdrive-fuel") {
			if (overdriveTimer > 0) {
				overdriveTimer = Math.min(overdriveDuration(), overdriveTimer * 1.35);
			}
			spawnPopup(
				"OVERDRIVE FUEL",
				playerX,
				2.05,
				PLAYER_Z - 1,
				ACCENT_AMBER,
				1,
			);
		} else {
			spawnPopup(
				"EXPLOSIVE KILLS",
				playerX,
				2.05,
				PLAYER_Z - 1,
				ACCENT_FLAME,
				1,
			);
		}
		emitHud();
	};

	const spawnBullet = (
		x: number,
		z: number,
		vx: number,
		shotDamage: number,
		radius: number,
		tier: WeaponTier,
	) => {
		if (
			bulletCount >= BULLET_CAP ||
			!Number.isFinite(x) ||
			!Number.isFinite(z) ||
			!Number.isFinite(vx) ||
			!Number.isFinite(shotDamage) ||
			shotDamage <= 0 ||
			!Number.isFinite(radius)
		) {
			return;
		}
		const index = bulletCount;
		bulletCount += 1;
		bulletX[index] = x;
		bulletZ[index] = z;
		bulletVx[index] = vx;
		bulletDamage[index] = shotDamage;
		bulletRadius[index] = radius;
		bulletTier[index] = tier;
		paintBullet(index);
	};

	const fireVolley = () => {
		const boosting = overdriveTimer > 0;
		const shotDamage = damage * (boosting ? OVERDRIVE_DAMAGE_MULT : 1);
		const count = Math.min(Math.floor(squad), SQUAD_CAP);
		if (count <= 0) return;
		const halfColumns = (SQUAD_COLS - 1) / 2;
		for (let i = 0; i < count; i += 1) {
			const column = i % SQUAD_COLS;
			const row = Math.floor(i / SQUAD_COLS);
			const baseX = playerX + (column - halfColumns) * SQUAD_GAP_X;
			const baseZ = SQUAD_FRONT_Z + row * SQUAD_GAP_Z - 0.2;
			if (weaponTier === 0) {
				spawnBullet(baseX, baseZ, 0, shotDamage, 0, weaponTier);
			} else if (weaponTier === 1) {
				spawnBullet(baseX - 0.14, baseZ, 0, shotDamage * 0.85, 0, weaponTier);
				spawnBullet(baseX + 0.14, baseZ, 0, shotDamage * 0.85, 0, weaponTier);
			} else if (weaponTier === 2) {
				spawnBullet(baseX, baseZ - 0.06, 0, shotDamage * 0.7, 0, weaponTier);
				spawnBullet(baseX - 0.1, baseZ, -2.6, shotDamage * 0.7, 0, weaponTier);
				spawnBullet(baseX + 0.1, baseZ, 2.6, shotDamage * 0.7, 0, weaponTier);
			} else {
				spawnBullet(baseX, baseZ, 0, shotDamage * 3.4, 0.38, weaponTier);
			}
			if (bulletCount >= BULLET_CAP) break;
		}
		if (!reducedMotion) {
			squadRecoil = Math.min(1, squadRecoil + 0.65);
		}
		const rapidActive = rapidTimer > 0;
		const buffed = boosting || rapidActive;
		const flashCount = reducedMotion ? 1 : buffed ? 4 : 2;
		const flashUnits = Math.max(1, Math.min(count, 32));
		const flashScale =
			(reducedMotion
				? 0.48 + Math.random() * 0.14
				: buffed
					? 0.82 + Math.random() * 0.22
					: 0.52 + Math.random() * 0.2) *
			(1 + weaponTier * 0.06);
		for (let f = 0; f < flashCount; f += 1) {
			const unitIndex = Math.floor(Math.random() * flashUnits);
			const column = unitIndex % SQUAD_COLS;
			const row = Math.floor(unitIndex / SQUAD_COLS);
			spawnMuzzleFlash(
				playerX + (column - halfColumns) * SQUAD_GAP_X,
				0.62,
				SQUAD_FRONT_Z + row * SQUAD_GAP_Z - 0.45,
				flashScale,
				boosting,
			);
		}
		sfx.shoot();
	};

	const updateGates = (speed: number, dt: number) => {
		for (let i = gates.length - 1; i >= 0; i -= 1) {
			const gate = gates[i];
			if (!gate) continue;
			gate.z += speed * dt;
			gate.flash = Math.max(0, gate.flash - dt / 0.1);
			gate.labelTimer -= dt;
			if (gate.dirty && gate.labelTimer <= 0) {
				refreshGateLabel(gate);
				gate.dirty = false;
				gate.labelTimer = 0.06;
			}
			gate.group.position.z = gate.z;
			const hitCurve = reducedMotion ? 0 : gate.flash ** 1.7;
			gate.group.scale.set(1 + hitCurve * 0.12, 1 + hitCurve * 0.17, 1);
			gate.fieldMaterial.opacity = gate.resolved
				? reducedMotion
					? 0.08
					: 0.06 + gate.flash * 0.08
				: reducedMotion
					? 0.2
					: 0.15 +
						Math.sin(elapsed * 4.5 + gate.z * 0.35) * 0.09 +
						gate.flash * 0.15;
			if (!gate.resolved && gate.z >= PLAYER_Z - 0.35) {
				gate.resolved = true;
				if (Math.abs(gate.x - playerX) < GATE_PASS_RANGE) applyGate(gate);
			}
			if (gate.z > DESPAWN_Z) removeGateAt(i);
		}
	};

	const updateBarrels = (speed: number, dt: number) => {
		coreBeaconMaterial.opacity = reducedMotion
			? 0.85
			: 0.62 + Math.sin(elapsed * 4) * 0.22;
		for (let i = barrels.length - 1; i >= 0; i -= 1) {
			const barrel = barrels[i];
			if (!barrel) continue;
			barrel.z += speed * dt;
			barrel.flash = Math.max(0, barrel.flash - dt / 0.12);
			barrel.group.position.z = barrel.z;
			const stress = Math.max(
				0,
				Math.min(1, 1 - barrel.hp / Math.max(1, barrel.maxHp)),
			);
			const shrink = 1 - stress * 0.06;
			if (reducedMotion) {
				barrel.group.scale.setScalar(shrink);
			} else {
				const jitter =
					Math.sin(elapsed * (10 + stress * 14) + barrel.z * 3) *
					stress *
					0.022;
				const expand = shrink * (1 + barrel.flash * 0.14 + jitter);
				const squash = shrink * (1 - barrel.flash * 0.12 - jitter * 0.6);
				barrel.group.scale.set(expand, squash, expand);
			}
			if (barrel.beacon) {
				barrel.beacon.rotation.y = elapsed * 1.8;
				barrel.beacon.scale.setScalar(
					reducedMotion
						? 1
						: 1 + Math.sin(elapsed * 4 + barrel.z * 0.25) * 0.12,
				);
			}
			if (barrel.z > DESPAWN_Z) {
				scene.remove(barrel.group);
				disposeLabel(barrel.label);
				barrels.splice(i, 1);
			}
		}
	};

	const updateEnemies = (speed: number, dt: number) => {
		for (let i = enemies.length - 1; i >= 0; i -= 1) {
			const enemy = enemies[i];
			if (!enemy) continue;
			enemy.knockback = Math.max(
				0,
				enemy.knockback - ENEMY_KNOCKBACK_DECAY * dt,
			);
			enemy.z +=
				(speed + enemy.speed - (reducedMotion ? 0 : enemy.knockback)) * dt;
			if (enemy.z < ENEMY_KNOCKBACK_MIN_Z) enemy.z = ENEMY_KNOCKBACK_MIN_Z;
			enemy.flash = Math.max(0, enemy.flash - dt / 0.09);
			const contactRadius = 1.0 + enemy.scale * 0.5;
			if (
				enemy.z >= PLAYER_Z - 0.9 &&
				Math.abs(enemy.x - playerX) < contactRadius
			) {
				if (absorbWithShield(enemy.x, enemy.z)) {
					enemies.splice(i, 1);
					continue;
				}
				squad = Math.max(0, squad - enemy.damage);
				hurtId += 1;
				raiseShake(0.55);
				sfx.hurt();
				spawnParticles(enemy.x, 0.7, enemy.z, 10, particleColors.red, 3.8, 2.5);
				enemies.splice(i, 1);
				if (squad <= 0) {
					endStage("lost");
					return;
				}
				emitHud();
				continue;
			}
			if (enemy.z > DESPAWN_Z) enemies.splice(i, 1);
		}
	};

	const spawnHazard = (): boolean => {
		let slot = -1;
		for (let i = 0; i < HAZARD_CAP; i += 1) {
			const hazard = hazards[i];
			if (hazard && !hazard.active) {
				slot = i;
				break;
			}
		}
		if (slot < 0) return false;
		const hazard = hazards[slot];
		if (!hazard) return false;
		hazard.z = pickSpawnZ(6, SPAWN_Z_GAP);
		hazard.active = true;
		hazard.hit = false;
		hazard.saw = stage >= 2 && hazardSerial % 2 === 1;
		hazardSerial += 1;
		hazard.centerX = (Math.random() * 2 - 1) * 1.1;
		hazard.amplitude = 1.1 + Math.random() * 1.2;
		hazard.slideSpeed = 1.1 + Math.random() * 0.9;
		hazard.phase = Math.random() * Math.PI * 2;
		hazard.x = clamp(
			hazard.centerX +
				Math.sin(elapsed * hazard.slideSpeed + hazard.phase) * hazard.amplitude,
			-3.0,
			3.0,
		);
		hideHazardSlot(slot);
		if (hazard.saw) {
			writeSawMatrices(slot, hazard.x, hazard.z, hazard.phase);
		} else {
			writeInstanceTransform(
				hazardMatrixArray,
				slot,
				hazard.x,
				0.3,
				hazard.z,
				1,
				0,
			);
		}
		hazardMesh.instanceMatrix.needsUpdate = true;
		sawBodyMesh.instanceMatrix.needsUpdate = true;
		sawTeethMesh.instanceMatrix.needsUpdate = true;
		return true;
	};

	const updateHazards = (speed: number, dt: number) => {
		hazardMesh.count = HAZARD_CAP;
		sawBodyMesh.count = HAZARD_CAP;
		sawTeethMesh.count = HAZARD_CAP;
		let dirty = false;
		let sawDirty = false;
		const sawPulse = reducedMotion ? 0 : Math.sin(elapsed * 8.5);
		sawTeethMaterial.emissiveIntensity = 0.95 + sawPulse * 0.42;
		sawBodyMaterial.emissiveIntensity = 0.5 + sawPulse * 0.2;
		hazardMaterial.emissiveIntensity = 0.55 + sawPulse * 0.25;
		for (let i = 0; i < HAZARD_CAP; i += 1) {
			const hazard = hazards[i];
			if (!hazard?.active) continue;
			hazard.z += speed * dt;
			hazard.x = clamp(
				hazard.centerX +
					Math.sin(elapsed * hazard.slideSpeed + hazard.phase) *
						hazard.amplitude,
				-3.0,
				3.0,
			);
			if (
				!hazard.hit &&
				hazard.z >= PLAYER_Z - 0.9 &&
				hazard.z <= PLAYER_Z + 1.2 &&
				Math.abs(hazard.x - playerX) < 1.25
			) {
				hazard.hit = true;
				if (absorbWithShield(hazard.x, hazard.z)) {
					hazard.active = false;
					hideHazardSlot(i);
					dirty = true;
					sawDirty = true;
					continue;
				}
				const loss = Math.min(
					squad,
					Math.min(HAZARD_DAMAGE_CAP, 1 + Math.floor(stage / 2)),
				);
				squad = Math.max(0, squad - loss);
				hurtId += 1;
				raiseShake(0.55);
				sfx.hurt();
				vibrate([20, 24, 20]);
				spawnParticles(
					hazard.x,
					0.5,
					hazard.z,
					reducedMotion ? 6 : 16,
					particleColors.orange,
					4.6,
					2.8,
				);
				spawnParticles(
					hazard.x,
					0.55,
					hazard.z,
					reducedMotion ? 3 : 8,
					particleColors.steel,
					3.4,
					3.8,
					0.75,
					0.8,
				);
				triggerShockwave(
					hazard.x,
					hazard.z,
					hazard.saw ? ACCENT_GOLD : ACCENT_ORANGE,
				);
				spawnPopup(
					`-${loss} SQUAD`,
					playerX,
					2.0,
					PLAYER_Z - 0.8,
					DANGER_RED,
					0.95,
				);
				hazard.active = false;
				hideHazardSlot(i);
				dirty = true;
				sawDirty = true;
				if (squad <= 0) {
					hazardMesh.instanceMatrix.needsUpdate = true;
					sawBodyMesh.instanceMatrix.needsUpdate = true;
					sawTeethMesh.instanceMatrix.needsUpdate = true;
					endStage("lost");
					return;
				}
				emitHud();
				continue;
			}
			if (hazard.z > DESPAWN_Z) {
				hazard.active = false;
				hideHazardSlot(i);
				dirty = true;
				sawDirty = true;
				continue;
			}
			if (hazard.saw) {
				writeSawMatrices(
					i,
					hazard.x,
					hazard.z,
					elapsed * 16.5 + hazard.phase * 3,
				);
				sawDirty = true;
			} else {
				writeInstanceTransform(
					hazardMatrixArray,
					i,
					hazard.x,
					0.3,
					hazard.z,
					1,
					0,
				);
				dirty = true;
			}
		}
		if (dirty) hazardMesh.instanceMatrix.needsUpdate = true;
		if (sawDirty) {
			sawBodyMesh.instanceMatrix.needsUpdate = true;
			sawTeethMesh.instanceMatrix.needsUpdate = true;
		}
	};

	const startBossSlam = () => {
		slamLaneX = clamp(playerX + (Math.random() - 0.5) * 1.2, -2.6, 2.6);
		slamLaneGroup.position.set(slamLaneX, 0, -35);
		slamLaneFillMaterial.color.copy(SLAM_WARN_FILL);
		slamLaneFillMaterial.opacity = 0.44;
		slamLaneEdgeMaterial.color.copy(SLAM_WARN_EDGE);
		slamLaneEdgeMaterial.opacity = 0.9;
		slamLeadMaterial.color.copy(SLAM_WARN_LEAD);
		slamLeadMaterial.opacity = 0.6;
		slamLead.scale.set(1, 1, 1);
		slamLaneGroup.visible = true;
		slamTelegraphTimer = SLAM_TELEGRAPH_DURATION;
		slamFlashTimer = 0;
		sfx.slamWarn();
	};

	const resolveBossSlam = () => {
		slamTelegraphTimer = 0;
		slamFlashTimer = SLAM_FLASH_DURATION;
		slamLaneFillMaterial.color.set(ACCENT_AMBER);
		slamLaneFillMaterial.opacity = 0.9;
		slamLaneEdgeMaterial.opacity = 1;
		slamLeadMaterial.opacity = 0;
		triggerShockwave(slamLaneX, PLAYER_Z - 1.0, ACCENT_AMBER);
		sfx.slam();
		raiseShake(0.7);
		spawnParticles(
			slamLaneX,
			0.5,
			PLAYER_Z - 0.5,
			18,
			particleColors.orange,
			5.5,
			3,
		);
		spawnParticles(
			slamLaneX,
			0.5,
			PLAYER_Z - 2.5,
			12,
			particleColors.red,
			4.5,
			2.5,
		);
		if (Math.abs(playerX - slamLaneX) < SLAM_HIT_HALF_WIDTH) {
			if (!absorbWithShield(playerX, PLAYER_Z - 1.2)) {
				const slamDamage = Math.min(8, 3 + Math.floor(stage / 2));
				squad = Math.max(0, squad - slamDamage);
				hurtId += 1;
				raiseShake(0.95);
				vibrate([32, 36, 32, 36, 52]);
				spawnPopup(
					`SLAM -${slamDamage}`,
					playerX,
					2.3,
					PLAYER_Z - 1.2,
					DANGER_RED,
					1.05,
				);
				if (squad <= 0) {
					endStage("lost");
					return;
				}
				emitHud();
			}
		} else {
			awardCoins(2);
			registerCombo(1, 0.015);
			spawnPopup("DODGED", playerX, 2.2, PLAYER_Z - 1.2, ACCENT_GREEN, 0.95);
			spawnParticles(
				playerX,
				0.9,
				PLAYER_Z - 0.8,
				8,
				particleColors.green,
				3.2,
				2.2,
			);
			sfx.pickup();
		}
		boss.slamTimer = boss.enraged ? 2.5 : 3.8;
	};

	const enterBossPhaseTwo = () => {
		boss.enraged = true;
		boss.speed *= 1.7;
		boss.bodyMaterial.color.set("#d62839");
		boss.bodyMaterial.emissive.set("#ff4b2e");
		bossCoreMaterial.color.set("#ff5c3c");
		boss.flash = 1;
		bossEnragePulse = reducedMotion ? 0 : 1;
		if (!reducedMotion) evolveFovKick = Math.max(evolveFovKick, 3);
		boss.slamTimer = 1.0;
		if (!reducedMotion) hitstopTimer = 0.11;
		popupCooldown = 0.45;
		bossAuraInner.visible = true;
		bossAuraOuter.visible = true;
		bossAuraInner.position.set(boss.x, 0.075, boss.z);
		bossAuraOuter.position.set(boss.x, 0.075, boss.z);
		triggerShockwave(boss.x, boss.z, "#ff3b4f");
		raiseShake(0.65);
		resetPopups();
		spawnPopup("PHASE 2", boss.x, 4.2, boss.z, DANGER_RED, 1.5);
		spawnParticles(boss.x, 1.6, boss.z, 36, particleColors.red, 6.5, 4);
		spawnParticles(boss.x, 1.2, boss.z, 22, particleColors.orange, 5.5, 3.4);
		sfx.slam();
		vibrate([14, 24, 14, 24, 38]);
		emitHud();
	};

	const updateBoss = (dt: number) => {
		if (!boss.active) return;
		if (boss.hp <= 0) {
			startBossFinale();
			return;
		}
		if (!boss.enraged && boss.hp <= boss.maxHp * 0.5) {
			enterBossPhaseTwo();
		}
		boss.flash = Math.max(0, boss.flash - dt / 0.09);
		bossEnragePulse =
			reducedMotion || !boss.enraged
				? 0
				: Math.max(0, bossEnragePulse - dt * 2.8);
		const advanceSpeed = boss.speed * (boss.enraged ? 1.75 : 1);
		if (boss.z < BOSS_TARGET_Z) {
			boss.z = Math.min(BOSS_TARGET_Z, boss.z + advanceSpeed * dt);
			boss.x = Math.sin(elapsed * (boss.enraged ? 1.1 : 0.7)) * 1.4;
		} else {
			boss.x =
				Math.sin(elapsed * (boss.enraged ? 1.7 : 1.1)) *
				(boss.enraged ? 2.2 : 2.0);
			boss.attackTimer -= dt;
			if (boss.attackTimer <= 0 && Math.abs(boss.x - playerX) < 2.3) {
				boss.attackTimer = boss.enraged ? 0.85 : 1.1;
				if (!absorbWithShield(playerX, boss.z)) {
					squad = Math.max(0, squad - 3);
					hurtId += 1;
					raiseShake(0.8);
					sfx.hurt();
					spawnParticles(
						playerX,
						0.8,
						PLAYER_Z - 1,
						16,
						particleColors.red,
						4.5,
						3,
					);
					vibrate([16, 22, 16]);
					triggerShockwave(playerX, PLAYER_Z - 0.6, DANGER_RED);
					spawnPopup(
						"-3 SQUAD",
						playerX,
						2.0,
						PLAYER_Z - 0.8,
						DANGER_RED,
						0.95,
					);
					if (squad <= 0) {
						endStage("lost");
						return;
					}
					emitHud();
				}
			}
		}
		boss.minionTimer -= dt;
		if (boss.minionTimer <= 0 && enemies.length <= ENEMY_CAP - 2) {
			boss.minionTimer = boss.enraged
				? Math.max(1.4, 2.4 - stage * 0.07)
				: Math.max(1.8, 3.0 - stage * 0.08);
			const firstX = clamp(boss.x + (Math.random() * 2 - 1) * 2, -3.2, 3.2);
			const firstKind: EnemyKind =
				boss.enraged && Math.random() < 0.35 ? "scout" : "runner";
			spawnEnemy(firstKind, firstX, boss.z - 5);
			const secondX = clamp(firstX + (Math.random() - 0.5) * 2, -3.2, 3.2);
			spawnEnemy("runner", secondX, boss.z - 7);
			sfx.hit();
		}
		if (boss.minionTimer < 0) boss.minionTimer = 0;
		if (slamTelegraphTimer > 0) {
			slamTelegraphTimer -= dt;
			const urgency = Math.max(
				0,
				Math.min(1, 1 - slamTelegraphTimer / SLAM_TELEGRAPH_DURATION),
			);
			if (reducedMotion) {
				slamLaneFillMaterial.opacity = 0.55;
				slamLaneEdgeMaterial.opacity = 0.95;
				slamLeadMaterial.opacity = 0.85;
				slamLead.scale.set(1, 1, 1);
			} else {
				const slamPulse = 0.5 + Math.sin(elapsed * (16 + urgency * 14)) * 0.5;
				slamLaneFillMaterial.opacity =
					0.38 + urgency * 0.14 + slamPulse * (0.16 + urgency * 0.08);
				slamLaneEdgeMaterial.opacity =
					0.78 + urgency * 0.1 + slamPulse * (0.12 + urgency * 0.06);
				slamLeadMaterial.opacity =
					0.42 + urgency * 0.2 + slamPulse * (0.28 + urgency * 0.1);
				const leadScale =
					0.94 + urgency * 0.04 + slamPulse * (0.05 + urgency * 0.04);
				slamLead.scale.set(leadScale, 1, 1);
			}
			if (slamTelegraphTimer <= 0) {
				resolveBossSlam();
				if (phase !== "playing") return;
			}
		} else if (slamFlashTimer > 0) {
			slamFlashTimer -= dt;
			slamLaneFillMaterial.opacity = Math.max(
				0,
				0.9 * (slamFlashTimer / SLAM_FLASH_DURATION),
			);
			if (slamFlashTimer <= 0) slamLaneGroup.visible = false;
		} else {
			boss.slamTimer -= dt;
			if (boss.slamTimer <= 0) startBossSlam();
		}
		boss.group.position.set(boss.x, 0, boss.z);
		boss.group.rotation.y =
			Math.sin(elapsed * (boss.enraged ? 2.1 : 1.5)) * 0.25;
		const basePulse = 1 + (boss.enraged ? Math.sin(elapsed * 9) * 0.03 : 0);
		const hitStretch = reducedMotion ? 0 : boss.flash * 0.09;
		const hitSquash = reducedMotion ? 0 : boss.flash * 0.035;
		boss.group.scale.set(
			basePulse * (1 - hitSquash),
			basePulse * (1 + hitStretch),
			basePulse * (1 - hitSquash),
		);
		bossShadow.scale.setScalar(2.4 * basePulse);
		boss.bodyMaterial.emissive
			.copy(boss.enraged ? BOSS_PHASE_TWO_EMISSIVE : BOSS_BASE_EMISSIVE)
			.lerp(BOSS_HIT_FLASH_EMISSIVE, boss.flash);
		bossCoreMaterial.color
			.copy(boss.enraged ? BOSS_PHASE_TWO_CORE : BOSS_BASE_CORE)
			.lerp(BOSS_HIT_FLASH_EMISSIVE, boss.flash);
		boss.bodyMaterial.emissiveIntensity =
			0.55 +
			(boss.enraged ? 0.45 + Math.sin(elapsed * 12) * 0.3 : 0) +
			boss.flash * 2.2;
		bossShadow.position.set(boss.x, 0.065, boss.z);
		const auraBloom = boss.enraged ? bossEnragePulse : 0;
		const auraPulse = reducedMotion
			? 1
			: 1 + Math.sin(elapsed * 6.4) * 0.09 + auraBloom * 0.35;
		const auraAlpha = reducedMotion
			? 0.55
			: Math.min(1, 0.55 + Math.sin(elapsed * 6.4) * 0.22 + auraBloom * 0.4);
		bossAuraInner.visible = boss.enraged;
		bossAuraOuter.visible = boss.enraged;
		bossAuraInner.position.set(boss.x, 0.075, boss.z);
		bossAuraOuter.position.set(boss.x, 0.075, boss.z);
		bossAuraInner.scale.set(auraPulse, 1, auraPulse);
		bossAuraOuter.scale.set(auraPulse, 1, auraPulse);
		bossAuraInnerMaterial.opacity = boss.enraged ? auraAlpha * 0.8 : 0;
		bossAuraOuterMaterial.opacity = boss.enraged ? auraAlpha : 0;
		const corePulse = reducedMotion
			? 0
			: Math.sin(elapsed * (boss.enraged ? 13 : 6));
		bossCore.scale.setScalar(
			boss.enraged ? 1 + corePulse * 0.24 : 1 + corePulse * 0.16,
		);
		if (boss.enraged && !reducedMotion) {
			bossCoreMaterial.color.multiplyScalar(1 + Math.max(0, corePulse) * 0.35);
		}
		bossCore.rotation.y = elapsed * 1.8;
	};

	const updatePickups = (speed: number, dt: number) => {
		const homingRadius =
			magnetTimer > 0 ? MAGNET_PICKUP_RADIUS : PICKUP_HOMING_RADIUS;
		for (let i = pickups.length - 1; i >= 0; i -= 1) {
			const pickup = pickups[i];
			if (!pickup) continue;
			pickup.age += dt;
			if (pickup.burst > 0) {
				pickup.burst = Math.max(0, pickup.burst - dt);
				pickup.x = clamp(pickup.x + pickup.vx * dt, -3.4, 3.4);
				pickup.z += pickup.vz * dt;
				continue;
			}
			const dx = playerX - pickup.x;
			if (Math.abs(dx) <= homingRadius) {
				const dz = PLAYER_Z - 0.4 - pickup.z;
				const distance = Math.hypot(dx, dz);
				if (distance < 0.55) {
					collectPickup(pickup);
					pickups.splice(i, 1);
					continue;
				}
				const pullSpeed = 16 + pickup.age * 12;
				const stepLength = Math.min(distance, pullSpeed * dt);
				pickup.x += (dx / distance) * stepLength;
				pickup.z += (dz / distance) * stepLength;
				if (magnetTimer > 0 && !reducedMotion && Math.random() < dt * 10) {
					spawnParticles(
						pickup.x,
						1,
						pickup.z,
						1,
						pickupColors[pickup.kind],
						0.8,
						0.5,
						0.45,
						0.6,
					);
				}
				if (stepLength >= distance) {
					collectPickup(pickup);
					pickups.splice(i, 1);
				}
			} else {
				pickup.z += speed * dt;
				if (pickup.z > DESPAWN_Z) pickups.splice(i, 1);
			}
		}
	};

	const registerMultiKill = (x: number, z: number) => {
		if (multiKillTimer <= 0) multiKillCount = 0;
		multiKillCount += 1;
		multiKillTimer = MULTI_KILL_WINDOW;
		if (multiKillCount === 2) {
			spawnPopup("DOUBLE!", x, 1.85, z, ACCENT_WARM, 1);
			spawnParticles(
				x,
				0.9,
				z,
				reducedMotion ? 4 : 10,
				particleColors.yellow,
				4.6,
				2.6,
			);
			sfx.gate();
		} else if (multiKillCount === 4) {
			spawnPopup("MEGA KILL!", x, 2.05, z, ACCENT_ORANGE, 1.15);
			spawnParticles(
				x,
				1,
				z,
				reducedMotion ? 6 : 18,
				particleColors.orange,
				5.4,
				3,
			);
			sfx.gate();
		} else if (multiKillCount === 6) {
			spawnPopup("RAMPAGE!", x, 2.25, z, DANGER_RED, 1.3);
			spawnParticles(
				x,
				1.1,
				z,
				reducedMotion ? 8 : 26,
				particleColors.red,
				6.2,
				3.4,
			);
			triggerShockwave(x, z, ACCENT_ORANGE);
			sfx.gate();
		}
	};

	const detonateBomber = (x: number, z: number): void => {
		let head = 0;
		let tail = 0;
		let chainKills = 1;
		chainBomberX[tail] = x;
		chainBomberZ[tail] = z;
		tail += 1;
		while (head < tail) {
			const bx = chainBomberX[head] ?? 0;
			const bz = chainBomberZ[head] ?? 0;
			const chained = head > 0;
			head += 1;
			if (chained) {
				awardCoins(2);
				spawnPopup("+2", bx, 1.7, bz, ACCENT_GOLD, 0.82);
			}
			spawnParticles(
				bx,
				0.9,
				bz,
				reducedMotion ? 5 : 26,
				particleColors.orange,
				7.2,
				4,
				1.2,
				1.15,
			);
			spawnParticles(
				bx,
				0.8,
				bz,
				reducedMotion ? 3 : 14,
				particleColors.red,
				5.6,
				3.2,
				1.1,
			);
			spawnParticles(
				bx,
				0.95,
				bz,
				reducedMotion ? 4 : 12,
				particleColors.yellow,
				6.4,
				3.6,
				1.1,
				1.08,
			);
			triggerShockwave(bx, bz, ACCENT_GOLD);
			sfx.barrel();
			raiseShake(chained ? 0.3 : 0.24);
			vibrate(18);
			const splash = 4 + stage * 1.2;
			for (let j = enemies.length - 1; j >= 0; j -= 1) {
				const other = enemies[j];
				if (!other) continue;
				const dx = other.x - bx;
				const dz = other.z - bz;
				if (dx * dx + dz * dz > 9) continue;
				other.hp -= splash;
				other.flash = 1;
				if (other.hp <= 0) {
					const ox = other.x;
					const oz = other.z;
					const kind = other.kind;
					enemies.splice(j, 1);
					runEnemiesDefeated += 1;
					chainKills += 1;
					registerCombo(kind === "brute" ? 2 : 1, 0.025);
					addScore(Math.round((5 + stage) * comboBoost()));
					awardCoins(1);
					registerMultiKill(ox, oz);
					if (kind === "bomber" && tail < ENEMY_CAP) {
						chainBomberX[tail] = ox;
						chainBomberZ[tail] = oz;
						tail += 1;
					}
				}
			}
		}
		if (chainKills >= 2) {
			spawnPopup(`CHAIN x${chainKills}!`, x, 2.25, z, ACCENT_GOLD, 1.24);
			raiseShake(0.16);
			sfx.gate();
		}
	};

	const onEnemyDefeated = (x: number, z: number) => {
		if (activePerks.has("vampire-rounds")) {
			vampireKills += 1;
			if (vampireKills >= 18) {
				vampireKills -= 18;
				if (squad < SQUAD_CAP) {
					squad = Math.min(SQUAD_CAP, squad + 1);
					spawnPopup("+1 SQUAD", x, 1.75, z, ACCENT_GREEN, 0.85);
					emitHud();
				}
			}
		}
		if (!activePerks.has("explosive-kills")) return;
		const splash = 2 + stage * 0.8;
		for (let j = enemies.length - 1; j >= 0; j -= 1) {
			const other = enemies[j];
			if (!other) continue;
			const dx = other.x - x;
			const dz = other.z - z;
			if (dx * dx + dz * dz > 6.25) continue;
			other.hp -= splash;
			other.flash = 1;
			if (other.hp <= 0) {
				const ox = other.x;
				const oz = other.z;
				const kind = other.kind;
				enemies.splice(j, 1);
				runEnemiesDefeated += 1;
				registerCombo(1, 0.02);
				addScore(Math.round((4 + stage) * comboBoost()));
				awardCoins(1);
				registerMultiKill(ox, oz);
				if (kind === "bomber") detonateBomber(ox, oz);
			}
		}
		spawnParticles(
			x,
			0.8,
			z,
			reducedMotion ? 4 : 12,
			particleColors.orange,
			4.6,
			2.4,
		);
		triggerShockwave(x, z, ACCENT_FLAME);
	};

	const updateBullets = (dt: number): void => {
		let i = 0;
		while (i < bulletCount) {
			const bx = bulletX[i] ?? 0;
			const prevZ = bulletZ[i] ?? 0;
			const vx = bulletVx[i] ?? 0;
			const nx = bx + vx * dt;
			const bdmg = bulletDamage[i] ?? 1;
			const radius = bulletRadius[i] ?? 0;
			const nextZ = prevZ - BULLET_SPEED * dt;
			let consumed = false;

			if (nextZ < BULLET_MIN_Z) {
				consumed = true;
			} else {
				for (let g = 0; g < gates.length; g += 1) {
					const gate = gates[g];
					if (!gate || gate.resolved) continue;
					if (
						Math.abs(nx - gate.x) < GATE_HALF_WIDTH + radius &&
						nextZ - 0.9 <= gate.z &&
						prevZ + 0.9 >= gate.z
					) {
						const wasLocked = gate.kind === "bonus" && gate.value < 0;
						if (gate.value < gate.max) {
							const nextValue =
								Math.round((gate.value + gate.step) * 100) / 100;
							if (Number.isFinite(nextValue)) {
								gate.value = Math.min(gate.max, nextValue);
							}
							gate.dirty = true;
							gate.comboCharge += gate.step;
							if (gate.comboCharge >= 1) {
								gate.comboCharge -= 1;
								registerCombo(1, 0.012);
							}
							if (gate.value >= gate.max && !gate.maxed) {
								gate.maxed = true;
								registerCombo(2, 0.05);
								addWeaponPoints(1);
								spawnPopup(
									gate.kind === "squad"
										? "MAX SQUAD"
										: gate.kind === "fire"
											? "MAX FIRE"
											: gate.kind === "bonus"
												? "MAX BONUS"
												: "MAX DMG",
									gate.x,
									2.9,
									gate.z,
									ACCENT_GOLD,
									0.9,
								);
								raiseShake(0.18);
							}
							if (wasLocked && gate.value >= 0) {
								spawnPopup("UNLOCKED!", gate.x, 2.9, gate.z, ACCENT_GOLD, 1.05);
								spawnParticles(
									gate.x,
									1.05,
									gate.z,
									12,
									particleColors.gold,
									4.2,
									3,
								);
								spawnParticles(
									gate.x,
									1.05,
									gate.z,
									8,
									particleColors.cyan,
									3.4,
									2.4,
								);
								triggerShockwave(gate.x, gate.z, ACCENT_GOLD);
								raiseShake(0.14);
								sfx.gate();
							}
						}
						gate.flash = 1;
						sfx.hit();
						if (Math.random() < 0.2) {
							spawnParticles(
								nx,
								1.1,
								gate.z,
								1,
								gate.value >= 0 ? particleColors.green : particleColors.red,
								2.5,
								2,
							);
						}
						consumed = true;
						break;
					}
				}

				if (!consumed) {
					for (let b = 0; b < barrels.length; b += 1) {
						const barrel = barrels[b];
						if (!barrel) continue;
						if (
							Math.abs(nx - barrel.x) < 0.62 + radius &&
							nextZ - 0.7 <= barrel.z &&
							prevZ + 0.7 >= barrel.z
						) {
							barrel.hp -= bdmg;
							barrel.flash = 1;
							if (barrel.hp > 0) refreshBarrelLabel(barrel);
							spawnParticles(
								nx,
								0.9,
								barrel.z,
								radius > 0 ? 4 : 2,
								barrel.special ? particleColors.yellow : particleColors.orange,
								2.8,
								1.6,
							);
							sfx.hit();
							if (barrel.hp <= 0) breakBarrel(b);
							consumed = true;
							break;
						}
					}
				}

				if (!consumed) {
					for (let e = 0; e < enemies.length; e += 1) {
						const enemy = enemies[e];
						if (!enemy) continue;
						const hitHalfZ = 0.45 * enemy.scale;
						if (
							Math.abs(nx - enemy.x) < 0.62 * enemy.scale + 0.15 + radius &&
							nextZ - hitHalfZ <= enemy.z &&
							prevZ + hitHalfZ >= enemy.z
						) {
							enemy.hp -= bdmg;
							enemy.flash = 1;
							if (!reducedMotion) {
								const weight =
									enemy.kind === "brute"
										? 0.55
										: enemy.kind === "scout"
											? 1.25
											: enemy.kind === "swarmer"
												? 1.5
												: 1;
								enemy.knockback = Math.min(
									ENEMY_KNOCKBACK_MAX,
									enemy.knockback + ENEMY_KNOCKBACK_IMPULSE * weight,
								);
							}
							if (Math.random() < 0.35) {
								spawnParticles(
									nx,
									0.8,
									enemy.z,
									1,
									particleColors.yellow,
									2.2,
									1.5,
								);
							}
							if (enemy.hp <= 0) {
								const isBrute = enemy.kind === "brute";
								const isScout = enemy.kind === "scout";
								const isSwarmer = enemy.kind === "swarmer";
								const isBomber = enemy.kind === "bomber";
								registerCombo(
									isBrute ? 2 : 1,
									isBrute
										? 0.09
										: isScout
											? 0.045
											: isBomber
												? 0.06
												: isSwarmer
													? 0.018
													: 0.03,
								);
								runEnemiesDefeated += 1;
								addScore(
									Math.round(
										(8 + stage * 2) *
											(isBrute ? 3 : isBomber ? 2 : 1) *
											comboBoost(),
									),
								);
								awardCoins(isBrute ? 4 : isBomber ? 2 : 1);
								if (isBrute) {
									spawnPopup(
										"BRUTE +4",
										enemy.x,
										1.5,
										enemy.z,
										ACCENT_GOLD,
										1.08,
									);
									spawnParticles(
										enemy.x,
										0.9,
										enemy.z,
										22,
										particleColors.orange,
										5.2,
										3.2,
									);
									spawnParticles(
										enemy.x,
										0.8,
										enemy.z,
										14,
										particleColors.red,
										4.6,
										2.8,
									);
									spawnParticles(
										enemy.x,
										0.9,
										enemy.z,
										10,
										particleColors.yellow,
										4.2,
										2.4,
									);
									triggerShockwave(enemy.x, enemy.z, "#ff6b4a");
									sfx.barrel();
									raiseShake(0.32);
									if (!reducedMotion) {
										hitstopTimer = Math.max(hitstopTimer, 0.04);
									}
									vibrate([18, 24, 30]);
									if (Math.random() < POWERUP_DROP_BRUTE_CHANCE) {
										spawnPowerupDrop(enemy.x, enemy.z);
									}
									awardBadge("brute-hunter");
								} else if (isScout) {
									spawnParticles(
										enemy.x,
										0.6,
										enemy.z,
										7,
										particleColors.yellow,
										3.4,
										2.2,
									);
									spawnParticles(
										enemy.x,
										0.6,
										enemy.z,
										4,
										particleColors.cyan,
										3.2,
										1.9,
									);
									sfx.pop();
								} else if (isSwarmer) {
									spawnParticles(
										enemy.x,
										0.45,
										enemy.z,
										6,
										particleColors.lime,
										3.2,
										2,
									);
									spawnParticles(
										enemy.x,
										0.45,
										enemy.z,
										3,
										particleColors.cyan,
										3,
										1.8,
									);
									sfx.pop();
								} else if (isBomber) {
									spawnPopup("BOOM!", enemy.x, 1.45, enemy.z, "#ff4fd8", 1.1);
								} else {
									spawnParticles(
										enemy.x,
										0.7,
										enemy.z,
										9,
										particleColors.red,
										3.6,
										2.3,
									);
									spawnParticles(
										enemy.x,
										0.75,
										enemy.z,
										3,
										particleColors.orange,
										3.1,
										2,
									);
									sfx.pop();
								}
								enemies.splice(e, 1);
								registerMultiKill(enemy.x, enemy.z);
								onEnemyDefeated(enemy.x, enemy.z);
								if (isBomber) detonateBomber(enemy.x, enemy.z);
							} else {
								sfx.hit();
							}
							consumed = true;
							break;
						}
					}
				}

				if (!consumed && boss.active) {
					if (
						Math.abs(nx - boss.x) < 1.6 + radius &&
						nextZ - 1.35 <= boss.z &&
						prevZ + 1.35 >= boss.z
					) {
						const critChance = runCritChance(overdriveTimer > 0);
						const crit = Math.random() < critChance;
						const dealt = bdmg * (crit ? 2 : 1);
						boss.hp -= dealt;
						boss.flash = crit ? 1 : 0.82;
						raiseShake(crit ? 0.24 : 0.1);
						spawnParticles(
							nx,
							1.3,
							boss.z + 1.1,
							crit ? 5 : 2,
							crit ? particleColors.orange : particleColors.yellow,
							crit ? 4.2 : 3.2,
							crit ? 2.6 : 2,
						);
						sfx.hit();
						consumed = true;
						if (crit) {
							registerCombo(1, 0.015);
							if (popupCooldown <= 0) {
								popupCooldown = 0.16;
								spawnPopup(
									`CRIT ${Math.round(dealt)}`,
									boss.x + (Math.random() - 0.5) * 1.4,
									3.2,
									boss.z + 1.2,
									ACCENT_GOLD,
									1.28,
								);
							}
						}
						if (boss.hp <= 0) {
							startBossFinale();
							return;
						}
					}
				}
			}

			if (consumed) {
				bulletCount -= 1;
				if (i < bulletCount) {
					bulletX[i] = bulletX[bulletCount] ?? 0;
					bulletZ[i] = bulletZ[bulletCount] ?? 0;
					bulletVx[i] = bulletVx[bulletCount] ?? 0;
					bulletDamage[i] = bulletDamage[bulletCount] ?? 1;
					bulletRadius[i] = bulletRadius[bulletCount] ?? 0;
					bulletTier[i] = bulletTier[bulletCount] ?? 0;
					paintBullet(i);
				}
			} else {
				bulletX[i] = nx;
				bulletZ[i] = nextZ;
				i += 1;
			}
		}
	};

	const updateAtmosphere = (speed: number, dt: number) => {
		if (reducedMotion) return;
		const scroll = speed * dt;
		for (let i = 0; i < MOTE_COUNT; i += 1) {
			let z = (moteZ[i] ?? 0) + scroll;
			while (z > SCENERY_WRAP_Z) z -= MOTE_SPAN;
			moteZ[i] = z;
			const phase = motePhase[i] ?? 0;
			const offset = i * 3;
			motePositions[offset] =
				(moteBaseX[i] ?? 0) + Math.sin(elapsed * 0.35 + phase) * 0.42;
			motePositions[offset + 1] =
				(moteBaseY[i] ?? 0) + Math.sin(elapsed * 0.5 + phase * 1.7) * 0.18;
			motePositions[offset + 2] = z;
		}
		motePositionAttribute.needsUpdate = true;
	};

	const updateWorld = (speed: number, dt: number) => {
		for (let i = 0; i < DASH_COUNT; i += 1) {
			let z = (dashZ[i] ?? 0) + speed * dt;
			while (z > SCENERY_WRAP_Z) z -= DASH_SPAN;
			dashZ[i] = z;
			writeInstanceTransform(dashMatrixArray, i, 0, 0.03, z, 1, 0);
		}
		dashMesh.instanceMatrix.needsUpdate = true;
		for (let i = 0; i < CHEVRON_COUNT; i += 1) {
			let z = (chevronZ[i] ?? 0) + speed * dt;
			while (z > SCENERY_WRAP_Z) z -= CHEVRON_SPAN;
			chevronZ[i] = z;
			writeInstanceTransform(
				chevronMatrixArray,
				i,
				i % 2 === 0 ? -2.1 : 2.1,
				0.032,
				z,
				1,
				0,
			);
		}
		chevronMesh.instanceMatrix.needsUpdate = true;
		for (let i = 0; i < TREE_COUNT; i += 1) {
			let z = (treeZ[i] ?? 0) + speed * dt;
			while (z > SCENERY_WRAP_Z) z -= TREE_SPAN;
			treeZ[i] = z;
			const scale = treeScale[i] ?? 1;
			writeInstanceTransform(
				treeMatrixArray,
				i,
				treeX[i] ?? 0,
				1.23 * scale,
				z,
				scale,
				0,
			);
		}
		treeMesh.instanceMatrix.needsUpdate = true;
		updateAtmosphere(speed, dt);
	};

	const cuePowerupEnd = (label: string, accent: string, tint: THREE.Color) => {
		spawnPopup(label, playerX, 2.1, PLAYER_Z - 1.1, accent, 0.9);
		spawnParticles(
			playerX,
			1,
			PLAYER_Z - 0.7,
			reducedMotion ? 4 : 10,
			tint,
			3.2,
			2,
		);
		raiseShake(0.1);
		emitHud();
	};

	const updatePlaying = (dt: number) => {
		const speed = 14 + Math.min(stage, 8) * 0.7;
		if (comboTimer > 0) {
			comboTimer -= dt;
			if (comboTimer <= 0) {
				comboTimer = 0;
				combo = 0;
			}
		}
		if (multiKillTimer > 0) {
			multiKillTimer -= dt;
			if (multiKillTimer <= 0) {
				multiKillTimer = 0;
				multiKillCount = 0;
			}
		}
		if (overdriveTimer > 0) {
			overdriveTimer -= dt;
			if (overdriveTimer <= 0) {
				overdriveTimer = 0;
				setOverdriveVisual(false);
				spawnPopup(
					"OVERDRIVE END",
					playerX,
					2.1,
					PLAYER_Z - 1.1,
					"#7fe3ff",
					0.9,
				);
				spawnParticles(
					playerX,
					1,
					PLAYER_Z - 0.7,
					reducedMotion ? 5 : 12,
					particleColors.cyan,
					3.4,
					2.2,
				);
				raiseShake(0.14);
				emitHud();
			}
		}
		if (shieldTimer > 0) {
			shieldTimer = Math.max(0, shieldTimer - dt);
			if (shieldTimer === 0) {
				cuePowerupEnd("SHIELD END", SHIELD_CYAN, particleColors.cyan);
			}
		}
		if (rapidTimer > 0) {
			rapidTimer = Math.max(0, rapidTimer - dt);
			if (rapidTimer === 0) {
				cuePowerupEnd("RAPID END", RAPID_LIME, particleColors.lime);
			}
		}
		if (magnetTimer > 0) {
			magnetTimer = Math.max(0, magnetTimer - dt);
			if (magnetTimer === 0) {
				cuePowerupEnd("MAGNET END", MAGNET_VIOLET, particleColors.violet);
			}
		}
		popupCooldown = Math.max(0, popupCooldown - dt);
		if (squadEvolveTimer > 0) {
			squadEvolveTimer = Math.max(0, squadEvolveTimer - dt);
		}
		let move = 0;
		if (keys.left) move -= 1;
		if (keys.right) move += 1;
		if (move !== 0) {
			targetX = clamp(targetX + move * 8 * dt, -PLAYER_LIMIT, PLAYER_LIMIT);
		}
		targetX = clamp(targetX, -PLAYER_LIMIT, PLAYER_LIMIT);
		playerX += (targetX - playerX) * (1 - Math.exp(-dt * 12));
		const steerDelta = clamp((targetX - playerX) * 1.8, -1, 1);
		const leanTarget = steerDelta * 0.14 * (reducedMotion ? 0.35 : 1);
		squadLean += (leanTarget - squadLean) * (1 - Math.exp(-dt * 12));
		squadRecoil *= Math.exp(-dt * 16);

		stageTime += dt;
		const bossTime = bossTimeForStage(stage);
		if (finaleTimer <= 0 && !boss.active && stageTime < bossTime - 5) {
			gateTimer -= dt;
			if (gateTimer <= 0) {
				spawnGatePair();
				gateTimer = Math.max(5.6, 8.6 - Math.min(stage, 5) * 0.45);
			}
			barrelTimer -= dt;
			if (barrelTimer <= 0) {
				if (spawnBarrel()) {
					barrelTimer = 5.2;
				} else {
					barrelTimer = 0;
				}
			}
			waveTimer -= dt;
			if (waveTimer <= 0) {
				if (spawnEnemyWave()) {
					waveTimer = Math.max(1.25, 2.9 - stage * 0.12);
				} else {
					waveTimer = 0;
				}
			}
			hazardTimer -= dt;
			if (hazardTimer <= 0) {
				if (spawnHazard()) {
					hazardTimer = stage === 1 ? 14 : Math.max(3.2, 7.2 - stage * 0.45);
				} else {
					hazardTimer = 0;
				}
			}
			hordeTimer -= dt;
			if (hordeTimer <= 0) {
				triggerHordeRush();
				hordeTimer = Math.max(7, 12 - stage * 0.2);
			}
		}
		if (finaleTimer <= 0 && !boss.active && stageTime >= bossTime) spawnBoss();

		if (finaleTimer <= 0) {
			fireAccum +=
				fireRate *
				(rapidTimer > 0 ? RAPID_FIRE_MULT : 1) *
				(overdriveTimer > 0 ? OVERDRIVE_FIRE_MULT : 1) *
				dt;
			let volleys = Math.floor(fireAccum);
			if (volleys > 0) {
				fireAccum -= volleys;
				if (volleys > 4) volleys = 4;
				for (let v = 0; v < volleys; v += 1) fireVolley();
			}
		}

		updateWorld(speed, dt);
		updateGates(speed, dt);
		updateBarrels(speed, dt);
		updateHazards(speed, dt);
		if (phase !== "playing") return;
		updateEnemies(speed, dt);
		if (phase !== "playing") return;
		updateBoss(dt);
		if (phase !== "playing") return;
		updatePickups(speed, dt);
		updateBullets(dt);
		if (phase !== "playing") return;

		if (toastTimer > 0) {
			toastTimer -= dt;
			if (toastTimer <= 0) {
				toast = "";
				emitHud();
			}
		}
		hudTimer -= dt;
		if (hudTimer <= 0) {
			hudTimer = 0.1;
			emitHud();
		}
	};

	const updateParticles = (dt: number) => {
		if (!particleDirty) {
			particleMesh.count = 0;
			return;
		}
		let anyAlive = false;
		for (let i = 0; i < PARTICLE_CAP; i += 1) {
			if ((particleAlive[i] ?? 0) === 0) continue;
			const life = (particleLife[i] ?? 0) - dt;
			if (life <= 0) {
				particleLife[i] = 0;
				particleAlive[i] = 0;
				writeInstanceTransform(particleMatrixArray, i, 0, -50, 0, 0, 0);
				continue;
			}
			anyAlive = true;
			particleLife[i] = life;
			const px = (particleX[i] ?? 0) + (particleVx[i] ?? 0) * dt;
			const py = Math.max(
				0.05,
				(particleY[i] ?? 0) + (particleVy[i] ?? 0) * dt,
			);
			const pz = (particleZ[i] ?? 0) + (particleVz[i] ?? 0) * dt;
			const vy = (particleVy[i] ?? 0) - 13 * dt;
			particleX[i] = px;
			particleY[i] = py;
			particleZ[i] = pz;
			particleVy[i] = vy;
			const maxLife = Math.max(0.001, particleMaxLife[i] ?? 1);
			const scale =
				(particleSize[i] ?? 1) * Math.max(0.05, Math.min(1, life / maxLife));
			writeInstanceTransform(
				particleMatrixArray,
				i,
				px,
				py,
				pz,
				scale,
				life * 9,
			);
		}
		particleMesh.count = anyAlive ? PARTICLE_CAP : 0;
		particleMesh.instanceMatrix.needsUpdate = true;
		particleDirty = anyAlive;
	};

	const updateSquadMesh = (time: number) => {
		const count = Math.min(Math.max(0, Math.floor(squad)), SQUAD_CAP);
		if (soldierGearTier !== weaponTier) {
			soldierGearTier = weaponTier;
			plateMesh.geometry = plateGeometries[weaponTier];
			headMesh.geometry = headGeometries[weaponTier];
			visorMesh.geometry = visorGeometries[weaponTier];
			weaponBodyMesh.geometry = weaponBodyGeometries[weaponTier];
			weaponBarrelMesh.geometry = weaponBarrelGeometries[weaponTier];
			if (weaponTier >= 2) {
				pauldronMesh.geometry = pauldronGeometries[weaponTier === 2 ? 0 : 1];
			}
		}
		bodyMesh.count = count;
		plateMesh.count = count;
		headMesh.count = count;
		visorMesh.count = count;
		weaponBodyMesh.count = count;
		weaponBarrelMesh.count = count;
		pauldronMesh.count = weaponTier >= 2 ? count : 0;
		const evolvePulse =
			squadEvolveTimer > 0
				? 1 +
					Math.sin((1 - squadEvolveTimer / SQUAD_EVOLVE_DURATION) * Math.PI) *
						(reducedMotion ? 0.08 : 0.18)
				: 1;
		const halfColumns = (SQUAD_COLS - 1) / 2;
		for (let i = 0; i < count; i += 1) {
			const column = i % SQUAD_COLS;
			const row = Math.floor(i / SQUAD_COLS);
			const phase = time * 8.6 + i * 0.47 + column * 0.18;
			const bob = Math.abs(Math.sin(phase * 0.5)) * 0.065;
			const stride = Math.cos(phase) * 0.03;
			const sway = Math.sin(phase * 0.5) * 0.018;
			const x = playerX + (column - halfColumns) * SQUAD_GAP_X + sway;
			const z = SQUAD_FRONT_Z + row * SQUAD_GAP_Z + stride;
			writeLayeredTransform(
				soldierMatrixBuffers,
				i,
				x,
				0.03 + bob,
				z,
				evolvePulse,
				0,
				0,
				squadLean,
				squadRecoil * 0.028,
			);
			writeInstanceTransform(shadowMatrixArray, i, x, 0.06, z, 0.34, 0);
		}
		if (count > 0) {
			bodyMesh.instanceMatrix.needsUpdate = true;
			plateMesh.instanceMatrix.needsUpdate = true;
			headMesh.instanceMatrix.needsUpdate = true;
			visorMesh.instanceMatrix.needsUpdate = true;
			weaponBodyMesh.instanceMatrix.needsUpdate = true;
			weaponBarrelMesh.instanceMatrix.needsUpdate = true;
			if (weaponTier >= 2) pauldronMesh.instanceMatrix.needsUpdate = true;
		}
	};

	const activeLaneBuff = (): number => {
		if (overdriveTimer > 0) return 0;
		if (rapidTimer > 0) return 1;
		if (magnetTimer > 0) return 2;
		if (shieldTimer > 0) return 3;
		return -1;
	};

	const updateBuffVisuals = () => {
		const activeBuff = activeLaneBuff();
		const nextTint =
			activeBuff === 0
				? 4
				: activeBuff === 1
					? 2
					: activeBuff === 2
						? 3
						: activeBuff === 3
							? 1
							: 0;
		if (nextTint !== squadTintState || weaponTier !== squadPaletteTier) {
			squadTintState = nextTint;
			squadPaletteTier = weaponTier;
			applySoldierPalette(weaponTier, nextTint);
		}
		const ringTone = magnetTimer > 0 ? 2 : shieldTimer > 0 ? 1 : 0;
		if (ringTone > 0) {
			buffRing.visible = true;
			buffRing.position.set(playerX, 0.09, SQUAD_FRONT_Z + 0.4);
			if (ringTone !== ringTintState) {
				ringTintState = ringTone;
				buffRingMaterial.color.set(
					ringTone === 1 ? SHIELD_CYAN : MAGNET_VIOLET,
				);
			}
			const shieldRing = ringTone === 1;
			const wave = reducedMotion
				? 0
				: Math.sin(elapsed * (shieldRing ? 5.5 : 3.5));
			const pulse = 1 + wave * (shieldRing ? 0.05 : 0.12);
			if (shieldRing) {
				buffRing.scale.set(1.22 * pulse, 1, 0.8 * pulse);
			} else {
				buffRing.scale.set(1.7 * pulse, 1, 1.15 * (1 + wave * 0.08));
			}
			buffRingMaterial.opacity = reducedMotion ? 0.62 : 0.5 + wave * 0.16;
		} else {
			buffRing.visible = false;
		}
	};

	const applyEnemyFlash = (
		material: THREE.MeshStandardMaterial,
		baseEmissive: THREE.Color,
		baseIntensity: number,
		flash: number,
	) => {
		material.emissive.copy(baseEmissive).lerp(ENEMY_FLASH_COLOR, flash);
		material.emissiveIntensity = baseIntensity + flash * 1.8;
	};

	const updateEnemyMesh = () => {
		const count = Math.min(enemies.length, ENEMY_CAP);
		const squadCount = Math.min(Math.max(0, Math.floor(squad)), SQUAD_CAP);
		let runnerCount = 0;
		let scoutCount = 0;
		let bruteCount = 0;
		let swarmerCount = 0;
		let bomberCount = 0;
		let runnerFlash = 0;
		let scoutFlash = 0;
		let bruteFlash = 0;
		let swarmerFlash = 0;
		let bomberFlash = 0;
		for (let i = 0; i < count; i += 1) {
			const enemy = enemies[i];
			if (!enemy) continue;
			const hitImpulse = reducedMotion ? 0 : enemy.flash;
			const modelScale = enemy.scale * (1 + hitImpulse * 0.05);
			if (enemy.kind === "scout") {
				if (enemy.flash > scoutFlash) scoutFlash = enemy.flash;
				const phase = elapsed * 19 + i * 1.9;
				const bounce = Math.abs(Math.sin(phase));
				writeLayeredTransform(
					scoutBuffers,
					scoutCount,
					enemy.x + Math.sin(phase * 0.5) * 0.045,
					0.025 + bounce * 0.085,
					enemy.z + Math.sin(phase) * 0.06,
					modelScale,
					Math.sin(phase * 0.55) * 0.14,
					hitImpulse,
				);
				scoutCount += 1;
			} else if (enemy.kind === "brute") {
				const phase = elapsed * 5.2 + i * 1.35;
				const stomp = Math.abs(Math.sin(phase));
				const swing = Math.sin(phase * 0.5);
				writeLayeredTransform(
					bruteBuffers,
					bruteCount,
					enemy.x + swing * 0.045,
					0.025 + stomp * 0.085,
					enemy.z + Math.sin(phase) * 0.05,
					modelScale * (1 + stomp * 0.035),
					swing * 0.16,
					hitImpulse,
				);
				bruteCount += 1;
				if (enemy.flash > bruteFlash) bruteFlash = enemy.flash;
			} else if (enemy.kind === "swarmer") {
				const phase = elapsed * 16 + i * 2.1;
				const zig = Math.sin(phase);
				writeLayeredTransform(
					swarmerBuffers,
					swarmerCount,
					enemy.x + zig * 0.16,
					0.04 + Math.abs(Math.sin(phase * 1.4)) * 0.035,
					enemy.z + Math.cos(phase * 0.8) * 0.06,
					modelScale * (1 + Math.abs(zig) * 0.03),
					zig * 0.22,
					hitImpulse,
				);
				swarmerCount += 1;
				if (enemy.flash > swarmerFlash) swarmerFlash = enemy.flash;
			} else if (enemy.kind === "bomber") {
				const phase = elapsed * 7 + i * 1.7;
				const pulse = reducedMotion ? 0.5 : 0.5 + Math.sin(phase) * 0.5;
				writeLayeredTransform(
					bomberBuffers,
					bomberCount,
					enemy.x,
					0.04 + Math.sin(phase * 0.9) * 0.03,
					enemy.z,
					modelScale * (1 + pulse * 0.06),
					Math.sin(phase * 0.5) * 0.18,
					hitImpulse,
				);
				bomberCount += 1;
				if (enemy.flash > bomberFlash) bomberFlash = enemy.flash;
			} else {
				if (enemy.flash > runnerFlash) runnerFlash = enemy.flash;
				const phase = elapsed * 8 + i * 1.25;
				const lunge = Math.max(0, Math.sin(phase));
				writeLayeredTransform(
					runnerBuffers,
					runnerCount,
					enemy.x,
					0.03 + lunge * 0.045,
					enemy.z + lunge * 0.16,
					modelScale,
					Math.sin(elapsed * 4 + i * 0.9) * 0.08,
					hitImpulse,
				);
				runnerCount += 1;
			}
			writeInstanceTransform(
				shadowMatrixArray,
				squadCount + i,
				enemy.x,
				0.06,
				enemy.z,
				enemy.radius * 1.65 * enemy.scale,
				0,
			);
		}
		applyEnemyFlash(
			runnerArmorMaterial,
			RUNNER_ARMOR_EMISSIVE,
			0.55,
			runnerFlash,
		);
		applyEnemyFlash(runnerTrimMaterial, RUNNER_TRIM_EMISSIVE, 0.3, runnerFlash);
		applyEnemyFlash(scoutArmorMaterial, SCOUT_ARMOR_EMISSIVE, 0.45, scoutFlash);
		applyEnemyFlash(scoutTrimMaterial, SCOUT_TRIM_EMISSIVE, 0.3, scoutFlash);
		applyEnemyFlash(scoutHornMaterial, SCOUT_HORN_EMISSIVE, 0.7, scoutFlash);
		applyEnemyFlash(bruteArmorMaterial, BRUTE_ARMOR_EMISSIVE, 0.45, bruteFlash);
		applyEnemyFlash(bruteTrimMaterial, BRUTE_TRIM_EMISSIVE, 0.35, bruteFlash);
		applyEnemyFlash(bruteCrestMaterial, BRUTE_CREST_EMISSIVE, 0.6, bruteFlash);
		applyEnemyFlash(
			swarmerArmorMaterial,
			SWARMER_ARMOR_EMISSIVE,
			0.55,
			swarmerFlash,
		);
		swarmerAccentMaterial.color
			.copy(SWARMER_ACCENT_BASE)
			.lerp(ENEMY_FLASH_COLOR, swarmerFlash);
		applyEnemyFlash(
			bomberArmorMaterial,
			BOMBER_ARMOR_EMISSIVE,
			0.6,
			bomberFlash,
		);
		const bomberPulse = reducedMotion ? 0.5 : 0.5 + Math.sin(elapsed * 7) * 0.5;
		bomberArmorMaterial.emissiveIntensity += bomberPulse * 0.8;
		bomberCoreMaterial.color
			.copy(BOMBER_CORE_BASE)
			.lerp(BOMBER_CORE_PEAK, bomberPulse)
			.lerp(ENEMY_FLASH_COLOR, bomberFlash);
		bomberBandMaterial.color
			.copy(BOMBER_BAND_BASE)
			.lerp(BOMBER_BAND_PEAK, 1 - bomberPulse)
			.lerp(ENEMY_FLASH_COLOR, bomberFlash);
		syncInstanceLayers(runnerLayers, runnerCount);
		syncInstanceLayers(scoutLayers, scoutCount);
		syncInstanceLayers(bruteLayers, bruteCount);
		syncInstanceLayers(swarmerLayers, swarmerCount);
		syncInstanceLayers(bomberLayers, bomberCount);
		shadowMesh.count = Math.min(SHADOW_CAP, squadCount + count);
		if (shadowMesh.count > 0) shadowMesh.instanceMatrix.needsUpdate = true;
	};

	const updateBulletMesh = () => {
		bulletMesh.count = bulletCount;
		for (let i = 0; i < bulletCount; i += 1) {
			const offset = i * 16;
			const radius = bulletRadius[i] ?? 0;
			const tier = bulletTier[i] ?? 0;
			const width = (1 + radius * 2.2) * (BULLET_WIDTH_SCALES[tier] ?? 1);
			const length = (1 + radius * 0.4) * (BULLET_LENGTH_SCALES[tier] ?? 1);
			bulletMatrixArray[offset] = width;
			bulletMatrixArray[offset + 5] = width;
			bulletMatrixArray[offset + 10] = length;
			bulletMatrixArray[offset + 12] = bulletX[i] ?? 0;
			bulletMatrixArray[offset + 13] = 0.62;
			bulletMatrixArray[offset + 14] = bulletZ[i] ?? 0;
		}
		if (bulletCount > 0) bulletMesh.instanceMatrix.needsUpdate = true;
	};

	const updatePickupMesh = () => {
		const count = Math.min(pickups.length, PICKUP_CAP);
		pickupMesh.count = count;
		if (count === 0) return;
		for (let i = 0; i < count; i += 1) {
			const pickup = pickups[i];
			if (!pickup) continue;
			const powerup =
				pickup.kind === "shield" ||
				pickup.kind === "rapid" ||
				pickup.kind === "magnet";
			const baseScale =
				pickup.kind === "weapon"
					? 1.5
					: powerup
						? 1.55
						: pickup.burst > 0
							? 2.1
							: 1.1;
			const bob = reducedMotion
				? 0
				: Math.sin(elapsed * (powerup ? 7 : 6) + pickup.phase) * 0.14;
			const floorClearance = baseScale * 0.3 + 0.12;
			const y = Math.max(floorClearance, 1.0 + bob);
			const spin = reducedMotion
				? pickup.phase
				: elapsed * (powerup ? 5.5 : 4.2) + pickup.phase;
			writeInstanceTransform(
				pickupMatrixArray,
				i,
				pickup.x,
				y,
				pickup.z,
				baseScale,
				spin,
			);
			pickupMesh.setColorAt(i, pickupColors[pickup.kind]);
		}
		pickupMesh.instanceMatrix.needsUpdate = true;
		if (pickupMesh.instanceColor) pickupMesh.instanceColor.needsUpdate = true;
	};

	const pauseGame = () => {
		if (phase !== "playing") return;
		phase = "paused";
		clearSteering();
		releaseDrag();
		clearReticle();
		shake = 0;
		hurtId = 0;
		emitHud();
	};

	const resumeGame = () => {
		if (phase !== "paused") return;
		phase = "playing";
		lastFrame = performance.now();
		sfx.resume();
		emitHud();
	};

	const togglePause = () => {
		if (phase === "playing") pauseGame();
		else if (phase === "paused") resumeGame();
	};

	const updateCamera = (dt: number) => {
		shake *= Math.exp(-dt * 6.5);
		if (shake < 0.004) shake = 0;
		const sway = reducedMotion ? 0.12 : 1;
		const activeShake = reducedMotion ? 0 : shake;
		const shakeX = Math.sin(elapsed * 53) * activeShake * 0.55;
		const shakeY = Math.cos(elapsed * 47) * activeShake * 0.4;
		if (reducedMotion) {
			squadZoom = 0;
		} else {
			const zoomTarget = clamp(
				(squad - SQUAD_ZOOM_START) / SQUAD_ZOOM_RANGE,
				0,
				1,
			);
			squadZoom += (zoomTarget - squadZoom) * (1 - Math.exp(-dt * 2.5));
		}
		const finaleLift = reducedMotion
			? 0
			: Math.sin(
					Math.max(0, Math.min(1, 1 - finaleTimer / FINALE_DURATION)) * Math.PI,
				) * 1.15;
		camera.position.set(
			playerX * 0.36 + Math.sin(elapsed * 0.55) * 0.14 * sway + shakeX,
			CAMERA_BASE_Y +
				squadZoom * SQUAD_ZOOM_Y +
				finaleLift +
				Math.sin(elapsed * 0.8) * 0.1 * sway +
				shakeY,
			CAMERA_BASE_Z + squadZoom * SQUAD_ZOOM_Z,
		);
		camera.lookAt(playerX * 0.18, 0.8, -7.5);
		const overdriveKick =
			overdriveTimer > 0 && !reducedMotion ? OVERDRIVE_FOV_KICK : 0;
		const rapidKick = rapidTimer > 0 && !reducedMotion ? RAPID_FOV_KICK : 0;
		if (reducedMotion) {
			evolveFovKick = 0;
		} else {
			evolveFovKick *= Math.exp(-dt * 6);
		}
		const fovKick = Math.min(
			MAX_FOV_KICK,
			overdriveKick + rapidKick + evolveFovKick,
		);
		const targetFov = cameraFovForAspect(camera.aspect) + fovKick;
		if (Math.abs(camera.fov - targetFov) > 0.01) {
			camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 6));
			camera.updateProjectionMatrix();
		}
	};

	const updateReticle = (dt: number) => {
		const active = dragging || keys.left || keys.right;
		const target = active ? 0.62 : 0;
		if (reducedMotion) {
			reticleOpacity = target;
		} else {
			reticleOpacity +=
				(target - reticleOpacity) * (1 - Math.exp(-dt * (active ? 16 : 9)));
		}
		if (reticleOpacity < 0.01) {
			reticleOpacity = 0;
			reticle.visible = false;
			return;
		}
		reticle.visible = true;
		reticleMaterial.opacity = reticleOpacity;
		reticle.position.x = targetX;
		const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 6.2) * 0.05;
		reticle.scale.setScalar(pulse);
	};

	const updateShockwave = (dt: number) => {
		if (shockwaveTimer <= 0) return;
		const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
		shockwaveTimer = Math.max(0, shockwaveTimer - safeDt);
		const progress = Math.max(
			0,
			Math.min(1, 1 - shockwaveTimer / SHOCKWAVE_DURATION),
		);
		if (reducedMotion) {
			shockwaveRing.scale.set(2.3, 1, 2.3);
		} else {
			const eased = 1 - (1 - progress) * (1 - progress);
			const scale = 0.6 + eased * 2.9;
			shockwaveRing.scale.set(scale, 1, scale);
		}
		shockwaveMaterial.opacity = Math.max(0, 1 - progress) * 0.95;
		if (shockwaveTimer <= 0) shockwaveRing.visible = false;
	};

	const updateLaneBoost = () => {
		const activeBuff = activeLaneBuff();
		if (activeBuff < 0) {
			if (boss.active && boss.enraged) {
				const pulse = reducedMotion ? 0.5 : 0.5 + Math.sin(elapsed * 7) * 0.5;
				const fade = 0.22 + pulse * 0.12;
				dashMaterial.color
					.copy(biomeDashColor)
					.lerp(BOSS_PHASE_TWO_CORE, fade * 0.75);
				chevronMaterial.color
					.copy(biomeDashColor)
					.lerp(BOSS_PHASE_TWO_CORE, fade);
				chevronMaterial.opacity = 0.18 + pulse * 0.06;
				return;
			}
			dashMaterial.color.copy(biomeDashColor);
			chevronMaterial.color.copy(biomeDashColor);
			chevronMaterial.opacity = 0.17;
			return;
		}
		const isOverdrive = activeBuff === 0;
		const tint = isOverdrive
			? LANE_OVERDRIVE_TINT
			: activeBuff === 1
				? CURB_EMISSIVE_RAPID
				: activeBuff === 2
					? CURB_EMISSIVE_MAGNET
					: CURB_EMISSIVE_SHIELD;
		const frequency = isOverdrive
			? 10
			: activeBuff === 1
				? 8
				: activeBuff === 2
					? 6
					: 7;
		const dashBlend = isOverdrive ? 0.48 : 0.24;
		const chevronBlend = isOverdrive ? 0.58 : 0.3;
		const baseOpacity = isOverdrive ? 0.24 : 0.2;
		const opacityRange = isOverdrive ? 0.12 : 0.06;
		const pulse = reducedMotion
			? 0.5
			: 0.5 + Math.sin(elapsed * frequency) * 0.5;
		dashMaterial.color
			.copy(biomeDashColor)
			.lerp(tint, dashBlend + pulse * (dashBlend * 0.45));
		chevronMaterial.color
			.copy(biomeDashColor)
			.lerp(tint, chevronBlend + pulse * (chevronBlend * 0.25));
		chevronMaterial.opacity = baseOpacity + pulse * opacityRange;
	};

	const updateCurbEmissive = () => {
		const activeBuff = activeLaneBuff();
		if (activeBuff === 0) {
			curbMaterial.emissive.copy(CURB_EMISSIVE_OVERDRIVE);
			curbMaterial.emissiveIntensity =
				0.65 + (reducedMotion ? 0 : Math.sin(elapsed * 10) * 0.3);
		} else if (activeBuff === 1) {
			curbMaterial.emissive.copy(CURB_EMISSIVE_RAPID);
			curbMaterial.emissiveIntensity = reducedMotion
				? 0.5
				: 0.42 + Math.sin(elapsed * 6) * 0.12;
		} else if (activeBuff === 2) {
			curbMaterial.emissive.copy(CURB_EMISSIVE_MAGNET);
			curbMaterial.emissiveIntensity = reducedMotion
				? 0.5
				: 0.42 + Math.sin(elapsed * 4.5) * 0.12;
		} else if (activeBuff === 3) {
			curbMaterial.emissive.copy(CURB_EMISSIVE_SHIELD);
			curbMaterial.emissiveIntensity = reducedMotion
				? 0.5
				: 0.42 + Math.sin(elapsed * 5.5) * 0.12;
		} else if (boss.active && boss.enraged) {
			const pulse = reducedMotion ? 0.5 : 0.5 + Math.sin(elapsed * 7) * 0.5;
			curbMaterial.emissive.copy(BOSS_PHASE_TWO_CORE);
			curbMaterial.emissiveIntensity = 0.22 + pulse * 0.16;
		} else {
			curbMaterial.emissive.copy(CURB_EMISSIVE_OFF);
			curbMaterial.emissiveIntensity = 0;
		}
	};

	const updateFrame = (dt: number) => {
		const moteOpacity = reducedMotion ? MOTE_REDUCED_OPACITY : MOTE_OPACITY;
		if (moteMaterial.opacity !== moteOpacity)
			moteMaterial.opacity = moteOpacity;
		const shaftOpacity = reducedMotion
			? LIGHT_SHAFT_REDUCED_OPACITY
			: LIGHT_SHAFT_OPACITY;
		if (shaftMaterial.opacity !== shaftOpacity) {
			shaftMaterial.opacity = shaftOpacity;
		}
		if (stageBannerTimer > 0) {
			stageBannerTimer -= dt;
			if (stageBannerTimer <= 0) {
				stageBannerTimer = 0;
				stageBanner = "";
				emitHud();
			}
		}
		if (phase === "playing") {
			if (hitstopTimer > 0) {
				hitstopTimer = Math.max(0, hitstopTimer - dt);
			} else {
				updatePlaying(dt);
			}
		} else if (phase !== "paused" && toastTimer > 0) {
			toastTimer -= dt;
			if (toastTimer <= 0) {
				toast = "";
				emitHud();
			}
		}
		updateCurbEmissive();
		updateLaneBoost();
		updateParticles(dt);
		updatePopups(dt);
		updateMuzzleFlashes(dt);
		updateCamera(dt);
		updateReticle(dt);
		updateShockwave(dt);
		updateSquadMesh(elapsed);
		updateBuffVisuals();
		updateEnemyMesh();
		updateBulletMesh();
		updatePickupMesh();
		renderer.render(scene, camera);
	};

	const tick = (now: number) => {
		const rawDelta = (now - lastFrame) / 1000;
		const realDt = Number.isFinite(rawDelta)
			? Math.min(0.05, Math.max(0, rawDelta))
			: 0;
		lastFrame = now;
		let dt = realDt;
		if (finaleTimer > 0 && phase === "playing") {
			finaleTimer = Math.max(0, finaleTimer - realDt);
			if (!reducedMotion) dt = realDt * FINALE_TIME_SCALE;
			if (finaleTimer <= 0) {
				finaleTimer = 0;
				dt = realDt;
				endStage("won");
			}
		}
		if (phase !== "paused") elapsed += dt;
		updateFrame(phase === "paused" ? 0 : dt);
	};

	const resize = () => {
		const parent = canvas.parentElement;
		const width = parent?.clientWidth ?? window.innerWidth;
		const height = parent?.clientHeight ?? window.innerHeight;
		if (width <= 0 || height <= 0) return;
		renderer.setPixelRatio(displayPixelRatio());
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		camera.fov = cameraFovForAspect(camera.aspect);
		camera.updateProjectionMatrix();
		dragSpan = Math.max(140, width * 0.55);
	};

	const isInteractiveTarget = (target: EventTarget | null): boolean => {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return (
			tag === "BUTTON" ||
			tag === "A" ||
			tag === "INPUT" ||
			tag === "TEXTAREA" ||
			tag === "SELECT"
		);
	};

	const isEditableTarget = (target: EventTarget | null): boolean => {
		if (!(target instanceof HTMLElement)) return false;
		if (target.isContentEditable) return true;
		const tag = target.tagName;
		return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
	};

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (isEditableTarget(event.target)) return;
		sfx.resume();
		if (event.code === "Escape" || event.code === "KeyP") {
			if (!event.repeat) togglePause();
			return;
		}
		if (event.code === "ArrowLeft" || event.code === "KeyA") {
			if (phase !== "playing") return;
			keys.left = true;
			event.preventDefault();
			return;
		}
		if (event.code === "ArrowRight" || event.code === "KeyD") {
			if (phase !== "playing") return;
			keys.right = true;
			event.preventDefault();
			return;
		}
		if (event.code === "KeyM") {
			if (!event.repeat) options.onMuteToggle();
			return;
		}
		if (event.repeat) return;
		if (event.code === "Space" || event.code === "Enter") {
			if (isInteractiveTarget(event.target)) return;
			if (phase === "paused") {
				event.preventDefault();
				resumeGame();
				return;
			}
			if (phase === "ready" || phase === "lost") {
				event.preventDefault();
				startRun();
				return;
			}
			if (phase === "won") {
				event.preventDefault();
				nextStage();
				return;
			}
			if (phase === "playing") event.preventDefault();
			return;
		}
		if (event.code === "KeyR") {
			if (phase === "playing") {
				if (finaleTimer > 0) {
					finaleTimer = 0;
					endStage("won");
				}
				return;
			}
			startRun();
		}
	};

	const onKeyUp = (event: KeyboardEvent) => {
		if (event.code === "ArrowLeft" || event.code === "KeyA") {
			keys.left = false;
		} else if (event.code === "ArrowRight" || event.code === "KeyD") {
			keys.right = false;
		}
	};

	const onBlur = () => {
		clearSteering();
		releaseDrag();
		clearReticle();
		if (phase === "playing") pauseGame();
	};

	const onVisibilityChange = () => {
		if (document.hidden && phase === "playing") pauseGame();
	};

	const onContextLost = (event: Event) => {
		event.preventDefault();
		if (phase === "playing") pauseGame();
	};

	const onContextRestored = () => {
		resize();
		applyBiome(stage);
	};

	const setMuted = (value: boolean) => {
		muted = value;
		sfx.setMuted(value);
	};

	const onPointerDown = (event: PointerEvent) => {
		sfx.resume();
		if (phase !== "playing") return;
		if (event.pointerType === "mouse" && event.button !== 0) return;
		if (dragging) return;
		dragging = true;
		dragPointerId = event.pointerId;
		dragStartX = event.clientX;
		dragStartTarget = targetX;
		dragSpan = Math.max(140, canvas.clientWidth * 0.55);
		try {
			canvas.setPointerCapture(event.pointerId);
		} catch {
			releaseDrag();
		}
	};

	const onPointerMove = (event: PointerEvent) => {
		if (!dragging || event.pointerId !== dragPointerId) return;
		const delta = ((event.clientX - dragStartX) / dragSpan) * 5.6;
		targetX = clamp(dragStartTarget + delta, -PLAYER_LIMIT, PLAYER_LIMIT);
	};

	const onPointerUp = (event: PointerEvent) => {
		if (event.pointerId !== dragPointerId) return;
		releaseDrag();
	};

	const onLostPointerCapture = (event: PointerEvent) => {
		if (event.pointerId !== dragPointerId) return;
		releaseDrag();
	};

	const onPointerCancel = (event: PointerEvent) => {
		if (event.pointerId !== dragPointerId) return;
		releaseDrag();
		clearReticle();
	};

	const dispose = () => {
		renderer.setAnimationLoop(null);
		finaleTimer = 0;
		clearSteering();
		releaseDrag();
		window.removeEventListener("keydown", onKeyDown);
		window.removeEventListener("keyup", onKeyUp);
		window.removeEventListener("blur", onBlur);
		window.removeEventListener("resize", resize);
		document.removeEventListener("visibilitychange", onVisibilityChange);
		if (typeof motionQuery?.removeEventListener === "function") {
			motionQuery.removeEventListener("change", onMotionPreferenceChange);
		}
		canvas.removeEventListener("pointerdown", onPointerDown);
		canvas.removeEventListener("pointermove", onPointerMove);
		canvas.removeEventListener("pointerup", onPointerUp);
		canvas.removeEventListener("pointercancel", onPointerCancel);
		canvas.removeEventListener("lostpointercapture", onLostPointerCapture);
		canvas.removeEventListener("webglcontextlost", onContextLost);
		canvas.removeEventListener("webglcontextrestored", onContextRestored);
		if (resizeObserver) {
			resizeObserver.disconnect();
			resizeObserver = null;
		}
		while (gates.length > 0) removeGateAt(gates.length - 1);
		while (barrels.length > 0) {
			const barrel = barrels.pop();
			if (barrel) {
				scene.remove(barrel.group);
				disposeLabel(barrel.label);
			}
		}
		for (const label of labelPool) disposeLabelResources(label);
		labelPool.length = 0;
		enemies.length = 0;
		pickups.length = 0;
		bulletCount = 0;
		shadowMesh.count = 0;
		scene.traverse((object) => {
			if (object instanceof THREE.InstancedMesh) object.count = 0;
		});
		bossShadow.visible = false;
		for (const geometry of geometries) geometry.dispose();
		for (const material of materials) material.dispose();
		for (const texture of ownedTextures) texture.dispose();
		if (envTarget) {
			envTarget.dispose();
			envTarget = null;
		}
		pmremGenerator.dispose();
		hemiLight.dispose();
		sunLight.dispose();
		fillLight.dispose();
		scene.clear();
		renderer.dispose();
		sfx.dispose();
	};

	window.addEventListener("keydown", onKeyDown);
	window.addEventListener("keyup", onKeyUp);
	window.addEventListener("blur", onBlur);
	window.addEventListener("resize", resize);
	document.addEventListener("visibilitychange", onVisibilityChange);
	canvas.addEventListener("pointerdown", onPointerDown);
	canvas.addEventListener("pointermove", onPointerMove);
	canvas.addEventListener("pointerup", onPointerUp);
	canvas.addEventListener("pointercancel", onPointerCancel);
	canvas.addEventListener("lostpointercapture", onLostPointerCapture);
	canvas.addEventListener("webglcontextlost", onContextLost);
	canvas.addEventListener("webglcontextrestored", onContextRestored);

	if (typeof ResizeObserver === "function") {
		resizeObserver = new ResizeObserver(resize);
		resizeObserver.observe(canvas.parentElement ?? canvas);
	}
	resize();
	applyBiome(1);
	updateSquadMesh(0);
	updateCamera(0);
	emitHud();
	lastFrame = performance.now();
	renderer.setAnimationLoop(tick);

	return {
		startRun,
		nextStage,
		restartRun: () => startRun(),
		resume: resumeGame,
		togglePause,
		setMuted,
		setUpgrades,
		setSkillBonuses,
		applyPerk,
		resetBadges: () => {
			badgeChecked.clear();
		},
		dispose,
	};
};
