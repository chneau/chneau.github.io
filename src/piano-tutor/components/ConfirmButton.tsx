import { Button, type ButtonProps } from "@mantine/core";
import { type ReactNode, useEffect, useState } from "react";

type ConfirmButtonProps = {
	readonly label: string;
	readonly confirmLabel: string;
	readonly onConfirm: () => void;
	readonly icon?: ReactNode;
	readonly size?: ButtonProps["size"];
	readonly variant?: ButtonProps["variant"];
	readonly color?: ButtonProps["color"];
	readonly fullWidth?: boolean;
	readonly mt?: ButtonProps["mt"];
};

export const ConfirmButton = ({
	label,
	confirmLabel,
	onConfirm,
	icon,
	size,
	variant = "subtle",
	color,
	fullWidth,
	mt,
}: ConfirmButtonProps) => {
	const [confirming, setConfirming] = useState(false);
	useEffect(() => {
		if (!confirming) return;
		const timer = window.setTimeout(() => setConfirming(false), 4000);
		return () => window.clearTimeout(timer);
	}, [confirming]);
	return (
		<Button
			size={size}
			variant={confirming ? "light" : variant}
			color={confirming ? "red" : color}
			fullWidth={fullWidth}
			mt={mt}
			leftSection={icon}
			onClick={() => {
				if (confirming) {
					onConfirm();
					setConfirming(false);
				} else {
					setConfirming(true);
				}
			}}
		>
			{confirming ? confirmLabel : label}
		</Button>
	);
};
