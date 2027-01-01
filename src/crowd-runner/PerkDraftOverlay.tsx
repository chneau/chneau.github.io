import {
	Bomb,
	Coins,
	Crosshair,
	Flame,
	Gauge,
	HeartPulse,
	Shield,
	Users,
	Zap,
} from "lucide-react";
import type { ComponentType, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef } from "react";
import type { RunPerk, RunPerkId } from "./perks";

type PerkPresentation = {
	icon: ComponentType<{ size?: number; strokeWidth?: number }>;
	accent: string;
	tag: string;
};

const PERK_PRESENTATION: Record<RunPerkId, PerkPresentation> = {
	reinforcements: { icon: Users, accent: "#39e08a", tag: "Supply" },
	"rapid-coil": { icon: Gauge, accent: "#b6ff4a", tag: "Cadence" },
	"heavy-slugs": { icon: Crosshair, accent: "#ff9f43", tag: "Firepower" },
	"crit-surge": { icon: Zap, accent: "#ffe27a", tag: "Precision" },
	"vampire-rounds": { icon: HeartPulse, accent: "#ff5c6c", tag: "Sustain" },
	"coin-fever": { icon: Coins, accent: "#ffe27a", tag: "Fortune" },
	"shield-charge": { icon: Shield, accent: "#35e6ff", tag: "Defense" },
	"overdrive-fuel": { icon: Flame, accent: "#ffb000", tag: "Tempo" },
	"explosive-kills": { icon: Bomb, accent: "#ffb347", tag: "Area" },
};

export type PerkDraftOverlayProps = {
	choices: readonly RunPerk[];
	stage: number;
	goalHint: string;
	onPick: (id: RunPerkId) => void;
};

export const PerkDraftOverlay = ({
	choices,
	stage,
	goalHint,
	onPick,
}: PerkDraftOverlayProps) => {
	const dialogRef = useRef<HTMLDialogElement | null>(null);
	const firstCardRef = useRef<HTMLButtonElement | null>(null);

	useEffect(() => {
		firstCardRef.current?.focus();
	}, [choices]);

	const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
		event.stopPropagation();
		if (event.key === "Escape") {
			event.preventDefault();
			return;
		}
		if (event.key === "Tab") {
			const dialog = dialogRef.current;
			if (!dialog) return;
			const cards =
				dialog.querySelectorAll<HTMLButtonElement>(".crowd-perk-card");
			const first = cards[0];
			const last = cards[cards.length - 1];
			if (!first || !last) return;
			const active = document.activeElement;
			if (event.shiftKey) {
				if (active === first || !dialog.contains(active)) {
					event.preventDefault();
					last.focus();
				}
			} else if (active === last || !dialog.contains(active)) {
				event.preventDefault();
				first.focus();
			}
			return;
		}
		const index =
			event.key === "1"
				? 0
				: event.key === "2"
					? 1
					: event.key === "3"
						? 2
						: -1;
		if (index < 0) return;
		const choice = choices[index];
		if (!choice) return;
		event.preventDefault();
		onPick(choice.id);
	};

	return (
		<dialog
			ref={dialogRef}
			open
			className="crowd-perk-draft"
			aria-modal="true"
			aria-labelledby="crowd-perk-title"
			onKeyDown={onKeyDown}
		>
			<div className="crowd-perk-draft__card">
				<p className="crowd-card__eyebrow">
					Stage {stage} cleared · Roguelite reward
				</p>
				<h2 id="crowd-perk-title">Pick 1 of 3</h2>
				<p className="crowd-card__body">
					Choose one run perk before pushing into the next stage.
				</p>
				<div className="crowd-perk-grid">
					{choices.map((perk, index) => {
						const meta = PERK_PRESENTATION[perk.id];
						const Icon = meta.icon;
						return (
							<button
								key={perk.id}
								ref={index === 0 ? firstCardRef : undefined}
								type="button"
								className="crowd-perk-card"
								style={{ borderColor: meta.accent }}
								aria-label={`Pick ${index + 1}: ${perk.label} — ${perk.description}`}
								onClick={() => onPick(perk.id)}
							>
								<span
									className="crowd-perk-card__icon"
									style={{ color: meta.accent }}
									aria-hidden="true"
								>
									<Icon size={22} strokeWidth={2.2} />
								</span>
								<span
									className="crowd-perk-card__tag"
									style={{ color: meta.accent }}
								>
									{meta.tag}
								</span>
								<span className="crowd-perk-card__name">{perk.label}</span>
								<span className="crowd-perk-card__desc">
									{perk.description}
								</span>
								<span className="crowd-perk-card__key" aria-hidden="true">
									{index + 1}
								</span>
							</button>
						);
					})}
				</div>
				{goalHint ? <p className="crowd-goal-hint">{goalHint}</p> : null}
				<p className="crowd-card__hint">
					Press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> or click a card
				</p>
			</div>
		</dialog>
	);
};
