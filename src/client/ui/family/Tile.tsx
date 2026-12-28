/** Something to tap with a patch of colour, a name and a line under it. */

import React from "@rbxts/react";
import { Beside, Pad, Placed, Round, Stack, Text } from "client/ui/family/kit";
import { DARK, FADED, GOLD, LIGHT, RAISED, useSizes } from "client/ui/family/theme";

interface TileProps extends Placed {
	readonly title: string;
	readonly note: string;
	readonly color?: Color3;
	readonly picked?: boolean;
	readonly disabled?: boolean;
	readonly onPress: () => void;
}

export function Tile({ title, note, color, picked = false, disabled = false, onPress, order }: TileProps) {
	const { small, body } = useSizes();
	const patch = small + body;
	const words = [
		<Text key="Title" text={title} color={picked ? DARK : disabled ? FADED : LIGHT} />,
		<Text key="Note" size="small" text={note} color={picked ? DARK : FADED} />,
	];
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={picked ? GOLD : RAISED}
			BackgroundTransparency={disabled ? 0.65 : 0}
			BorderSizePixel={0}
			Active={!disabled}
			AutoButtonColor={!disabled}
			Text=""
			Event={{
				Activated: () => {
					if (!disabled) onPress();
				},
			}}
		>
			<Round radius={6} />
			<Pad x={8} y={7} />
			{color !== undefined ? (
				<Beside
					sideWidth={patch}
					side={
						<frame Size={UDim2.fromOffset(patch, patch)} BackgroundColor3={color} BorderSizePixel={0}>
							<Round radius={5} />
							<uistroke Color={DARK} Thickness={1} />
						</frame>
					}
				>
					{words}
				</Beside>
			) : (
				<Stack gap={3}>{words}</Stack>
			)}
		</textbutton>
	);
}
