import { useCallback, useEffect, useRef, useState } from "react";
import { SkipLink } from "../shared";
import { usePersistentState } from "../shared/hooks/usePersistentState";
import { createCrowdRunner } from "./engine";
import { CrowdHud, CrowdOverlay } from "./Hud";
import {
	type CrowdRunnerHandle,
	type HudState,
	INITIAL_HUD,
	type StageResult,
} from "./types";

export const App = () => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const engineRef = useRef<CrowdRunnerHandle | null>(null);
	const [hud, setHud] = useState<HudState>(INITIAL_HUD);
	const [bestStage, setBestStage] = usePersistentState<number>(
		"crowd-runner:best-stage",
		1,
	);
	const [highScore, setHighScore] = usePersistentState<number>(
		"crowd-runner:high-score",
		0,
	);
	const [muted, setMuted] = usePersistentState<boolean>(
		"crowd-runner:muted",
		false,
	);

	const toggleMute = useCallback(() => {
		setMuted((previous) => !previous);
	}, [setMuted]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const handle = createCrowdRunner(canvas, {
			onHud: setHud,
			onStageEnd: (result: StageResult) => {
				const reached =
					result.outcome === "won" ? result.stage + 1 : result.stage;
				setBestStage((previous) => Math.max(previous, reached));
				setHighScore((previous) => Math.max(previous, result.score));
			},
			onMuteToggle: toggleMute,
		});
		engineRef.current = handle;
		return () => {
			engineRef.current = null;
			handle.dispose();
		};
	}, [setBestStage, setHighScore, toggleMute]);

	useEffect(() => {
		engineRef.current?.setMuted(muted);
	}, [muted]);

	const startRun = useCallback(() => {
		engineRef.current?.startRun();
	}, []);

	const nextStage = useCallback(() => {
		engineRef.current?.nextStage();
	}, []);

	const restartRun = useCallback(() => {
		engineRef.current?.restartRun();
	}, []);

	return (
		<div
			className={
				hud.overdrive ? "crowd-root crowd-root--overdrive" : "crowd-root"
			}
		>
			<SkipLink />
			<main id="main" className="crowd-stage">
				<canvas
					ref={canvasRef}
					className="crowd-canvas"
					role="img"
					aria-label="Crowd Runner arena. Steer with drag, A and D, or the arrow keys."
				/>
			</main>
			{hud.hurtId > 0 ? (
				<div className="crowd-hurt" key={hud.hurtId} aria-hidden="true" />
			) : null}
			<CrowdHud
				hud={hud}
				highScore={highScore}
				muted={muted}
				onToggleMute={toggleMute}
			/>
			<CrowdOverlay
				hud={hud}
				bestStage={bestStage}
				highScore={highScore}
				onStart={startRun}
				onNextStage={nextStage}
				onRestart={restartRun}
			/>
		</div>
	);
};
