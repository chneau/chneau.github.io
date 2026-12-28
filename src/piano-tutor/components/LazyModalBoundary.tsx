import {
	Alert,
	Button,
	Group,
	Loader,
	Modal,
	Stack,
	Text,
} from "@mantine/core";
import { Component, type ReactNode, useEffect, useState } from "react";

type LazyModalBoundaryProps = {
	readonly title: string;
	readonly onClose: () => void;
	readonly onRetry: () => void;
	readonly children: ReactNode;
};

type LazyModalBoundaryState = {
	readonly failed: boolean;
};

const LazyModalError = ({
	title,
	onClose,
	onRetry,
}: Omit<LazyModalBoundaryProps, "children">) => {
	return (
		<Modal
			opened
			onClose={onClose}
			title={title}
			centered
			closeButtonProps={{ "aria-label": "Close" }}
		>
			<Stack gap="sm">
				<Alert color="red" p="sm">
					This dialog couldn&apos;t load. Check your connection, then try again
					or reload the page.
				</Alert>
				<Group justify="flex-end" gap="xs" wrap="wrap">
					<Button variant="default" size="sm" onClick={onClose}>
						Close
					</Button>
					<Button
						variant="default"
						size="sm"
						onClick={() => window.location.reload()}
					>
						Reload page
					</Button>
					<Button size="sm" onClick={onRetry}>
						Try again
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
};

export const LazyModalLoading = ({
	title,
	onClose,
}: {
	readonly title: string;
	readonly onClose: () => void;
}) => {
	const [shown, setShown] = useState(false);
	const [slow, setSlow] = useState(false);
	useEffect(() => {
		const showTimer = window.setTimeout(() => setShown(true), 150);
		const slowTimer = window.setTimeout(() => setSlow(true), 3000);
		return () => {
			window.clearTimeout(showTimer);
			window.clearTimeout(slowTimer);
		};
	}, []);
	if (!shown) return null;
	return (
		<Modal
			opened
			onClose={onClose}
			title={title}
			centered
			closeButtonProps={{ "aria-label": "Close" }}
		>
			<Stack gap="sm" align="center" py="md">
				<Loader size="lg" aria-hidden="true" />
				<Text size="sm" c="dimmed" role="status" aria-live="polite" ta="center">
					{slow
						? "Still loading — this can take a moment on a slow connection."
						: "Loading…"}
				</Text>
				{slow ? (
					<Button variant="default" size="sm" onClick={onClose}>
						Cancel
					</Button>
				) : null}
			</Stack>
		</Modal>
	);
};

export class LazyModalBoundary extends Component<
	LazyModalBoundaryProps,
	LazyModalBoundaryState
> {
	state: LazyModalBoundaryState = { failed: false };

	static getDerivedStateFromError(): LazyModalBoundaryState {
		return { failed: true };
	}

	render() {
		if (this.state.failed) {
			return (
				<LazyModalError
					title={this.props.title}
					onClose={this.props.onClose}
					onRetry={this.props.onRetry}
				/>
			);
		}
		return this.props.children;
	}
}
