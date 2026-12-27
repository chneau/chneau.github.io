import { useCallback, useEffect, useRef, useState } from "react";

export type SheetPrintScope = "all" | "section";

type PrintRequest = {
	readonly scope: SheetPrintScope;
	readonly id: number;
};

export const useSheetPrint = (): {
	readonly scope: SheetPrintScope | null;
	readonly print: (scope: SheetPrintScope) => void;
} => {
	const [request, setRequest] = useState<PrintRequest | null>(null);
	const idRef = useRef(0);
	const print = useCallback((scope: SheetPrintScope) => {
		idRef.current += 1;
		setRequest({ scope, id: idRef.current });
	}, []);

	useEffect(() => {
		if (!request) return;
		document.body.dataset.printScope = request.scope;
		const clear = () => {
			delete document.body.dataset.printScope;
			setRequest(null);
		};
		window.addEventListener("afterprint", clear);
		let timer = 0;
		const frame = requestAnimationFrame(() => {
			window.print();
			timer = window.setTimeout(clear, 30000);
		});
		return () => {
			cancelAnimationFrame(frame);
			window.clearTimeout(timer);
			window.removeEventListener("afterprint", clear);
			delete document.body.dataset.printScope;
		};
	}, [request]);

	return { scope: request?.scope ?? null, print };
};
