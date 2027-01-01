/** A list on one side and what is picked on the other. Each side scrolls by itself, so neither pushes the other away. */

import React from "@rbxts/react";
import { Rim } from "client/ui/family/enamel";
import { inOrder, Items, Scroll } from "client/ui/family/kit";
import { ENAMEL, RULE, useSizes } from "client/ui/family/theme";

interface SideProps {
	/** Nothing for a list, a well in the desk for whatever is picked from it. */
	readonly on?: "none" | "panel";
	readonly gap?: number;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
	readonly children?: Items;
}

/** One side of a split, or a whole page by itself. */
export function Side({ on = "none", gap, keep, children }: SideProps) {
	const { pad, compact } = useSizes();
	const list = (
		<Scroll gap={gap} keep={keep}>
			{children}
		</Scroll>
	);
	if (on === "none") return list;
	const room = compact ? pad - 2 : pad;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={ENAMEL} BackgroundTransparency={0.66} BorderSizePixel={0}>
			<Rim radius={compact ? 12 : 18} color={RULE} thick={1} />
			<frame
				key="Inside"
				Position={UDim2.fromOffset(room, room - 2)}
				Size={new UDim2(1, -room - 6, 1, -room * 2 + 4)}
				BackgroundTransparency={1}
			>
				{list}
			</frame>
		</frame>
	);
}

interface SplitProps {
	/** Shares of the width. They come to one. */
	readonly shares: ReadonlyArray<number>;
	readonly children?: Items;
}

export function Split({ shares, children }: SplitProps) {
	const { gap } = useSizes();
	const between = gap + 6;
	let left = 0;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{inOrder(children).map((child, index) => {
				const share = shares[index];
				const room = between * (shares.size() - 1);
				const position = new UDim2(left, index * between - room * left, 0, 0);
				left += share;
				return (
					<frame
						key={`Part${index}`}
						Position={position}
						Size={new UDim2(share, -room * share, 1, 0)}
						BackgroundTransparency={1}
					>
						{child}
					</frame>
				);
			})}
		</frame>
	);
}
