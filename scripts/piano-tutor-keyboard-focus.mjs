import { chromium } from "playwright";

const base = process.argv[2] || "http://localhost:3111/piano-tutor/";
const browser = await chromium.launch();
const pageErrors = [];
const contracts = [];
const assert = (condition, message) => {
	if (!condition) throw new Error(message);
};

const record = (name) => {
	contracts.push(name);
};

const attachErrors = (page) => {
	page.on("pageerror", (error) => {
		pageErrors.push(error.message.slice(0, 160));
	});
};

const active = (page) =>
	page.evaluate(() => {
		const element = document.activeElement;
		if (!(element instanceof Element)) return null;
		const className =
			typeof element.className === "string"
				? element.className
				: element.className.baseVal;
		return {
			tag: element.tagName,
			role: element.getAttribute("role"),
			label: element.getAttribute("aria-label"),
			text: element.textContent?.trim().replace(/\s+/g, " ").slice(0, 90) ?? "",
			cls: className ?? "",
			type: element.getAttribute("type"),
		};
	});

const followPromptText = async (page) =>
	(await page.locator(".pt-follow__prompt").first().textContent())?.trim() ??
	"";

const openCheatSheetTab = async (page) => {
	const tab = page.getByRole("tab", { name: /Cheat sheet/ });
	await tab.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(450);
};

const seedOnHash = async (page, hash, entries) => {
	await page.goto(`${base}${hash}`, { waitUntil: "networkidle" });
	await page.evaluate((values) => {
		localStorage.clear();
		localStorage.setItem("piano-tutor:intro-done", "true");
		for (const [key, value] of Object.entries(values)) {
			localStorage.setItem(key, JSON.stringify(value));
		}
	}, entries);
	await page.reload({ waitUntil: "networkidle" });
	await page.waitForTimeout(350);
};

const pressPromptNote = async (page) => {
	const text = await followPromptText(page);
	const match = text.match(/Play ([A-G][#♯b♭]?\d)/);
	assert(match, `expected single note prompt, got ${text}`);
	const key = page.locator(
		`.pt-sheet__keys button.pt-key[aria-label="${match[1]} key"]`,
	);
	assert((await key.count()) === 1, `missing sheet key for ${match[1]}`);
	await key.dispatchEvent("pointerdown", {
		pointerId: 1,
		pointerType: "mouse",
		button: 0,
	});
	await page.waitForTimeout(100);
};

const seedPage = async (page, entries) => {
	await page.evaluate((values) => {
		window.history.replaceState(null, "", window.location.pathname);
		localStorage.clear();
		localStorage.setItem("piano-tutor:intro-done", "true");
		for (const [key, value] of Object.entries(values)) {
			localStorage.setItem(key, JSON.stringify(value));
		}
	}, entries);
	await page.reload({ waitUntil: "networkidle" });
	await page.waitForTimeout(350);
};

const mainContext = await browser.newContext({
	viewport: { width: 1280, height: 1000 },
	serviceWorkers: "block",
});
const page = await mainContext.newPage();
attachErrors(page);
await page.goto(base, { waitUntil: "networkidle" });

try {
	await seedPage(page, {
		"piano-tutor:piece": "wet-hands",
		"piano-tutor:range": "phrase-0",
		"piano-tutor:hand": "both",
		"piano-tutor:tab": "practice",
		"piano-tutor:log": [
			{
				at: Date.now(),
				pieceId: "wet-hands",
				rangeKey: "phrase-0",
				accuracy: 80,
				hand: "both",
			},
		],
		"piano-tutor:tricky": { "wet-hands": { 64: 2 } },
		"piano-tutor:progress": {
			"wet-hands": {
				bestAccuracy: 80,
				plays: 2,
				bestStreak: 3,
				sections: { "phrase-0": 80 },
			},
		},
	});

	const confirmAction = async (name, heading, statusText) => {
		const button = page.getByRole("button", { name, exact: true });
		await button.focus();
		await page.keyboard.press("Enter");
		await page.waitForTimeout(130);
		const armed = await active(page);
		assert(
			armed?.text.includes("Tap again"),
			`${name} should arm confirmation, got ${JSON.stringify(armed)}`,
		);
		await page.keyboard.press("Enter");
		await page.waitForTimeout(280);
		const after = await active(page);
		assert(
			after?.text === heading,
			`${name} should focus ${heading}, got ${JSON.stringify(after)}`,
		);
		const statuses = await page
			.locator('.sr-only[role="status"]')
			.allTextContents();
		assert(
			statuses.some((entry) => entry.trim() === statusText),
			`${name} should announce ${statusText}, got ${JSON.stringify(statuses)}`,
		);
		const alerts = await page.getByRole("alert").allTextContents();
		assert(
			alerts.some((entry) => entry.trim().length > 0),
			`${name} should keep its toast alert`,
		);
	};

	await confirmAction(
		"Clear practice log",
		"Practice log",
		"Practice log cleared.",
	);
	await confirmAction("Clear", "Tricky notes", "Tricky notes cleared.");
	await confirmAction(
		"Reset this song's progress",
		"This section",
		"Progress for this song cleared.",
	);
	record("practice-reset-clear");

	const practiceKeys = page.locator(".pt-stagewrap button.pt-key");
	const practiceKeyCount = await practiceKeys.count();
	const practiceKeyStops = await practiceKeys.evaluateAll((elements) =>
		elements
			.filter((element) => element.tabIndex === 0)
			.map((element) => element.getAttribute("aria-label")),
	);
	assert(
		practiceKeyCount > 1 &&
			practiceKeyStops.length === 1 &&
			practiceKeyStops[0] === "E4 key",
		`practice keyboard should have one tab stop, got ${JSON.stringify({ practiceKeyCount, practiceKeyStops })}`,
	);
	await page.locator(".pt-stagewrap button.pt-key[tabindex='0']").focus();
	await page.keyboard.press("ArrowRight");
	await page.waitForTimeout(70);
	let current = await active(page);
	assert(
		current?.label === "F4 key",
		`ArrowRight should move to F4, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("End");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.label === "E5 key",
		`End should move to E5, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("Home");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.label === "E4 key",
		`Home should move to E4, got ${JSON.stringify(current)}`,
	);
	const practiceStopsAfter = await practiceKeys.evaluateAll(
		(elements) => elements.filter((element) => element.tabIndex === 0).length,
	);
	assert(
		practiceStopsAfter === 1,
		`practice keyboard should keep one tab stop, got ${practiceStopsAfter}`,
	);
	await page.keyboard.press("Tab");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current && current.tag !== "BODY" && !current.cls.includes("pt-key"),
		`Tab should leave the practice keyboard, got ${JSON.stringify(current)}`,
	);
	record("keyboard-roving");

	await seedPage(page, {
		"piano-tutor:piece": "wet-hands",
		"piano-tutor:range": "phrase-0",
		"piano-tutor:hand": "both",
		"piano-tutor:tab": "sheet",
	});
	const targets = page.locator(".pt-engrave__host g[data-pick]");
	const targetCount = await targets.count();
	const targetState = await targets.evaluateAll((elements) => ({
		tabbable: elements.filter(
			(element) => element.getAttribute("tabindex") === "0",
		).length,
		roles: [
			...new Set(elements.map((element) => element.getAttribute("role"))),
		],
		first: elements
			.find((element) => element.getAttribute("tabindex") === "0")
			?.getAttribute("aria-label"),
	}));
	assert(
		targetCount > 10 &&
			targetState.tabbable === 1 &&
			targetState.roles.length === 1 &&
			targetState.roles[0] === "button" &&
			targetState.first === "Bar 1, G♯4 — practise from here",
		`engraved sheet targets need one button tab stop, got ${JSON.stringify({ targetCount, targetState })}`,
	);
	const letters = page.getByRole("switch", { name: "Show letter names" });
	await letters.focus();
	await page.keyboard.press("Tab");
	await page.waitForTimeout(100);
	current = await active(page);
	assert(
		current?.tag === "g" && current.label === "Bar 1, G♯4 — practise from here",
		`Tab should enter engraved sheet at Bar 1, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("ArrowRight");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.label === "Bar 1, A4 — practise from here",
		`ArrowRight should move to next sheet note, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("ArrowDown");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.label === "Bar 2, F♯4 — practise from here",
		`ArrowDown should move to next sheet bar, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("End");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.label?.startsWith("Bar 24, "),
		`End should reach last sheet bar, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("Enter");
	await page.waitForTimeout(280);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:tab"))) ===
			'"practice"',
		"Enter on sheet target should open Practice",
	);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:range"))) ===
			'"phrase-5"',
		"Enter on bar 24 target should select phrase-5",
	);
	assert(
		(await page.evaluate(() => location.hash)).startsWith(
			"#wet-hands/phrase-5/",
		),
		"Enter on bar 24 target should update the hash",
	);
	current = await active(page);
	assert(
		current?.text === "Play",
		`sheet target activation should focus Play, got ${JSON.stringify(current)}`,
	);
	record("engraved-sheet-roving");

	await seedPage(page, {
		"piano-tutor:piece": "wet-hands",
		"piano-tutor:range": "phrase-0",
		"piano-tutor:hand": "both",
		"piano-tutor:tab": "sheet",
	});
	const follow = page.getByRole("switch", { name: "Follow my playing" });
	await follow.focus();
	await page.keyboard.press("Space");
	await page.waitForTimeout(180);
	assert(await follow.isChecked(), "follow switch should turn on");
	await page.locator(".pt-engrave__host g[data-pick][tabindex='0']").focus();
	await page.keyboard.press("End");
	await page.waitForTimeout(80);
	current = await active(page);
	assert(
		current?.label?.startsWith("Bar 24, ") &&
			current.label.endsWith("start following here"),
		`follow sheet target should label last bar, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("Enter");
	await page.waitForTimeout(180);
	const followPrompt =
		(await page.locator(".pt-follow__prompt").first().textContent())?.trim() ??
		"";
	assert(
		followPrompt.includes("A4"),
		`Enter on last sheet target should start follow at A4, got ${followPrompt}`,
	);
	const hear = page.getByRole("button", { name: /Hear the next note/ });
	await hear.focus();
	await page.keyboard.press("f");
	await page.waitForTimeout(300);
	const donePrompt =
		(await page.locator(".pt-follow__prompt").first().textContent())?.trim() ??
		"";
	assert(
		donePrompt.includes("Whole sheet done"),
		`follow should finish on the last note, got ${donePrompt}`,
	);
	current = await active(page);
	assert(
		current?.tag === "BUTTON" && current.text === "Practise in the stage view",
		`follow completion should hand focus to stage view, got ${JSON.stringify(current)}`,
	);
	record("follow-completion-focus");

	await seedOnHash(page, "#canon-in-d/phrase-1/right", {
		"piano-tutor:tab": "sheet",
		"piano-tutor:sheet-follow": true,
		"piano-tutor:sheet-follow-scope": "section",
	});
	for (let step = 0; step < 4; step++) await pressPromptNote(page);
	let resumedPrompt = await followPromptText(page);
	assert(
		resumedPrompt === "Play B4 — note 5 of 8.",
		`follow cursor should advance four notes, got ${resumedPrompt}`,
	);
	assert(
		(await page.locator(".pt-sheet__note.is-done").count()) === 4,
		"four notes should be marked done before Practice",
	);
	await page
		.getByRole("button", {
			name: "Practise this section: Bars 5–8, right hand",
			exact: true,
		})
		.click();
	await page.waitForTimeout(420);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:tab"))) ===
			'"practice"',
		"Practise this section should open Practice",
	);
	assert(
		(await page.evaluate(() => location.hash)) === "#canon-in-d/phrase-1/right",
		"Practise this section should keep the section/hand hash",
	);
	await page.reload({ waitUntil: "networkidle" });
	await page.waitForTimeout(250);
	await openCheatSheetTab(page);
	resumedPrompt = await followPromptText(page);
	assert(
		resumedPrompt === "Play B4 — note 5 of 8.",
		`returning to Cheat sheet should resume the cursor, got ${resumedPrompt}`,
	);
	let statuses = await page
		.locator('.pt-sheet__follow .sr-only[role="status"]')
		.allTextContents();
	assert(
		statuses.some((entry) => entry.trim() === "Resumed at note 5 of 8."),
		`returning to Cheat sheet should announce the resumed note, got ${JSON.stringify(statuses)}`,
	);
	current = await active(page);
	assert(
		current?.role === "tab" && current.text.includes("Cheat sheet"),
		`resume announcement should not steal focus, got ${JSON.stringify(current)}`,
	);
	assert(
		(await page.locator(".pt-sheet__note.is-done").count()) === 4,
		"returning to Cheat sheet should restore done-note progress",
	);
	assert(
		(await page.evaluate(() => location.hash)) === "#canon-in-d/phrase-1/right",
		"returning to Cheat sheet should keep the hash",
	);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:range"))) ===
			'"phrase-1"' &&
			(await page.evaluate(() => localStorage.getItem("piano-tutor:hand"))) ===
				'"right"',
		"returning to Cheat sheet should keep range and hand",
	);
	await seedOnHash(page, "#twinkle-twinkle/phrase-0/both", {
		"piano-tutor:tab": "sheet",
		"piano-tutor:sheet-follow": true,
		"piano-tutor:sheet-follow-scope": "section",
	});
	await page
		.locator('.pt-sheet__keys button.pt-key[aria-label="C4 key"]')
		.dispatchEvent("pointerdown", {
			pointerId: 1,
			pointerType: "mouse",
			button: 0,
		});
	await page.waitForTimeout(120);
	const partialPrompt = await followPromptText(page);
	assert(
		partialPrompt.includes("C3 + E3 + G3"),
		`partial chord prompt should list remaining notes, got ${partialPrompt}`,
	);
	await page.getByRole("button", { name: /^Practise this section/ }).click();
	await page.waitForTimeout(400);
	await openCheatSheetTab(page);
	assert(
		(await followPromptText(page)) === partialPrompt,
		`returning to Cheat sheet should restore partial chord state, got ${await followPromptText(page)}`,
	);
	const partialFocusAfter = await active(page);
	assert(
		partialFocusAfter?.role === "tab" &&
			partialFocusAfter.text.includes("Cheat sheet"),
		`partial resume announcement should not steal focus, got ${JSON.stringify(partialFocusAfter)}`,
	);
	statuses = await page
		.locator('.pt-sheet__follow .sr-only[role="status"]')
		.allTextContents();
	assert(
		statuses.some((entry) => entry.trim() === "Resumed at note 1 of 14."),
		`partial chord return should announce the resumed note, got ${JSON.stringify(statuses)}`,
	);
	assert(
		(await page.evaluate(() => location.hash)) ===
			"#twinkle-twinkle/phrase-0/both",
		"partial chord return should keep the hash",
	);
	record("follow-cursor-resume");

	await seedOnHash(page, "#wet-hands/phrase-0/both", {
		"piano-tutor:tab": "sheet",
		"piano-tutor:sheet-follow": true,
		"piano-tutor:sheet-follow-scope": "section",
		"piano-tutor:sheet-follow-auto-loop": true,
	});
	const wetKeys = [
		"d",
		"f",
		"s",
		"a",
		"a",
		"s",
		"d",
		"g",
		"h",
		"s",
		"a",
		"h",
		"k",
	];
	for (const key of wetKeys.slice(0, -1)) {
		await page.keyboard.press(key);
		await page.waitForTimeout(45);
	}
	await page.getByRole("button", { name: /Hear the next note/ }).focus();
	await page.keyboard.press(wetKeys[wetKeys.length - 1]);
	await page.waitForTimeout(220);
	assert(
		(await page
			.locator(".pt-sheet__follow")
			.getByText("Loop 1 · New best 100%", { exact: true })
			.count()) === 1,
		"auto-loop should record loop one",
	);
	await page.waitForTimeout(1550);
	assert(
		(await followPromptText(page)).includes("note 1 of 13"),
		"auto-loop should restart the section",
	);
	await page.getByRole("tab", { name: /^Practice$/ }).click();
	await page.waitForTimeout(350);
	await openCheatSheetTab(page);
	assert(
		(await followPromptText(page)).includes("note 1 of 13"),
		"loop tab round-trip should restore the cursor",
	);
	statuses = await page
		.locator('.pt-sheet__follow .sr-only[role="status"]')
		.allTextContents();
	assert(
		!statuses.some((entry) => entry.trim().startsWith("Resumed")),
		`loop round-trip at note 1 should not announce a resume, got ${JSON.stringify(statuses)}`,
	);
	assert(
		(await page
			.locator(".pt-sheet__follow")
			.getByText("Loop 2 · Best 100%", { exact: true })
			.count()) === 1,
		"loop tab round-trip should preserve loop session stats",
	);
	assert(
		(await page.evaluate(() => location.hash)) === "#wet-hands/phrase-0/both",
		"loop tab round-trip should keep the hash",
	);
	await page.locator('input[aria-label="Follow section"]').click();
	await page.getByRole("option", { name: "Bars 5–8", exact: true }).click();
	await page.waitForTimeout(280);
	assert(
		(await page
			.locator(".pt-sheet__follow")
			.getByText("Loop 1", { exact: true })
			.count()) === 1,
		"switching sections should reset the loop session",
	);
	await page.locator('input[aria-label="Follow section"]').click();
	await page
		.getByRole("option", { name: "Bars 1–4 · Best 100%", exact: true })
		.click();
	await page.waitForTimeout(280);
	assert(
		(await page
			.locator(".pt-sheet__follow")
			.getByText("Loop 1 · Best 100%", { exact: true })
			.count()) === 1,
		"returning to a section should reset loop session and keep historical best",
	);
	record("follow-loop-resume");

	const checkMic = page.getByRole("button", { name: "Check microphone" });
	await checkMic.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(500);
	assert(
		(await page.locator('[role="dialog"]').count()) > 0,
		"Check microphone should open the mic modal",
	);
	await page.keyboard.press("Escape");
	await page.waitForTimeout(300);
	current = await active(page);
	assert(
		current?.tag === "BUTTON" && current.text === "Check microphone",
		`Escape on mic modal should restore focus, got ${JSON.stringify(current)}`,
	);
	await checkMic.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(500);
	const micClose = page
		.getByRole("dialog")
		.getByRole("button", { name: "Close", exact: true });
	await micClose.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(300);
	current = await active(page);
	assert(
		current?.tag === "BUTTON" && current.text === "Check microphone",
		`Close on mic modal should restore focus, got ${JSON.stringify(current)}`,
	);
	record("mic-modal-focus");

	await seedPage(page, {
		"piano-tutor:piece": "fur-elise-full",
		"piano-tutor:range": "phrase-0",
		"piano-tutor:hand": "both",
		"piano-tutor:tab": "sheet",
	});
	const details = page.locator("details.pt-sheet__barlist");
	assert(
		!(await details.evaluate((element) => element.open)),
		"long bar list should start collapsed",
	);
	const summary = details.locator("summary");
	await summary.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(150);
	assert(
		await details.evaluate((element) => element.open),
		"Enter on summary should open the bar list",
	);
	const barButtons = page.locator(".pt-sheet__barnum");
	const barCount = await barButtons.count();
	const barState = await barButtons.evaluateAll((elements) => ({
		tabbable: elements
			.filter((element) => element.tabIndex === 0)
			.map((element) => element.textContent?.trim()),
		negative: elements.filter((element) => element.tabIndex === -1).length,
	}));
	assert(
		barCount === 106 &&
			barState.tabbable.length === 1 &&
			barState.tabbable[0] === "Bar 1" &&
			barState.negative === 105,
		`bar list should have one tab stop, got ${JSON.stringify({ barCount, barState })}`,
	);
	await summary.focus();
	await page.keyboard.press("Tab");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current?.text === "Bar 1" && current.cls.includes("pt-sheet__barnum"),
		`Tab should land on Bar 1, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("Tab");
	await page.waitForTimeout(70);
	current = await active(page);
	assert(
		current &&
			current.tag !== "BODY" &&
			!current.cls.includes("pt-sheet__barnum"),
		`Tab should leave the bar list, got ${JSON.stringify(current)}`,
	);
	await barButtons.first().focus();
	await page.keyboard.press("ArrowRight");
	await page.waitForTimeout(60);
	current = await active(page);
	assert(
		current?.text === "Bar 2",
		`ArrowRight should move to Bar 2, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("ArrowDown");
	await page.waitForTimeout(60);
	current = await active(page);
	assert(
		current?.text === "Bar 3",
		`ArrowDown should move to Bar 3, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("End");
	await page.waitForTimeout(60);
	current = await active(page);
	assert(
		current?.text === "Bar 106",
		`End should move to Bar 106, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("Home");
	await page.waitForTimeout(60);
	current = await active(page);
	assert(
		current?.text === "Bar 1",
		`Home should move to Bar 1, got ${JSON.stringify(current)}`,
	);
	await page.keyboard.press("ArrowRight");
	await page.waitForTimeout(60);
	await page.keyboard.press("Space");
	await page.waitForTimeout(250);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:tab"))) ===
			'"practice"',
		"Space on Bar 2 should open Practice",
	);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:range"))) ===
			'"phrase-0"',
		"Bar 2 should select phrase-0",
	);
	current = await active(page);
	assert(
		current?.text === "Play",
		`Bar 2 jump should focus Play, got ${JSON.stringify(current)}`,
	);
	await seedPage(page, {
		"piano-tutor:piece": "fur-elise-full",
		"piano-tutor:range": "phrase-0",
		"piano-tutor:hand": "both",
		"piano-tutor:tab": "sheet",
	});
	const reopenedSummary = page.locator("details.pt-sheet__barlist summary");
	await reopenedSummary.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(120);
	await page.keyboard.press("Tab");
	await page.waitForTimeout(60);
	await page.keyboard.press("End");
	await page.waitForTimeout(60);
	await page.keyboard.press("Enter");
	await page.waitForTimeout(250);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:tab"))) ===
			'"practice"',
		"Enter on Bar 106 should open Practice",
	);
	assert(
		(await page.evaluate(() => localStorage.getItem("piano-tutor:range"))) ===
			'"phrase-26"',
		"Bar 106 should select phrase-26",
	);
	assert(
		(await page.evaluate(() => location.hash)).includes(
			"fur-elise-full/phrase-26",
		),
		"Bar 106 should update the hash",
	);
	current = await active(page);
	assert(
		current?.text === "Play",
		`Bar 106 jump should focus Play, got ${JSON.stringify(current)}`,
	);
	record("sheet-bars-roving");

	await seedPage(page, {});
	const opener = page.getByRole("button", { name: "Practice your own song" });
	const openModal = async () => {
		await opener.focus();
		await page.keyboard.press("Enter");
		await page.getByRole("dialog").waitFor();
		await page.waitForTimeout(180);
	};
	const expectOpener = async (name, message) => {
		const focused = await active(page);
		assert(
			focused?.tag === "BUTTON" && focused.label === name,
			`${message}, got ${JSON.stringify(focused)}`,
		);
	};
	await openModal();
	await page.keyboard.press("Escape");
	await page.waitForTimeout(300);
	assert(
		(await page.getByRole("dialog").count()) === 0,
		"Escape should close custom song modal",
	);
	await expectOpener(
		"Practice your own song",
		"Escape should restore opener focus",
	);
	await openModal();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Close", exact: true })
		.click();
	await page.waitForTimeout(300);
	await expectOpener(
		"Practice your own song",
		"Close should restore opener focus",
	);
	await page.setViewportSize({ width: 600, height: 900 });
	await openModal();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Cancel", exact: true })
		.click();
	await page.waitForTimeout(300);
	await expectOpener(
		"Practice your own song",
		"Cancel should restore opener focus",
	);
	await page.setViewportSize({ width: 1280, height: 1000 });
	await openModal();
	const save = page
		.getByRole("dialog")
		.getByRole("button", { name: "Save & practice" });
	await save.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(350);
	assert(
		(await page.getByRole("dialog").count()) === 0,
		"Save should close custom song modal",
	);
	await expectOpener("Edit my song", "Save should restore opener focus");
	await page.getByRole("button", { name: "Edit my song" }).click();
	await page.getByRole("dialog").waitFor();
	await page.waitForTimeout(180);
	const remove = page
		.getByRole("dialog")
		.getByRole("button", { name: "Remove my song" });
	await remove.focus();
	await page.keyboard.press("Enter");
	await page.waitForTimeout(100);
	await page.keyboard.press("Enter");
	await page.waitForTimeout(350);
	assert(
		(await page.getByRole("dialog").count()) === 0,
		"Remove should close custom song modal",
	);
	await expectOpener(
		"Practice your own song",
		"Remove should restore opener focus",
	);
	record("custom-song-modal-focus");
	await mainContext.close();

	const slowContext = await browser.newContext({
		viewport: { width: 1280, height: 1000 },
		serviceWorkers: "block",
	});
	const slowPage = await slowContext.newPage();
	attachErrors(slowPage);
	await slowPage.goto(base, { waitUntil: "networkidle" });
	await seedPage(slowPage, {});
	await slowPage.route("**/async/*.js", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 6500));
		await route.continue();
	});
	const slowOpener = slowPage.getByRole("button", {
		name: "Practice your own song",
	});
	await slowOpener.focus();
	await slowPage.keyboard.press("Enter");
	await slowPage.waitForTimeout(500);
	assert(
		(await slowPage.getByRole("dialog").textContent())?.includes("Loading…"),
		"slow load should show loading",
	);
	await slowPage.waitForTimeout(2800);
	const slowText = (await slowPage.getByRole("dialog").textContent()) ?? "";
	assert(
		slowText.includes("Still loading"),
		"slow load should show slow-load hint",
	);
	const slowCancel = slowPage
		.getByRole("dialog")
		.getByRole("button", { name: "Cancel", exact: true });
	await slowCancel.focus();
	await slowPage.keyboard.press("Enter");
	await slowPage.waitForTimeout(300);
	assert(
		(await slowPage.getByRole("dialog").count()) === 0,
		"slow Cancellation should close modal",
	);
	let focused = await active(slowPage);
	assert(
		focused?.tag === "BUTTON" && focused.label === "Practice your own song",
		`slow Cancel should restore opener focus, got ${JSON.stringify(focused)}`,
	);
	await slowContext.close();

	const errorContext = await browser.newContext({
		viewport: { width: 1280, height: 1000 },
		serviceWorkers: "block",
	});
	const errorPage = await errorContext.newPage();
	attachErrors(errorPage);
	await errorPage.goto(base, { waitUntil: "networkidle" });
	await seedPage(errorPage, {});
	await errorPage.route("**/async/*.js", (route) => route.abort());
	const errorOpener = errorPage.getByRole("button", {
		name: "Practice your own song",
	});
	await errorOpener.focus();
	await errorPage.keyboard.press("Enter");
	await errorPage.waitForTimeout(900);
	const errorDialog = errorPage.getByRole("dialog");
	assert(
		(await errorDialog.count()) === 1,
		"error boundary should open the fallback modal",
	);
	const errorClose = errorDialog
		.getByRole("button", { name: "Close", exact: true })
		.last();
	await errorClose.focus();
	await errorPage.keyboard.press("Enter");
	await errorPage.waitForTimeout(300);
	assert(
		(await errorPage.getByRole("dialog").count()) === 0,
		"error Close should close the modal",
	);
	focused = await active(errorPage);
	assert(
		focused?.tag === "BUTTON" && focused.label === "Practice your own song",
		`error Close should restore opener focus, got ${JSON.stringify(focused)}`,
	);
	record("custom-song-modal-lazy-focus");
	await errorContext.close();

	assert(pageErrors.length === 0, `page errors: ${pageErrors.join("; ")}`);
	console.log(JSON.stringify({ ok: true, base, contracts, pageErrors }));
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally {
	await browser.close();
}
