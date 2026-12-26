import {
	createContext,
	type ReactNode,
	useContext,
	useMemo,
	useRef,
} from "react";

export type NoteSource = "microphone" | "midi";

type NoteInputValue = {
	readonly emit: (midi: number, source: NoteSource) => void;
	readonly subscribe: (listener: (midi: number) => void) => () => void;
};

type LastInput = {
	readonly midi: number;
	readonly at: number;
};

const NoteInputContext = createContext<NoteInputValue | null>(null);

export const NoteInputProvider = ({
	children,
}: {
	readonly children: ReactNode;
}) => {
	const listenersRef = useRef(new Set<(midi: number) => void>());
	const lastRef = useRef<Record<NoteSource, LastInput | null>>({
		midi: null,
		microphone: null,
	});
	const value = useMemo<NoteInputValue>(
		() => ({
			emit: (midi, source) => {
				const now = performance.now();
				const other: NoteSource = source === "midi" ? "microphone" : "midi";
				const otherLast = lastRef.current[other];
				if (otherLast && otherLast.midi === midi && now - otherLast.at < 300) {
					lastRef.current[other] = null;
					lastRef.current[source] = { midi, at: now };
					return;
				}
				lastRef.current[source] = { midi, at: now };
				for (const listener of listenersRef.current) listener(midi);
			},
			subscribe: (listener) => {
				listenersRef.current.add(listener);
				return () => {
					listenersRef.current.delete(listener);
				};
			},
		}),
		[],
	);
	return (
		<NoteInputContext.Provider value={value}>
			{children}
		</NoteInputContext.Provider>
	);
};

export const useNoteInput = (): NoteInputValue => {
	const value = useContext(NoteInputContext);
	if (!value) {
		throw new Error("useNoteInput must be used inside NoteInputProvider");
	}
	return value;
};
