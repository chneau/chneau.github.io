import { Star } from "lucide-react";
import { MAX_STARS, starRatingLabel } from "../progress";

const STAR_POSITIONS = Array.from(
	{ length: MAX_STARS },
	(_, index) => index + 1,
);

type StarRatingProps = {
	readonly stars: number;
	readonly size?: number;
	readonly visibleLabel?: boolean;
};

export const StarRating = ({
	stars,
	size = 12,
	visibleLabel = false,
}: StarRatingProps) => {
	const count = Math.max(0, Math.min(MAX_STARS, Math.round(stars)));
	return (
		<span className="pt-stars">
			<span className="pt-stars__icons" aria-hidden="true">
				{STAR_POSITIONS.map((position) => (
					<Star
						key={position}
						size={size}
						fill={position <= count ? "currentColor" : "none"}
						className={`pt-stars__icon${position <= count ? " pt-stars__icon--on" : ""}`}
					/>
				))}
			</span>
			<span className={visibleLabel ? "pt-stars__label" : "sr-only"}>
				{starRatingLabel(count)}
			</span>
		</span>
	);
};
