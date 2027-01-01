/** A list on one side and what is picked on the other. Each side scrolls by itself, so neither pushes the other away. */

import React from "@rbxts/react";
import { inOrder, Items, Scroll } from "client/ui/family/kit";
import { FullPaper } from "client/ui/family/paper";
import { useSizes } from "client/ui/family/theme";

/** Nothing for what is written on the wall itself, a card for a file, paper for anything sent or signed. */
type Backing = "none" | "panel" | "paper";
const CARD = Color3.fromRGB(222, 205, 168);

interface SideProps {
	readonly on?: Backing;
	readonly gap?: number;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
	readonly children?: Items;
}

/** One side of a split, or a whole page by itself. */
export function Side({ on = "none", gap, keep, children }: SideProps) {
	if (on === "none") {
		return (
			<Scroll gap={gap} keep={keep}>
				{children}
			</Scroll>
		);
	}
	return (
		<FullPaper gap={gap} keep={keep} color={on === "panel" ? CARD : undefined}>
			{children}
		</FullPaper>
	);
}

interface SplitProps {
	/** Shares of the width. They come to one. */
	readonly shares: ReadonlyArray<number>;
	readonly children?: Items;
}

export function Split({ shares, children }: SplitProps) {
	const { gap } = useSizes();
	const between = gap + 8;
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
