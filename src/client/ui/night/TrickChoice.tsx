/** Something turned up on the way out. One of two comes along, and both look equally good, because both are. */

import React from "@rbxts/react";
import { Icon, Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Button, Scroll, Text } from "client/ui/family/kit";
import { BRASS, useSizes } from "client/ui/family/theme";
import { Boot } from "client/ui/night/Car";
import { NightFrame } from "client/ui/night/Frame";
import { TRICK_SIGNS } from "client/ui/night/signs";
import { Night } from "shared/night/night";
import { NightRequest } from "shared/night/requests";
import { RIVALS } from "shared/night/rivals";
import { TrickId, TRICKS } from "shared/night/tricks";

interface TrickProps {
	readonly trick: TrickId;
	readonly night: Night;
	readonly onTake: () => void;
}

function TrickCard({ trick, night, onTake }: TrickProps) {
	const { compact, heading, pad, tap } = useSizes();
	const { title, text } = TRICKS[trick];
	const { title: rival, soft } = RIVALS[night.rival];
	const letters = compact ? heading + 1 : heading + 7;
	const art = compact ? 92 : 190;
	const top = plaqueHeight(letters) + (compact ? 10 : 30);
	const edge = pad + (compact ? 2 : 12);
	const tall = compact ? tap + 4 : 76;
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(0, compact ? 6 : 20)}
				Size={new UDim2(1, 0, 0, plaqueHeight(letters))}
				BackgroundTransparency={1}
			>
				<Plaque text={title} size={letters} />
			</frame>
			<frame
				key="Art"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={new UDim2(0.5, 0, 0, top + (compact ? 0 : 12))}
				Size={UDim2.fromOffset(art, art)}
				BackgroundTransparency={1}
			>
				<Icon name={TRICK_SIGNS[trick]} size={art} color={BRASS} />
			</frame>
			<frame
				key="Words"
				Position={UDim2.fromOffset(edge, top + art + (compact ? 6 : 34))}
				Size={new UDim2(1, -edge * 2, 1, -top - art - tall - edge - (compact ? 10 : 50))}
				BackgroundTransparency={1}
			>
				<Scroll gap={compact ? 4 : 10}>
					<Text text={`${text}.`} face="strong" size={compact ? "heading" : 28} center={true} />
					{soft[trick] !== undefined && (
						<Text
							text={`At ${rival}: ${soft[trick]}.`}
							face="said"
							size={compact ? "body" : "heading"}
							center={true}
							tone="accent"
						/>
					)}
				</Scroll>
			</frame>
			<frame
				key="Take"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, edge, 1, -edge + (compact ? 4 : 0))}
				Size={new UDim2(1, -edge * 2, 0, tall)}
				BackgroundTransparency={1}
			>
				<Button kind="main" sends={true} tall={tall} text="Take it" onPress={onTake} />
			</frame>
		</Panel>
	);
}

interface TrickChoiceProps {
	readonly night: Night;
	readonly found: ReadonlyArray<TrickId>;
	readonly onAsk: (request: NightRequest) => void;
}

export function TrickChoice({ night, found, onAsk }: TrickChoiceProps) {
	const { compact, gap, zoom } = useSizes();
	const between = compact ? 8 : gap * 2;
	const foot = night.tricks.size() > 0 && !compact ? 110 : 0;
	// No taller than what is in it, and in the middle of what is left.
	const tall = 540;
	return (
		<NightFrame title={found.size() > 1 ? "One of them fits in the boot" : "This turned up"}>
			{found.map((trick, index) => (
				<frame
					key={trick}
					AnchorPoint={new Vector2(0, 0.5)}
					Position={new UDim2(index / found.size(), index > 0 ? between / 2 : 0, 0.5, -foot / 2)}
					Size={new UDim2(1 / found.size(), -between / 2, 1, -foot)}
					BackgroundTransparency={1}
				>
					{!compact && <uisizeconstraint MaxSize={new Vector2(math.huge, tall * zoom)} />}
					<TrickCard trick={trick} night={night} onTake={() => onAsk({ kind: "trick", trick })} />
				</frame>
			))}
			{foot > 0 && (
				<frame
					key="Boot"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, 8, 1, 0)}
					Size={new UDim2(0.5, 0, 0, foot - 14)}
					BackgroundTransparency={1}
				>
					<Boot night={night} />
				</frame>
			)}
		</NightFrame>
	);
}
