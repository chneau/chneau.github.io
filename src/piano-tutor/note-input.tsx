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
	readonly source: NoteSource;
	readonly at: number;
};

const NoteInputContext = createContext<NoteInputValue | null>(null);

export const NoteInputProvider = ({
	children,
}: {
	readonly children: ReactNode;
}) => {
	const listenersRef = useRef(new Set<(midi: number) => void>());
	const lastRef = useRef<LastInput | null>(null);
	const value = useMemo<NoteInputValue>(
		() => ({
			emit: (midi, source) => {
				const now = performance.now();
				const last = lastRef.current;
				if (
					last &&
					last.midi === midi &&
					last.source !== source &&
					now - last.at < 300
				) {
					return;
				}
				lastRef.current = { midi, source, at: now };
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
