import { Card, Text } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { type EngraveResult, renderEngravedSheet } from "../engrave";
import type { Piece } from "../pieces";

type EngravedSheetProps = {
	readonly piece: Piece;
	readonly highlightIndex: number | null;
	readonly doneCount: number;
};

export const EngravedSheet = ({
	piece,
	highlightIndex,
	doneCount,
}: EngravedSheetProps) => {
	const wrapRef = useRef<HTMLDivElement | null>(null);
	const hostRef = useRef<HTMLDivElement | null>(null);
	const ringRef = useRef<HTMLDivElement | null>(null);
	const [width, setWidth] = useState(0);
	const [sheet, setSheet] = useState<EngraveResult | null>(null);

	useEffect(() => {
		const element = wrapRef.current;
		if (!element) return;
		const update = () =>
			setWidth(Math.max(300, Math.floor(element.clientWidth)));
		update();
		const observer = new ResizeObserver(update);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const host = hostRef.current;
		if (!host || width < 1) return;
		const result = renderEngravedSheet(host, piece, width);
		result.labels.forEach((label, index) => {
			if (!label) return;
			const base = label.getAttribute("data-base") ?? "#1c6fd6";
			label.setAttribute("fill", index < doneCount ? "#128a58" : base);
		});
		setSheet(result);
	}, [piece, width, doneCount]);

	const spot =
		sheet && highlightIndex !== null ? sheet.spots[highlightIndex] : undefined;

	useEffect(() => {
		if (!spot) return;
		ringRef.current?.scrollIntoView({
			block: "center",
			inline: "center",
			behavior: "smooth",
		});
	}, [spot]);

	return (
		<Card withBorder padding="md" className="pt-no-print">
			<Text fw={600}>Engraved sheet (drawn live)</Text>
			<Text size="sm" c="dimmed" mt={4} mb="sm">
				Generated in your browser from the song’s notes — every notehead carries
				its letter. Turn on “Follow my playing” above: the highlight follows the
				note your microphone hears and played notes turn green.
			</Text>
			<div className="pt-engrave" ref={wrapRef}>
				<div
					className="pt-engrave__host"
					ref={hostRef}
					role="img"
					aria-label={`Engraved sheet music for ${piece.title} with letter names inside every notehead`}
				/>
				{spot && sheet ? (
					<div
						ref={ringRef}
						className="pt-engrave__cursor"
						style={{
							left: `${(spot.x / sheet.width) * 100}%`,
							top: `${(spot.top / sheet.height) * 100}%`,
							height: `${((spot.bottom - spot.top) / sheet.height) * 100}%`,
							width: `${(30 / sheet.width) * 100}%`,
						}}
						aria-hidden="true"
					/>
				) : null}
			</div>
		</Card>
	);
};
