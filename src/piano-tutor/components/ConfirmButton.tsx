import { Button } from "@mantine/core";
import { type ReactNode, useEffect, useState } from "react";

type ConfirmButtonProps = {
	readonly label: string;
	readonly confirmLabel: string;
	readonly onConfirm: () => void;
	readonly icon?: ReactNode;
};

export const ConfirmButton = ({
	label,
	confirmLabel,
	onConfirm,
	icon,
}: ConfirmButtonProps) => {
	const [confirming, setConfirming] = useState(false);
	useEffect(() => {
		if (!confirming) return;
		const timer = window.setTimeout(() => setConfirming(false), 4000);
		return () => window.clearTimeout(timer);
	}, [confirming]);
	return (
		<Button
			variant={confirming ? "light" : "subtle"}
			color={confirming ? "red" : undefined}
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
