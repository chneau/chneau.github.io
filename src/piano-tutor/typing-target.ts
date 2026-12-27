const NON_TEXT_INPUTS = new Set([
	"checkbox",
	"radio",
	"range",
	"button",
	"submit",
	"reset",
	"file",
	"image",
	"color",
	"hidden",
]);

export const isTypingTarget = (target: EventTarget | null): boolean => {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	if (target instanceof HTMLTextAreaElement) return true;
	if (target instanceof HTMLSelectElement) return true;
	if (target instanceof HTMLInputElement)
		return !NON_TEXT_INPUTS.has(target.type);
	return (
		target.closest(
			"textarea, [contenteditable]:not([contenteditable='false'])",
		) !== null
	);
};

export const hasBlockingDialog = (allowStageOverlay = false): boolean =>
	document.querySelector(
		allowStageOverlay
			? "dialog[open]:not(.pt-overlay__card), [role='dialog']"
			: "dialog[open], [role='dialog']",
	) !== null;
