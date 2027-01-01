/** What every screen on the road has in common: no stations, only the question in front of the sun. */

import React from "@rbxts/react";
import { Plaque, plaqueHeight } from "client/ui/family/enamel";
import { useDeskArea } from "client/ui/family/Page";
import { useSizes } from "client/ui/family/theme";

interface FrameProps {
	readonly title: string;
	readonly children?: React.ReactNode;
}

/** The question stands beside Roblox's own buttons, and everything else has the room a page has. */
export function NightFrame({ title, children }: FrameProps) {
	const { band, compact, margin, menu } = useSizes();
	const area = useDeskArea();
	const letters = compact ? 20 : 32;
	const left = math.max(margin, menu);
	return (
		<React.Fragment>
			<frame
				key="Title"
				Position={new UDim2(0, left, 0, math.floor((band - plaqueHeight(letters)) / 2))}
				Size={new UDim2(1, -left * 2, 0, plaqueHeight(letters))}
				BackgroundTransparency={1}
				ZIndex={3}
			>
				<Plaque text={title} size={letters} />
			</frame>
			<frame key="Screen" Position={area.position} Size={area.size} BackgroundTransparency={1}>
				{children}
			</frame>
		</React.Fragment>
	);
}
