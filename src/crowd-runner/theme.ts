import type { MantineColorsTuple } from "@mantine/core";
import { createAppTheme } from "../shared";

const blue: MantineColorsTuple = [
	"#eef6ff",
	"#d4e9ff",
	"#a8d0ff",
	"#78b4ff",
	"#4a95ff",
	"#2f7bff",
	"#1c5fe0",
	"#1247b4",
	"#0b3286",
	"#061e56",
];

export const crowdRunnerTheme = createAppTheme({
	accent: blue,
	accentName: "runner",
	primaryShade: { light: 5, dark: 5 },
});
