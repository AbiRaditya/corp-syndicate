/** One thing that decides whether to go: a flat sign, and under it how much or how many. */

import React from "@rbxts/react";
import { Icon } from "client/ui/family/enamel";
import { Placed } from "client/ui/family/kit";
import { BRASS, GAUGE, IVORY, useSizes } from "client/ui/family/theme";
import { AnyIcon } from "client/ui/pictures";

interface SignProps extends Placed {
	readonly icon: AnyIcon;
	readonly text: string;
	readonly lit?: boolean;
	/** Its share of the line. */
	readonly share?: number;
}

export function Sign({ icon, text, lit = false, share = 0.25, order }: SignProps) {
	const { compact, body } = useSizes();
	const size = compact ? 20 : 40;
	return (
		<frame LayoutOrder={order} Size={new UDim2(share, -1, 1, 0)} BackgroundTransparency={1}>
			<Icon
				name={icon}
				size={size}
				color={lit ? BRASS : IVORY}
				anchor={new Vector2(0.5, 0)}
				position={UDim2.fromScale(0.5, 0)}
			/>
			<textlabel
				key="Value"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, body + 4)}
				BackgroundTransparency={1}
				FontFace={GAUGE}
				Text={text}
				TextColor3={lit ? BRASS : IVORY}
				TextSize={compact ? 14 : body + 2}
			/>
		</frame>
	);
}
