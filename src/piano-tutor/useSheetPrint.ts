import { useCallback, useEffect, useState } from "react";

export type SheetPrintScope = "all" | "section";

export const useSheetPrint = (): {
	readonly request: SheetPrintScope | null;
	readonly print: (scope: SheetPrintScope) => void;
} => {
	const [request, setRequest] = useState<SheetPrintScope | null>(null);
	const print = useCallback((scope: SheetPrintScope) => setRequest(scope), []);

	useEffect(() => {
		if (!request) return;
		document.body.dataset.printScope = request;
		const clear = () => {
			delete document.body.dataset.printScope;
			setRequest(null);
		};
		window.addEventListener("afterprint", clear);
		let timer = 0;
		const frame = requestAnimationFrame(() => {
			window.print();
			timer = window.setTimeout(clear, 1000);
		});
		return () => {
			cancelAnimationFrame(frame);
			window.clearTimeout(timer);
			window.removeEventListener("afterprint", clear);
			delete document.body.dataset.printScope;
		};
	}, [request]);

	return { request, print };
};
