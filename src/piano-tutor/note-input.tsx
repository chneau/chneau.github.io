import {
	createContext,
	type ReactNode,
	useContext,
	useMemo,
	useRef,
} from "react";

type NoteInputValue = {
	readonly emit: (midi: number) => void;
	readonly subscribe: (listener: (midi: number) => void) => () => void;
};

const NoteInputContext = createContext<NoteInputValue | null>(null);

export const NoteInputProvider = ({
	children,
}: {
	readonly children: ReactNode;
}) => {
	const listenersRef = useRef(new Set<(midi: number) => void>());
	const value = useMemo<NoteInputValue>(
		() => ({
			emit: (midi) => {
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
