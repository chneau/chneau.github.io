import "@mantine/core/styles.css";
import "../shared/tokens.css";
import "../shared/base.css";
import "./crowd-runner.css";
import { createRoot } from "react-dom/client";
import { initTheme, registerServiceWorker, ThemedProvider } from "../shared";
import { initAnalytics } from "../shared/analytics";
import { App } from "./App";
import { crowdRunnerTheme } from "./theme";

initTheme();
initAnalytics("crowd-runner");
registerServiceWorker();

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root was not found.");

createRoot(container).render(
	<ThemedProvider theme={crowdRunnerTheme}>
		<App />
	</ThemedProvider>,
);
