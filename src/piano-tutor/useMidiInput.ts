import { useCallback, useEffect, useRef, useState } from "react";

export type MidiStatus =
	| "unsupported"
	| "idle"
	| "connecting"
	| "ready"
	| "error";

export type MidiController = {
	readonly status: MidiStatus;
	readonly deviceNames: readonly string[];
	readonly error: string | null;
	readonly connect: () => void;
	readonly cancel: () => void;
};

const midiSupported = (): boolean =>
	typeof navigator !== "undefined" && "requestMIDIAccess" in navigator;

export const useMidiInput = (
	onNote: (midi: number) => void,
): MidiController => {
	const [status, setStatus] = useState<MidiStatus>(() =>
		midiSupported() ? "idle" : "unsupported",
	);
	const [deviceNames, setDeviceNames] = useState<readonly string[]>([]);
	const [error, setError] = useState<string | null>(null);
	const accessRef = useRef<MIDIAccess | null>(null);
	const attemptRef = useRef(0);

	const connect = useCallback(() => {
		if (
			typeof navigator === "undefined" ||
			typeof navigator.requestMIDIAccess !== "function"
		) {
			setStatus("unsupported");
			return;
		}
		const attempt = attemptRef.current + 1;
		attemptRef.current = attempt;
		setStatus("connecting");
		setError(null);
		navigator
			.requestMIDIAccess()
			.then((access) => {
				if (attempt !== attemptRef.current) return;
				accessRef.current = access;
				const attach = () => {
					const names: string[] = [];
					for (const input of access.inputs.values()) {
						if (input.state === "disconnected") continue;
						names.push(input.name ?? "MIDI keyboard");
						input.onmidimessage = (event) => {
							const data = event.data;
							if (!data || data.length < 3) return;
							const command = (data[0] ?? 0) & 0xf0;
							const note = data[1] ?? 0;
							const velocity = data[2] ?? 0;
							if (command === 0x90 && velocity > 0) onNote(note);
						};
					}
					setDeviceNames(names);
					setStatus("ready");
				};
				attach();
				access.onstatechange = () => attach();
			})
			.catch(() => {
				if (attempt !== attemptRef.current) return;
				setStatus("error");
				setError(
					"MIDI access was refused. Allow it in your browser, or use the on-screen keys.",
				);
			});
	}, [onNote]);

	const cancel = useCallback(() => {
		attemptRef.current += 1;
		setStatus("idle");
		setError(null);
	}, []);

	useEffect(
		() => () => {
			attemptRef.current += 1;
			const access = accessRef.current;
			if (access) {
				access.onstatechange = null;
				for (const input of access.inputs.values()) {
					input.onmidimessage = null;
				}
			}
		},
		[],
	);

	return { status, deviceNames, error, connect, cancel };
};
