/** Before the door: whose block it is going to be tonight, and who comes along. */

import React from "@rbxts/react";
import { CityMap, mapWidth } from "client/ui/family/CityMap";
import { CrewBar, crewBarHeight } from "client/ui/family/CrewBar";
import { useDesk, useKept } from "client/ui/family/desk";
import { useDeskArea } from "client/ui/family/Page";
import { useSizes } from "client/ui/family/theme";
import { RivalCard } from "client/ui/night/RivalCard";
import { going } from "shared/family/familyText";
import { rivalLock } from "shared/night/night";
import { RIVAL_IDS, RivalId, RIVALS } from "shared/night/rivals";
import { Pin } from "shared/ui/pins";

export function NightTab() {
	const { view, night } = useDesk();
	const { compact, gap } = useSizes();
	const area = useDeskArea();
	const { state } = view;
	const { rivals } = state;
	const open = RIVAL_IDS.filter((id) => rivalLock(rivals, id) === undefined);
	// The newest one they can go to is the likeliest.
	const [rival, pick] = useKept<RivalId>("rival", open[open.size() - 1] ?? RIVAL_IDS[0]);
	const pins = RIVAL_IDS.map(
		(id): Pin => ({
			id,
			place: RIVALS[id].place,
			title: RIVALS[id].title,
			locked: rivalLock(rivals, id),
		}),
	);
	const foot = crewBarHeight(compact);
	const between = compact ? 6 : gap;
	const side = area.wide - between - mapWidth(area.tall - foot - between);
	return (
		<frame Position={area.position} Size={area.size} BackgroundTransparency={1}>
			<frame key="Rival" Size={new UDim2(0, side, 1, -foot - between)} BackgroundTransparency={1}>
				<RivalCard key={rival} rival={rival} records={rivals} onPick={pick} />
			</frame>
			<frame
				key="City"
				Position={UDim2.fromOffset(side + between, 0)}
				Size={new UDim2(1, -side - between, 1, -foot - between)}
				BackgroundTransparency={1}
			>
				<CityMap pins={pins} picked={rival} onPick={(id) => pick(id as RivalId)} />
			</frame>
			<frame
				key="Crew"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, foot)}
				BackgroundTransparency={1}
			>
				<CrewBar
					start={"Out into\nthe night"}
					disabled={rivalLock(rivals, rival) !== undefined}
					onStart={() => night({ kind: "begin", rival, crew: going(state).map((each) => each.id) })}
				/>
			</frame>
		</frame>
	);
}
