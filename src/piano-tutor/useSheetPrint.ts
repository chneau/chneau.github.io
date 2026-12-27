import { useCallback, useEffect, useState } from "react";

export type SheetPrintScope = "all" | "section";

export const useSheetPrint = (): {
	readonly request: SheetPrintScope | null;
	readonly print: (scope: SheetPrintScope) => void;
} => {
	const [request, setRequest] = useState<SheetPrintScope | null>(null);
	const print = useCallback((scope: SheetPrintScope) => setRequest(scope), []);

	useEffect(() => {
		const clear = () => {
			delete document.body.dataset.printScope;
		};
		window.addEventListener("afterprint", clear);
		return () => {
			window.removeEventListener("afterprint", clear);
			clear();
		};
	}, []);

	useEffect(() => {
		if (!request) return;
		document.body.dataset.printScope = request;
		const frame = requestAnimationFrame(() => {
			window.print();
			setRequest(null);
		});
		return () => {
			cancelAnimationFrame(frame);
			delete document.body.dataset.printScope;
		};
	}, [request]);

	return { request, print };
};
