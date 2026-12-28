import { useCallback, useRef } from "react";

export const useOpenerFocus = (): (() => void) => {
	const openerRef = useRef<HTMLElement | null>(
		typeof document !== "undefined" &&
			document.activeElement instanceof HTMLElement &&
			document.activeElement !== document.body
			? document.activeElement
			: null,
	);
	return useCallback(() => {
		const opener = openerRef.current;
		if (!opener?.isConnected) return;
		window.requestAnimationFrame(() => {
			if (opener.isConnected) opener.focus();
		});
	}, []);
};
