import { Button, Card, Group, Text } from "@mantine/core";
import { useEffect, useRef } from "react";
import type { SheetArt } from "../sheet-art";

type SheetArtSectionProps = {
	readonly art: SheetArt;
	readonly highlightIndex: number | null;
	readonly title: string;
};

export const SheetArtSection = ({
	art,
	highlightIndex,
	title,
}: SheetArtSectionProps) => {
	const ringRef = useRef<HTMLDivElement | null>(null);
	const spot = highlightIndex !== null ? art.spots[highlightIndex] : undefined;
	const ringSize = spot ? Math.max(30, spot.w * 2.3) : 0;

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
			<Group justify="space-between" align="center" gap="xs" wrap="wrap">
				<Text fw={600}>Sheet music picture</Text>
				<Group gap={6}>
					<Button
						component="a"
						href={art.beginnerUrl}
						target="_blank"
						rel="noreferrer"
						size="xs"
						variant="light"
					>
						Open beginner sheet
					</Button>
					<Button
						component="a"
						href={art.classicUrl}
						target="_blank"
						rel="noreferrer"
						size="xs"
						variant="light"
					>
						Open classic sheet
					</Button>
				</Group>
			</Group>
			<Text size="sm" c="dimmed" mt={4} mb="sm">
				The full engraved page for {title} — the beginner version with the
				letter inside every notehead. Turn on “Follow my playing” above and the
				microphone rings each note as you play it.
			</Text>
			<div className="pt-art">
				<img
					className="pt-art__img"
					src={art.beginnerUrl}
					alt={`Beginner sheet music for ${title} with letter names inside every notehead`}
					width={art.width}
					height={art.height}
				/>
				{spot ? (
					<div
						ref={ringRef}
						className="pt-art__ring"
						style={{
							left: `${(spot.x / art.width) * 100}%`,
							top: `${(spot.y / art.height) * 100}%`,
							width: `${(ringSize / art.width) * 100}%`,
						}}
						aria-hidden="true"
					/>
				) : null}
			</div>
			<details className="pt-art__details">
				<summary>Classic sheet music (no letters)</summary>
				<img
					className="pt-art__img pt-art__img--classic"
					src={art.classicUrl}
					alt={`Classic sheet music for ${title}`}
					loading="lazy"
				/>
			</details>
		</Card>
	);
};
