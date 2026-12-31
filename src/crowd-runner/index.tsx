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

const app = (
	<ThemedProvider theme={crowdRunnerTheme}>
		<App />
	</ThemedProvider>
);

if (import.meta.hot) {
	import.meta.hot.data.root ??= createRoot(container);
	import.meta.hot.data.root.render(app);
} else {
	createRoot(container).render(app);
}
