import { Badge, Group, Text, Title } from "@mantine/core";
import { Lightbulb } from "lucide-react";
import type { Piece } from "../pieces";

type HeroHeaderProps = {
	readonly piece: Piece;
	readonly phrasesCount: number;
	readonly bestAccuracy: number;
	readonly learnedSections: number;
};

export const HeroHeader = ({
	piece,
	phrasesCount,
	bestAccuracy,
	learnedSections,
}: HeroHeaderProps) => (
	<div>
		<Group gap="xs" align="center">
			<Title order={1} className="pt-hero__title">
				{piece.title}
			</Title>
			<Badge variant="light" color="violet">
				{piece.difficulty}
			</Badge>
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
			<Badge variant="default">{piece.meter ?? `${piece.beatsPerBar}/4`}</Badge>
			<Badge variant="default">
				{piece.bars} {piece.bars === 1 ? "bar" : "bars"}
			</Badge>
			<Badge variant="default">
				{piece.notes.length} {piece.notes.length === 1 ? "note" : "notes"}
			</Badge>
			<Badge variant="default">
				{phrasesCount} {phrasesCount === 1 ? "section" : "sections"}
			</Badge>
			{learnedSections > 0 ? (
				<Badge
					variant="light"
					color={learnedSections >= phrasesCount ? "green" : "teal"}
				>
					{learnedSections >= phrasesCount
						? "All sections learned"
						: `${learnedSections}/${phrasesCount} sections learned`}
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
