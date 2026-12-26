import type { MantineColorsTuple } from "@mantine/core";
import { createAppTheme } from "../shared";

const violet: MantineColorsTuple = [
	"#f3efff",
	"#e4dcff",
	"#c8b8ff",
	"#ab93ff",
	"#9274ff",
	"#7c5cff",
	"#6a4ae6",
	"#583bbf",
	"#462e99",
	"#352173",
];

export const pianoTutorTheme = createAppTheme({
	accent: violet,
	accentName: "violet",
	primaryShade: { light: 6, dark: 5 },
});
