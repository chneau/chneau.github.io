import { Button, Card, Group, Switch, Text } from "@mantine/core";
import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	type EngraveResult,
	type EngraveSection,
	printPagesFor,
	renderEngravedSheet,
} from "../engrave";
import { groupSteps, type PhraseRange, type Piece } from "../pieces";

type SheetCanvasProps = {
	readonly piece: Piece;
	readonly section?: EngraveSection;
	readonly highlightIndex: number | null;
	readonly focusIndex?: number | null;
	readonly doneCount: number;
	readonly doneIndices?: ReadonlySet<number>;
	readonly wrong?: boolean;
	readonly tricky?: ReadonlySet<number>;
	readonly onPickStep?: (stepBeat: number, bar: number) => void;
	readonly pickAction?: string;
	readonly pickRange?: EngraveSection;
	readonly showLetters?: boolean;
	readonly tempoBpm?: number;
	readonly scrollBlock: "center" | "nearest";
	readonly stage?: boolean;
};

const SPOT_TOP_OFFSET = 40;
const FIRST_SYSTEM_TOP = 24;

const isKeysCardVisible = (): boolean => {
	const keys = document.querySelector(".pt-sheet__keys");
	if (!keys) return false;
	const rect = keys.getBoundingClientRect();
	const visible =
		Math.min(window.innerHeight, rect.bottom) - Math.max(0, rect.top);
	return visible >= 48;
};

const applySheetColors = (
	result: EngraveResult,
	done: number | ReadonlySet<number>,
	current: number | null,
): void => {
	result.labels.forEach((label, index) => {
		if (!label) return;
		const base = label.getAttribute("data-base") ?? "#2563eb";
		const played = typeof done === "number" ? index < done : done.has(index);
		label.setAttribute("fill", played ? "#16a34a" : base);
		if (!played && index === current) {
			label.setAttribute("stroke", "#ffd166");
			label.setAttribute("stroke-width", "2.8");
		} else if (label.getAttribute("data-tricky") === "1") {
			label.setAttribute("stroke", "#e5484d");
			label.setAttribute("stroke-width", "1.8");
		} else {
			label.removeAttribute("stroke");
			label.removeAttribute("stroke-width");
		}
	});
};

const SheetCanvas = ({
	piece,
	section,
	highlightIndex,
	focusIndex,
	doneCount,
	doneIndices,
	wrong = false,
	tricky,
	onPickStep,
	pickAction = "tap to practise",
	pickRange,
	showLetters = true,
	tempoBpm,
	scrollBlock,
	stage = false,
}: SheetCanvasProps) => {
	const pickFirstBar = pickRange?.firstBar;
	const pickLastBar = pickRange?.lastBar;
	const hostRef = useRef<HTMLDivElement | null>(null);
	const cursorRef = useRef<HTMLDivElement | null>(null);
	const [width, setWidth] = useState(0);
	const [sheet, setSheet] = useState<EngraveResult | null>(null);
	const sheetRef = useRef<EngraveResult | null>(null);
	const doneRef = useRef<number | ReadonlySet<number>>(
		doneIndices ?? doneCount,
	);
	const currentRef = useRef<number | null>(highlightIndex);

	useEffect(() => {
		const element = hostRef.current;
		if (!element) return;
		const update = () =>
			setWidth(Math.max(300, Math.floor(element.clientWidth)));
		update();
		const observer = new ResizeObserver(update);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const firstBar = section?.firstBar;
	const lastBar = section?.lastBar;

	useEffect(() => {
		const host = hostRef.current;
		if (!host || width < 1) return;
		const range =
			firstBar !== undefined && lastBar !== undefined
				? { firstBar, lastBar }
				: undefined;
		const result = renderEngravedSheet(
			host,
			piece,
			width,
			range,
			tricky,
			onPickStep,
			showLetters,
			pickAction,
			tempoBpm,
			pickFirstBar !== undefined && pickLastBar !== undefined
				? { firstBar: pickFirstBar, lastBar: pickLastBar }
				: undefined,
			stage,
		);
		applySheetColors(result, doneRef.current, currentRef.current);
		sheetRef.current = result;
		const stageContainer = host.closest(".pt-engrave--stage");
		if (stageContainer instanceof HTMLElement) {
			if (stage && result.grand) {
				const svgWidth =
					host.querySelector("svg")?.getBoundingClientRect().width ??
					host.clientWidth;
				const scale = svgWidth > 0 ? svgWidth / result.width : 1;
				stageContainer.style.setProperty(
					"--pt-stage-system-height",
					`${Math.ceil(result.systemHeight * scale) + 2}px`,
				);
			} else {
				stageContainer.style.removeProperty("--pt-stage-system-height");
			}
		}
		setSheet(result);
	}, [
		piece,
		width,
		firstBar,
		lastBar,
		tricky,
		onPickStep,
		showLetters,
		pickAction,
		tempoBpm,
		pickFirstBar,
		pickLastBar,
		stage,
	]);

	useEffect(() => {
		const done = doneIndices ?? doneCount;
		doneRef.current = done;
		currentRef.current = highlightIndex;
		if (sheetRef.current)
			applySheetColors(sheetRef.current, done, highlightIndex);
	}, [doneCount, doneIndices, highlightIndex]);

	const focusedIndexRef = useRef<number | null | undefined>(undefined);

	useEffect(() => {
		if (!sheet || focusIndex === null || focusIndex === undefined) {
			focusedIndexRef.current = null;
			return;
		}
		if (focusedIndexRef.current === focusIndex) return;
		const spot = sheet.spots[focusIndex];
		if (!spot || (spot.x === 0 && spot.top === 0)) return;
		const container = hostRef.current?.closest(
			".pt-engrave",
		) as HTMLElement | null;
		if (!container || sheet.height <= 0) return;
		focusedIndexRef.current = focusIndex;
		const scale = container.scrollHeight / sheet.height;
		if (container.scrollHeight > container.clientHeight + 1) {
			const center = ((spot.top + spot.bottom) / 2) * scale;
			const max = container.scrollHeight - container.clientHeight;
			container.scrollTo({
				top: Math.max(0, Math.min(max, center - container.clientHeight / 2)),
				behavior: "auto",
			});
			const rect = container.getBoundingClientRect();
			window.scrollTo({
				top: Math.max(0, window.scrollY + rect.top - 80),
				behavior: "auto",
			});
			return;
		}
		const rect = container.getBoundingClientRect();
		const spotTop = window.scrollY + rect.top + spot.top * scale;
		const spotBottom = window.scrollY + rect.top + spot.bottom * scale;
		const height = spotBottom - spotTop;
		window.scrollTo({
			top: Math.max(
				0,
				spotTop - Math.max(90, (window.innerHeight - height) / 2),
			),
			behavior: "auto",
		});
	}, [sheet, focusIndex]);

	const spot =
		sheet && highlightIndex !== null ? sheet.spots[highlightIndex] : undefined;

	useEffect(() => {
		if (!sheet || highlightIndex === null) return;
		const current = sheet.spots[highlightIndex];
		if (!current || (current.x === 0 && current.top === 0)) return;
		const container = cursorRef.current?.closest(
			".pt-engrave",
		) as HTMLElement | null;
		if (scrollBlock === "center") {
			if (
				container &&
				container.scrollHeight > container.clientHeight + 1 &&
				sheet.height > 0
			) {
				const scale = container.scrollHeight / sheet.height;
				const center = ((current.top + current.bottom) / 2) * scale;
				const max = container.scrollHeight - container.clientHeight;
				const targetScroll = Math.max(
					0,
					Math.min(max, center - container.clientHeight / 2),
				);
				container.scrollTo({ top: targetScroll, behavior: "smooth" });
				if (isKeysCardVisible()) return;
				const rect = container.getBoundingClientRect();
				const noteY = rect.top + center - targetScroll;
				if (noteY < 60 || noteY > window.innerHeight - 100) {
					window.scrollTo({
						top: Math.max(0, window.scrollY + rect.top - 80),
						behavior: "smooth",
					});
				}
				return;
			}
			if (isKeysCardVisible()) return;
			if (container && sheet.height > 0) {
				const rect = container.getBoundingClientRect();
				const scale = container.scrollHeight / sheet.height;
				const cursorTop = window.scrollY + rect.top + current.top * scale;
				const cursorBottom = window.scrollY + rect.top + current.bottom * scale;
				const height = cursorBottom - cursorTop;
				const targetTop =
					cursorTop - Math.max(90, (window.innerHeight - height) / 2);
				window.scrollTo({
					top: Math.max(0, targetTop),
					behavior: "smooth",
				});
			}
			return;
		}
		let target = current;
		const next = sheet.spots[highlightIndex + 1];
		if (next && !(next.x === 0 && next.top === 0) && next.top !== current.top) {
			target = next;
		}
		if (!container || sheet.height <= 0) return;
		const scale = container.scrollHeight / sheet.height;
		const max = Math.max(0, container.scrollHeight - container.clientHeight);
		if (
			sheet.systemHeight > 0 &&
			container.clientHeight <= sheet.systemHeight * scale + 2
		) {
			const targetBottom =
				next && !(next.x === 0 && next.top === 0) && next.top !== current.top
					? next.bottom
					: current.bottom;
			const top = Math.max(
				0,
				Math.min(max, targetBottom * scale - container.clientHeight),
			);
			container.scrollTo({ top, behavior: "smooth" });
			return;
		}
		let top = Math.max(
			0,
			Math.min(max, (target.top - SPOT_TOP_OFFSET - FIRST_SYSTEM_TOP) * scale),
		);
		const cursorBottom = current.bottom * scale;
		if (cursorBottom - top > container.clientHeight) {
			top = Math.min(max, cursorBottom - container.clientHeight);
		}
		container.scrollTo({ top, behavior: "smooth" });
	}, [sheet, highlightIndex, scrollBlock]);

	const hostLabel = showLetters
		? `Engraved sheet music for ${piece.title} with letter names under every note`
		: `Engraved sheet music for ${piece.title}`;
	const host = onPickStep ? (
		<div
			className="pt-engrave__host"
			ref={hostRef}
			role="toolbar"
			aria-label={hostLabel}
		/>
	) : (
		<div
			className="pt-engrave__host"
			ref={hostRef}
			role="img"
			aria-label={hostLabel}
		/>
	);
	return (
		<div className="pt-engrave__scroll">
			{host}
			{spot && sheet ? (
				<div
					ref={cursorRef}
					className={`pt-engrave__cursor${wrong ? " pt-engrave__cursor--wrong" : ""}`}
					style={{
						left: `${(spot.x / sheet.width) * 100}%`,
						top: `${(spot.top / sheet.height) * 100}%`,
						height: `${((spot.bottom - spot.top) / sheet.height) * 100}%`,
						width: `${(36 / sheet.width) * 100}%`,
					}}
					aria-hidden="true"
				/>
			) : null}
		</div>
	);
};

const PRINT_WIDTH = 1180;

const PrintPage = ({
	piece,
	section,
	tricky,
	showLetters,
	page,
	pages,
}: {
	readonly piece: Piece;
	readonly section: EngraveSection;
	readonly tricky?: ReadonlySet<number>;
	readonly showLetters: boolean;
	readonly page: number;
	readonly pages: number;
}) => {
	const hostRef = useRef<HTMLDivElement | null>(null);
	const { firstBar, lastBar } = section;
	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;
		renderEngravedSheet(
			host,
			piece,
			PRINT_WIDTH,
			{ firstBar, lastBar },
			tricky,
			undefined,
			showLetters,
		);
	}, [piece, firstBar, lastBar, tricky, showLetters]);
	return (
		<div className="pt-print-page">
			<div className="pt-print-page__head">
				<span className="pt-print-page__title">{piece.title}</span>
				<span>
					{piece.composer} ·{" "}
					{firstBar === lastBar
						? `Bar ${firstBar}`
						: `Bars ${firstBar}–${lastBar}`}{" "}
					· Page {page} of {pages}
				</span>
			</div>
			<div ref={hostRef} className="pt-engrave__host" />
		</div>
	);
};

const PrintPages = ({
	piece,
	range,
	tricky,
	showLetters,
	className,
}: {
	readonly piece: Piece;
	readonly range?: PhraseRange;
	readonly tricky?: ReadonlySet<number>;
	readonly showLetters: boolean;
	readonly className: string;
}) => {
	const pages = useMemo(() => printPagesFor(piece, range), [piece, range]);
	return (
		<div className={className} aria-hidden="true">
			{pages.map((section, index) => (
				<PrintPage
					key={`${section.firstBar}-${section.lastBar}`}
					piece={piece}
					section={section}
					tricky={tricky}
					showLetters={showLetters}
					page={index + 1}
					pages={pages.length}
				/>
			))}
		</div>
	);
};

const PrintSheet = ({
	piece,
	tricky,
	showLetters,
}: {
	readonly piece: Piece;
	readonly tricky?: ReadonlySet<number>;
	readonly showLetters: boolean;
}) => (
	<PrintPages
		piece={piece}
		tricky={tricky}
		showLetters={showLetters}
		className="pt-print-sheet pt-print-sheet--all"
	/>
);

export const SectionPrintSheet = ({
	piece,
	range,
	tricky,
	showLetters,
}: {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly tricky?: ReadonlySet<number>;
	readonly showLetters: boolean;
}) => (
	<PrintPages
		piece={piece}
		range={range}
		tricky={tricky}
		showLetters={showLetters}
		className="pt-print-sheet pt-print-sheet--section"
	/>
);

type EngravedSheetProps = {
	readonly piece: Piece;
	readonly highlightIndex: number | null;
	readonly focusBeat?: number;
	readonly doneCount: number;
	readonly doneIndices?: ReadonlySet<number>;
	readonly wrong?: boolean;
	readonly tricky?: ReadonlySet<number>;
	readonly onPickStep?: (stepBeat: number, bar: number) => void;
	readonly pickAction?: string;
	readonly pickRange?: EngraveSection;
	readonly showLetters?: boolean;
	readonly onToggleLetters?: () => void;
	readonly onRestartFollow?: () => void;
	readonly renderPrint?: boolean;
};

export const EngravedSheet = ({
	piece,
	highlightIndex,
	focusBeat,
	doneCount,
	doneIndices,
	wrong = false,
	tricky,
	onPickStep,
	pickAction,
	pickRange,
	showLetters = true,
	onToggleLetters,
	onRestartFollow,
	renderPrint = true,
}: EngravedSheetProps) => {
	const focusIndex = useMemo(() => {
		if (focusBeat === undefined) return null;
		const index = groupSteps(piece.notes).findIndex(
			(step) => step.beat >= focusBeat - 1e-3,
		);
		return index >= 0 ? index : null;
	}, [piece.notes, focusBeat]);
	return (
		<>
			<Card withBorder padding="md" className="pt-sheet__engraved">
				<Group
					justify="space-between"
					align="center"
					gap="xs"
					className="pt-no-print"
				>
					<Text fw={600} title="Rendered live from the notes">
						Engraved sheet
					</Text>
					<Group gap="xs" align="center">
						{onRestartFollow ? (
							<Button
								size="xs"
								variant="light"
								aria-label="Restart follow from the top"
								title="Restart follow from the top (R)"
								aria-keyshortcuts="R"
								leftSection={<RotateCcw size={13} />}
								onClick={onRestartFollow}
							>
								Restart
							</Button>
						) : null}
						{onToggleLetters ? (
							<Switch
								size="xs"
								label="Show letter names"
								title="Toggle letter names (N)"
								aria-keyshortcuts="N"
								checked={showLetters}
								onChange={onToggleLetters}
							/>
						) : null}
					</Group>
				</Group>
				<Text size="sm" c="dimmed" mt={4} mb="xs" className="pt-no-print">
					Tap a note to practise (or start following). The gold ring marks your
					next note; played labels turn green — N hides letter names. With a
					keyboard, Tab into the sheet, arrow keys jump between notes, Up and
					Down move by bar, and Enter or Space starts there.
				</Text>
				<div className="pt-engrave" tabIndex={onPickStep ? -1 : undefined}>
					<SheetCanvas
						piece={piece}
						highlightIndex={highlightIndex}
						focusIndex={focusIndex}
						doneCount={doneCount}
						doneIndices={doneIndices}
						wrong={wrong}
						tricky={tricky}
						onPickStep={onPickStep}
						pickAction={pickAction}
						pickRange={pickRange}
						showLetters={showLetters}
						scrollBlock="center"
					/>
				</div>
			</Card>
			{renderPrint ? (
				<PrintSheet piece={piece} tricky={tricky} showLetters={showLetters} />
			) : null}
		</>
	);
};

type StageSheetProps = {
	readonly piece: Piece;
	readonly section: EngraveSection;
	readonly highlightIndex: number | null;
	readonly doneCount: number;
	readonly wrong?: boolean;
	readonly tricky?: ReadonlySet<number>;
	readonly showLetters?: boolean;
	readonly tempoBpm?: number;
};

export const StageSheet = ({
	piece,
	section,
	highlightIndex,
	doneCount,
	wrong = false,
	tricky,
	showLetters = true,
	tempoBpm,
}: StageSheetProps) => (
	<div className="pt-engrave pt-engrave--stage">
		<SheetCanvas
			piece={piece}
			section={section}
			highlightIndex={highlightIndex}
			doneCount={doneCount}
			wrong={wrong}
			tricky={tricky}
			showLetters={showLetters}
			tempoBpm={tempoBpm}
			scrollBlock="nearest"
			stage
		/>
	</div>
);

type SightReadingSheetProps = {
	readonly piece: Piece;
	readonly highlightIndex: number | null;
	readonly doneCount: number;
	readonly doneIndices?: ReadonlySet<number>;
	readonly wrong?: boolean;
	readonly showLetters: boolean;
};

export const SightReadingSheet = ({
	piece,
	highlightIndex,
	doneCount,
	doneIndices,
	wrong = false,
	showLetters,
}: SightReadingSheetProps) => (
	<Card withBorder padding="md" className="pt-sheet__engraved pt-sight__sheet">
		<Group justify="space-between" align="center">
			<Text fw={600}>Exercise sheet</Text>
		</Group>
		<Text size="sm" c="dimmed" mt={4} mb="xs" className="pt-no-print">
			Read left to right. The glowing cursor marks your place; played labels
			turn green when letter names are on.
		</Text>
		<div className="pt-engrave">
			<SheetCanvas
				piece={piece}
				highlightIndex={highlightIndex}
				doneCount={doneCount}
				doneIndices={doneIndices}
				wrong={wrong}
				showLetters={showLetters}
				scrollBlock="center"
			/>
		</div>
	</Card>
);
