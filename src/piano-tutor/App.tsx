import {
	Badge,
	Box,
	Card,
	Group,
	Select,
	Stack,
	Text,
	Title,
} from "@mantine/core";
import { Music, Piano } from "lucide-react";
import { AppNav, Footer, SkipLink, useThemeMode } from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { PIECES, pieceById } from "./pieces";

export const App = () => {
	const [pieceId, setPieceId] = usePersistentState<string>(
		"piano-tutor:piece",
		PIECES[0].id,
	);
	const piece = pieceById(pieceId);
	const theme = useThemeMode();

	return (
		<Box className="pt-page">
			<SkipLink />
			<AppNav
				icon={<Piano size={22} />}
				title="Piano Tutor"
				subtitle="Learn songs by playing"
				theme={{ dark: theme.dark, onToggle: theme.toggle }}
			/>
			<main id="main" className="pt-main">
				<Box
					maw={1280}
					mx="auto"
					px={{ base: "sm", sm: "md", lg: "xl" }}
					py="md"
				>
					<Stack gap="md">
						<Group justify="space-between" align="flex-end" gap="md">
							<Box>
								<Title order={1}>{piece.title}</Title>
								<Text c="dimmed">
									{piece.composer} · {piece.origin}
								</Text>
							</Box>
							<Select
								aria-label="Song"
								leftSection={<Music size={16} />}
								data={PIECES.map((entry) => ({
									value: entry.id,
									label: `${entry.title} — ${entry.composer}`,
								}))}
								value={piece.id}
								onChange={(value) => {
									if (value) setPieceId(value);
								}}
								allowDeselect={false}
								w={{ base: "100%", xs: 320 }}
							/>
						</Group>
						<Card withBorder padding="lg">
							<Stack gap="xs" align="center">
								<Badge variant="light">{piece.difficulty}</Badge>
								<Text>Practice area coming up…</Text>
							</Stack>
						</Card>
					</Stack>
				</Box>
			</main>
			<Footer
				left="Piano Tutor · 2026"
				right={
					<a
						href="https://github.com/chneau/chneau.github.io"
						target="_blank"
						rel="noreferrer"
					>
						Source on GitHub
					</a>
				}
			/>
		</Box>
	);
};
