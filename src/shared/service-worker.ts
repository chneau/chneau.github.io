declare const SW_BUILD_ID: string;

const appBasePath = (): string => {
	const canonical = document.querySelector<HTMLLinkElement>(
		'link[rel="canonical"]',
	)?.href;
	if (!canonical) return "/";
	const { pathname } = new URL(canonical, window.location.href);
	if (!pathname.startsWith("/")) return "/";
	return pathname.endsWith("/") ? pathname : `${pathname}/`;
};

const buildToken = (): string => {
	const stamp = typeof SW_BUILD_ID === "string" ? SW_BUILD_ID.trim() : "";
	return (stamp || "dev").replace(/[^a-zA-Z0-9._-]/g, "");
};

const BUILD_CHECK_INTERVAL = 60_000;
const BUILD_CHECK_STORAGE_PREFIX = "app:build-check-at:";

const readStoredBuildCheck = (key: string): number => {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) return 0;
		const value = Number(raw);
		return Number.isFinite(value) && value > 0 ? value : 0;
	} catch {
		return 0;
	}
};

const storeBuildCheck = (key: string, at: number): void => {
	try {
		window.localStorage.setItem(key, String(at));
	} catch {
		// storage can be unavailable; keep the in-memory throttle
	}
};

const announceScope = (registration: ServiceWorkerRegistration) => {
	const message = { type: "SCOPE", base: appBasePath() };
	const target =
		registration.active ??
		registration.installing ??
		registration.waiting ??
		navigator.serviceWorker.controller;
	target?.postMessage(message);
};

let registered = false;

export const registerServiceWorker = () => {
	if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
		return;
	}
	if (typeof window === "undefined") {
		return;
	}
	if (registered) {
		return;
	}
	registered = true;

	const { hostname, protocol } = window.location;
	const isLocalHost =
		hostname === "localhost" ||
		hostname === "127.0.0.1" ||
		hostname === "::1" ||
		hostname === "[::1]" ||
		hostname.endsWith(".local");
	if (protocol !== "https:" || isLocalHost) {
		return;
	}

	window.addEventListener("load", () => {
		const scriptUrl = `/sw.js?v=${encodeURIComponent(buildToken())}`;
		const absoluteScriptUrl = new URL(scriptUrl, window.location.origin).href;
		const baseline =
			navigator.serviceWorker.controller?.scriptURL ?? absoluteScriptUrl;
		let reloaded = false;
		const reloadIfUpdated = () => {
			if (reloaded) return;
			const next = navigator.serviceWorker.controller?.scriptURL ?? "";
			if (!next || next === baseline || next === absoluteScriptUrl) return;
			reloaded = true;
			window.location.reload();
		};
		const reloadForNewBuild = (registration: ServiceWorkerRegistration) => {
			if (reloaded) return;
			const candidate =
				registration.waiting ??
				(registration.installing?.state === "installed"
					? registration.installing
					: null);
			if (!candidate || candidate.scriptURL === absoluteScriptUrl) return;
			reloaded = true;
			window.location.reload();
		};
		const buildCheckKey = `${BUILD_CHECK_STORAGE_PREFIX}${appBasePath()}`;
		let checkingBuild = false;
		let lastBuildCheckAt = 0;
		const checkForNewBuild = (force = false) => {
			const now = Date.now();
			const lastCheckAt = Math.max(
				lastBuildCheckAt,
				readStoredBuildCheck(buildCheckKey),
			);
			const elapsed = now - lastCheckAt;
			if (
				reloaded ||
				checkingBuild ||
				document.visibilityState === "hidden" ||
				(!force && elapsed >= 0 && elapsed < BUILD_CHECK_INTERVAL)
			) {
				return;
			}
			lastBuildCheckAt = now;
			storeBuildCheck(buildCheckKey, now);
			checkingBuild = true;
			const url = new URL(window.location.href);
			url.searchParams.set("__build_check", String(Date.now()));
			fetch(url, { cache: "no-store", credentials: "same-origin" })
				.then((response) => (response.ok ? response.text() : ""))
				.then((html) => {
					if (!html) return;
					const nextBuild = new DOMParser()
						.parseFromString(html, "text/html")
						.querySelector<HTMLMetaElement>('meta[name="app-build"]')
						?.content.trim();
					if (nextBuild && nextBuild !== buildToken()) {
						reloaded = true;
						window.location.reload();
					}
				})
				.catch(() => {})
				.finally(() => {
					checkingBuild = false;
				});
		};
		navigator.serviceWorker.addEventListener(
			"controllerchange",
			reloadIfUpdated,
		);

		navigator.serviceWorker
			.register(scriptUrl, {
				scope: "/",
			})
			.then((registration) => {
				const checkForUpdate = (force = false) => {
					if (document.visibilityState === "hidden") return;
					registration
						.update()
						.then(() => reloadForNewBuild(registration))
						.catch(() => {});
					checkForNewBuild(force);
				};
				registration
					.update()
					.then(() => reloadForNewBuild(registration))
					.catch(() => {});
				reloadIfUpdated();
				reloadForNewBuild(registration);
				registration.addEventListener("updatefound", () => {
					const installing = registration.installing;
					installing?.addEventListener("statechange", () => {
						if (registration.active) announceScope(registration);
						if (installing.state === "installed") {
							reloadForNewBuild(registration);
						}
					});
				});
				announceScope(registration);
				document.addEventListener("visibilitychange", () => checkForUpdate());
				window.addEventListener("focus", () => checkForUpdate());
				window.addEventListener("online", () => checkForUpdate(true));
				window.addEventListener("pageshow", (event) => {
					if (event.persisted) checkForUpdate(true);
				});
			})
			.catch(() => {});
	});
};
