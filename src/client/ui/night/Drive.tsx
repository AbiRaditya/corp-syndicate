/** On the road between two places: the whole way so far, where it leads, and the car. Covers what is being built. */

import React from "@rbxts/react";
import { CityMap, mapWidth } from "client/ui/family/CityMap";
import { useDeskArea } from "client/ui/family/Page";
import { useSizes } from "client/ui/family/theme";
import { Car, carWidth } from "client/ui/night/Car";
import { NightFrame } from "client/ui/night/Frame";
import { Night } from "shared/night/night";
import { heading, wayOf } from "shared/ui/nightText";

export function Drive({ night }: { readonly night: Night }) {
	const { compact, gap } = useSizes();
	const { tall, wide } = useDeskArea();
	const { title, place } = heading(night);
	const between = compact ? 6 : gap;
	const city = math.min(mapWidth(tall), wide - carWidth(compact) - between);
	return (
		<NightFrame title={title}>
			<frame key="Car" Size={new UDim2(1, -city - between, 1, 0)} BackgroundTransparency={1}>
				<Car night={night} />
			</frame>
			<frame
				key="City"
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(1, 0)}
				Size={new UDim2(0, city, 1, 0)}
				BackgroundTransparency={1}
			>
				<CityMap
					pins={[{ id: "there", place, title }]}
					picked="there"
					stops={wayOf(night, place)}
					onPick={() => {}}
				/>
			</frame>
		</NightFrame>
	);
}
