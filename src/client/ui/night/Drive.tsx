/** On the road between two places: the city from above, the way so far, and where it leads. Covers what is being built. */

import React from "@rbxts/react";
import { CityMap } from "client/ui/family/CityMap";
import { Rim } from "client/ui/family/enamel";
import { Text } from "client/ui/family/kit";
import { BRASS, PETROL, useSizes } from "client/ui/family/theme";
import { NightFrame } from "client/ui/night/Frame";
import { Night } from "shared/night/night";
import { heading, wayOf } from "shared/ui/nightText";

export function Drive({ night }: { readonly night: Night }) {
	const { compact } = useSizes();
	const { title, place, text } = heading(night);
	const tall = compact ? 40 : 64;
	return (
		<NightFrame title={title}>
			<CityMap
				pins={[{ id: "there", place, title }]}
				picked="there"
				stops={wayOf(night, place)}
				onPick={() => {}}
			/>
			<frame
				key="What"
				AnchorPoint={new Vector2(0.5, 1)}
				Position={new UDim2(0.5, 0, 1, compact ? -10 : -24)}
				Size={new UDim2(compact ? 0.8 : 0.62, 0, 0, tall)}
				BackgroundColor3={PETROL}
				BorderSizePixel={0}
				ZIndex={12}
			>
				<Rim color={BRASS} double={!compact} />
				<frame
					Position={new UDim2(0, tall / 2, 0.5, compact ? -9 : -13)}
					Size={new UDim2(1, -tall, 0, tall / 2)}
					BackgroundTransparency={1}
				>
					<Text text={text} face="said" size={compact ? "body" : "heading"} center={true} cut={true} />
				</frame>
			</frame>
		</NightFrame>
	);
}
