/** A list on one side and what is picked on the other. Each side scrolls by itself, so neither pushes the other away. */

import React from "@rbxts/react";
import { inOrder, Items, Outline, Round, Scroll, Sheen } from "client/ui/family/kit";
import { FullPaper } from "client/ui/family/paper";
import { PINE, useSizes } from "client/ui/family/theme";

type Backing = "none" | "panel" | "paper";

interface SideProps {
	readonly on?: Backing;
	readonly gap?: number;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
	readonly children?: Items;
}

/** One side of a split, or a whole page by itself. */
export function Side({ on = "none", gap, keep, children }: SideProps) {
	const { pad } = useSizes();
	if (on === "none") {
		return (
			<Scroll gap={gap} keep={keep}>
				{children}
			</Scroll>
		);
	}
	if (on === "paper") {
		return (
			<FullPaper gap={gap} keep={keep}>
				{children}
			</FullPaper>
		);
	}
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={PINE} BorderSizePixel={0}>
			<Round />
			<Sheen rotation={50} />
			<Outline />
			<frame
				key="Contents"
				Position={UDim2.fromOffset(pad, pad)}
				Size={new UDim2(1, -pad - 5, 1, -pad * 2)}
				BackgroundTransparency={1}
			>
				<Scroll gap={gap} keep={keep}>
					{children}
				</Scroll>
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
	const between = gap + 4;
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
