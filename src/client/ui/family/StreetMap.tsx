/** The five areas of the block from above, at night. The same choices as the list. */

import React from "@rbxts/react";
import { Icon, Rim, Tick } from "client/ui/family/enamel";
import { Box } from "client/ui/family/kit";
import { BRASS, ENAMEL, HEADING, IGNITION, IVORY, MINT, NIGHT, PETROL, useSizes } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { playTune } from "client/ui/tunes";
import { Area } from "shared/family/familyTypes";
import { Street } from "shared/family/leads";

const LAND = Color3.fromRGB(14, 68, 66);
const ROAD = Color3.fromRGB(104, 168, 138);
const BLOCK = Color3.fromRGB(9, 42, 48);
const ROOF = BLOCK.Lerp(ENAMEL, 0.45);
const TIN = BLOCK.Lerp(ENAMEL, 0.8);
const LAWN = Color3.fromRGB(24, 92, 72);

/** Shares of the map: x, y, width, height and what the roof is made of. */
const HOUSES: ReadonlyArray<readonly [number, number, number, number, Color3]> = [
	[0.62, 0.36, 0.22, 0.24, BLOCK],
	[0.86, 0.4, 0.09, 0.18, LAWN],
	[0.1, 0.36, 0.24, 0.17, TIN],
	[0.1, 0.56, 0.1, 0.08, ROOF],
	[0.12, 0.72, 0.2, 0.17, ROOF.Lerp(MINT, 0.1)],
	[0.62, 0.7, 0.24, 0.19, BLOCK.Lerp(ROOF, 0.4)],
	[0.24, 0.06, 0.5, 0.17, BLOCK],
	[0.1, 0.1, 0.1, 0.1, ROOF],
	[0.8, 0.08, 0.14, 0.12, ROOF],
];
const ROADS: ReadonlyArray<readonly [number, number, number, number]> = [
	[0.42, 0.24, 0.13, 0.76],
	[0, 0.255, 1, 0.065],
	[0.02, 0.24, 0.055, 0.7],
	[0.02, 0.92, 0.96, 0.05],
];
const SIGNS: Record<Area, readonly [number, number]> = {
	"pool hall": [0.75, 0.44],
	"garage row": [0.22, 0.42],
	"market square": [0.24, 0.8],
	"freight yard": [0.5, 0.13],
	"viaduct crossing": [0.485, 0.62],
};

interface SignProps {
	readonly street: Street;
	readonly picked: boolean;
	readonly onPress: () => void;
}

function Sign({ street, picked, onPress }: SignProps) {
	const { compact, tap } = useSizes();
	const [x, y] = SIGNS[street.area];
	const owned = street.phase === "owned";
	const locked = street.phase === "locked";
	const size = compact ? 13 : 17;
	return (
		<textbutton
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(0, tap)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			FontFace={HEADING}
			Text={capitals(street.title)}
			TextTransparency={1}
			TextSize={size}
			ZIndex={5}
			Event={{
				Activated: () => {
					playTune("click");
					onPress();
				},
			}}
		>
			<uipadding PaddingLeft={new UDim(0, locked ? size + 18 : 14)} PaddingRight={new UDim(0, 14)} />
			<frame
				key="Plate"
				AnchorPoint={new Vector2(0, 0.5)}
				Position={new UDim2(0, locked ? -size - 18 : -14, 0.5, 0)}
				Size={new UDim2(1, locked ? size + 32 : 28, 0, size + 16)}
				BackgroundColor3={picked ? IGNITION : NIGHT}
				BorderSizePixel={0}
			>
				<Rim color={picked ? BRASS : owned ? MINT : IVORY} thick={2} />
				{locked && (
					<Icon
						name="lock"
						size={size + 1}
						behind={picked ? IGNITION : NIGHT}
						anchor={new Vector2(0, 0.5)}
						position={new UDim2(0, 10, 0.5, -1)}
					/>
				)}
				<textlabel
					key="Name"
					Position={UDim2.fromOffset(locked ? size + 18 : 14, 2)}
					Size={new UDim2(1, locked ? -size - 32 : -28, 1, 0)}
					BackgroundTransparency={1}
					FontFace={HEADING}
					Text={capitals(street.title)}
					TextColor3={IVORY}
					TextSize={size}
				/>
				{owned && <Tick size={compact ? 18 : 22} position={new UDim2(1, -4, 0, 2)} />}
			</frame>
		</textbutton>
	);
}

const Ground = React.memo(() => (
	<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={LAND} BorderSizePixel={0}>
		<Rim radius={4} color={BRASS} />
		{ROADS.map(([x, y, width, height], index) => (
			<Box key={`Road${index}`} x={x} y={y} width={width} height={height} color={ROAD} />
		))}
		{HOUSES.map(([x, y, width, height, color], index) => (
			<React.Fragment key={`House${index}`}>
				<Box x={x + 0.008} y={y + 0.014} width={width} height={height} color={NIGHT} fade={0.6} />
				<Box x={x} y={y} width={width} height={height} color={color}>
					<uistroke Color={color.Lerp(PETROL, 0.5)} Thickness={1} />
					<uigradient
						Rotation={60}
						Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(196, 190, 186))}
					/>
				</Box>
			</React.Fragment>
		))}
		{[0.34, 0.5, 0.66, 0.8].map((y) => (
			<Box key={`Dash${y}`} x={0.483} y={y} width={0.005} height={0.05} color={PETROL} />
		))}
		<Box key="Viaduct" x={0.36} y={0.57} width={0.25} height={0.03} color={ROOF} fade={0.1} />
		<Box key="ViaductTwo" x={0.36} y={0.645} width={0.25} height={0.03} color={ROOF} fade={0.1} />
	</frame>
));

interface MapProps {
	readonly streets: ReadonlyArray<Street>;
	readonly picked: Area;
	readonly onPick: (area: Area) => void;
}

export function StreetMap({ streets, picked, onPick }: MapProps) {
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			<Ground />
			{streets.map((street) => (
				<Sign
					key={street.title}
					street={street}
					picked={street.area === picked}
					onPress={() => onPick(street.area)}
				/>
			))}
		</frame>
	);
}
