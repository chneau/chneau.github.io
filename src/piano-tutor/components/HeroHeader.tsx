import { Badge, Group, Text, Title } from "@mantine/core";
import { Flame, Lightbulb } from "lucide-react";
import type { HandMode, Piece } from "../pieces";
import { handBestAccuracy, type PieceProgress } from "../progress";

type HeroHeaderProps = {
	readonly piece: Piece;
	readonly phrasesCount: number;
	readonly progress: PieceProgress;
	readonly learnedSections: number;
	readonly learnableSections: number;
	readonly hand: HandMode;
	readonly streak: number;
};

const learnedLabel = (
	learnedSections: number,
	learnableSections: number,
	hand: HandMode,
): string => {
	const scope =
		hand === "right" ? "right-hand" : hand === "left" ? "left-hand" : "";
	if (learnedSections >= learnableSections) {
		return scope ? `All ${scope} sections learned` : "All sections learned";
	}
	return `${learnedSections}/${learnableSections} ${scope ? `${scope} ` : ""}sections learned`;
};

export const HeroHeader = ({
	piece,
	phrasesCount,
	progress,
	learnedSections,
	learnableSections,
	hand,
	streak,
}: HeroHeaderProps) => {
	const sectionCount = hand === "both" ? phrasesCount : learnableSections;
	const noteCount =
		hand === "both"
			? piece.notes.length
			: piece.notes.filter((note) =>
					hand === "left" ? note.hand === "left" : note.hand !== "left",
				).length;
	const bestAccuracy = handBestAccuracy(piece, progress, hand);
	return (
		<div>
			<Group gap="xs" align="center">
				<Title order={1} className="pt-hero__title">
					{piece.title}
				</Title>
				<Badge variant="light" color="violet">
					{piece.difficulty}
				</Badge>
				{streak > 0 ? (
					<Badge
						variant="light"
						color="orange"
						leftSection={<Flame size={11} aria-hidden="true" />}
					>
						{streak}-day streak
					</Badge>
				) : null}
				{bestAccuracy > 0 ? (
					<Badge variant="light" color="green">
						Best {bestAccuracy}%
					</Badge>
				) : null}
			</Group>
			<Text c="dimmed" size="sm" className="pt-hero__sub">
				{piece.composer} · {piece.origin}
			</Text>
			<Text size="sm" className="pt-hero__blurb">
				{piece.blurb}
			</Text>
			<Group gap="xs" mt="xs" className="pt-hero__badges">
				<Badge variant="default">{piece.bpm} BPM</Badge>
				<Badge variant="default">
					{piece.meter ?? `${piece.beatsPerBar}/4`}
				</Badge>
				<Badge variant="default">
					{piece.bars} {piece.bars === 1 ? "bar" : "bars"}
				</Badge>
				<Badge variant="default">
					{noteCount} {noteCount === 1 ? "note" : "notes"}
				</Badge>
				<Badge variant="default">
					{sectionCount} {sectionCount === 1 ? "section" : "sections"}
				</Badge>
				{learnedSections > 0 ? (
					<Badge
						variant="light"
						color={learnedSections >= learnableSections ? "green" : "teal"}
					>
						{learnedLabel(learnedSections, learnableSections, hand)}
					</Badge>
				) : null}
			</Group>
			<Text size="xs" c="dimmed" mt="xs" className="pt-hero__tip">
				<Lightbulb size={13} aria-hidden="true" />
				<span>
					<strong>Tip:</strong> {piece.tip}
				</span>
			</Text>
		</div>
	);
};
