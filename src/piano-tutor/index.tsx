import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "../shared/tokens.css";
import "../shared/base.css";
import "./piano-tutor.css";
import { Notifications } from "@mantine/notifications";
import { createRoot } from "react-dom/client";
import { initTheme, registerServiceWorker, ThemedProvider } from "../shared";
import { initAnalytics } from "../shared/analytics";
import { App } from "./App";
import { pianoTutorTheme } from "./theme";

initTheme();
initAnalytics("piano-tutor");
registerServiceWorker();

const container = document.getElementById("root");
if (!container) {
	throw new Error("Root container #root was not found.");
}

const app = (
	<ThemedProvider theme={pianoTutorTheme}>
		<Notifications />
		<App />
	</ThemedProvider>
);

if (import.meta.hot) {
	import.meta.hot.data.root ??= createRoot(container);
	import.meta.hot.data.root.render(app);
} else {
	createRoot(container).render(app);
}
