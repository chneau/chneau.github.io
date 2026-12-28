import { Button, NumberInput, Text } from "@mantine/core";
import { SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import {
	barRangeFor,
	isBarRangeKey,
	type PhraseRange,
	type Piece,
} from "../pieces";

type BarRangeControlProps = {
	readonly piece: Piece;
	readonly range: PhraseRange;
	readonly onRangeChange: (key: string) => void;
};

const numberValue = (value: number | string): number =>
	typeof value === "number" ? value : Number(value);

export const BarRangeControl = ({
	piece,
	range,
	onRangeChange,
}: BarRangeControlProps) => {
	const panelId = useId();
	const [open, setOpen] = useState(false);
	const [start, setStart] = useState<number | string>(range.startBar);
	const [end, setEnd] = useState<number | string>(range.endBar);
	const active = isBarRangeKey(range.key);
	const toggle = () => {
		if (!open) {
			setStart(range.startBar);
			setEnd(range.endBar);
		}
		setOpen((current) => !current);
	};
	const apply = () => {
		const next = barRangeFor(piece, numberValue(start), numberValue(end));
		setOpen(false);
		onRangeChange(next.key);
	};
	return (
		<div className="pt-abrange">
			<Button
				size="xs"
				variant={active ? "light" : "default"}
				leftSection={<SlidersHorizontal size={13} aria-hidden="true" />}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={toggle}
			>
				{active ? `A–B ${range.label}` : "Custom A–B bars"}
			</Button>
			{open ? (
				<form
					id={panelId}
					className="pt-abrange__panel"
					onSubmit={(event) => {
						event.preventDefault();
						apply();
					}}
				>
					<NumberInput
						size="xs"
						className="pt-abrange__num"
						label="From bar"
						min={1}
						max={piece.bars}
						step={1}
						value={start}
						onChange={setStart}
					/>
					<NumberInput
						size="xs"
						className="pt-abrange__num"
						label="To bar"
						min={1}
						max={piece.bars}
						step={1}
						value={end}
						onChange={setEnd}
					/>
					<Button type="submit" size="xs" className="pt-abrange__apply">
						Practise A–B
					</Button>
					<Text size="xs" c="dimmed" className="pt-abrange__hint">
						Bars 1–{piece.bars} · e.g. 3–3 for one measure.
					</Text>
				</form>
			) : null}
		</div>
	);
};
