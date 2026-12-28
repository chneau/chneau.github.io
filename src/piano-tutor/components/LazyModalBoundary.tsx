import { Alert, Button, Group, Modal, Stack } from "@mantine/core";
import { Component, type ReactNode } from "react";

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
					This dialog couldn&apos;t load. Check your connection and try again.
				</Alert>
				<Group justify="flex-end" gap="xs">
					<Button variant="default" size="sm" onClick={onClose}>
						Close
					</Button>
					<Button size="sm" onClick={onRetry}>
						Try again
					</Button>
				</Group>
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
