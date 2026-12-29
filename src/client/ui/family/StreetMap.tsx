/** The five areas on a paper map, pinned to the wall. The same choices as the list. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { Round } from "client/ui/family/kit";
import { Box } from "client/ui/family/Room";
import { BRASS, CREAM, HEADING, INK, MINT, PAPER, useSizes } from "client/ui/family/theme";
import { Area } from "shared/family/familyTypes";
import { Street } from "shared/family/leads";

const LAND = Color3.fromRGB(226, 212, 178);
const ROAD = Color3.fromRGB(252, 246, 230);
const BRICK = Color3.fromRGB(156, 82, 60);
const ROOF = Color3.fromRGB(110, 104, 92);
const TIN = Color3.fromRGB(74, 104, 96);
const LAWN = Color3.fromRGB(170, 176, 120);

/** Shares of the map: x, y, width, height and what the roof is made of. */
const HOUSES: ReadonlyArray<readonly [number, number, number, number, Color3]> = [
	[0.62, 0.36, 0.22, 0.24, BRICK],
	[0.86, 0.4, 0.09, 0.18, LAWN],
	[0.1, 0.36, 0.24, 0.17, TIN],
	[0.1, 0.56, 0.1, 0.08, ROOF],
	[0.12, 0.72, 0.2, 0.17, CREAM.Lerp(ROOF, 0.35)],
	[0.62, 0.7, 0.24, 0.19, BRICK.Lerp(ROOF, 0.4)],
	[0.24, 0.06, 0.5, 0.17, BRICK],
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
	const { body, tap } = useSizes();
	const [x, y] = SIGNS[street.area];
	const owned = street.phase === "owned";
	const locked = street.phase === "locked";
	return (
		<textbutton
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(0, tap)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundColor3={picked ? BRASS : INK}
			BackgroundTransparency={locked && !picked ? 0.35 : 0}
			BorderSizePixel={0}
			FontFace={HEADING}
			Text={`${owned ? "• " : ""}${capitals(street.title)}`}
			TextColor3={picked ? INK : owned ? MINT : locked ? PAPER.line : CREAM}
			TextSize={body + 3}
			ZIndex={5}
			Event={{ Activated: onPress }}
		>
			<Round radius={3} />
			<uipadding PaddingLeft={new UDim(0, 12)} PaddingRight={new UDim(0, 12)} />
			<uistroke
				Color={picked ? INK : BRASS}
				Thickness={street.phase === "prepare" ? 2 : 1}
				ApplyStrokeMode={Enum.ApplyStrokeMode.Border}
			/>
		</textbutton>
	);
}

const Ground = React.memo(() => (
	<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={LAND} BorderSizePixel={0}>
		<Round radius={3} />
		<uigradient Rotation={50} Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(214, 206, 196))} />
		{ROADS.map(([x, y, width, height], index) => (
			<Box key={`Road${index}`} x={x} y={y} width={width} height={height} color={ROAD} />
		))}
		{HOUSES.map(([x, y, width, height, color], index) => (
			<React.Fragment key={`House${index}`}>
				<Box
					x={x + 0.008}
					y={y + 0.014}
					width={width}
					height={height}
					color={Color3.fromRGB(90, 74, 56)}
					fade={0.6}
				/>
				<Box x={x} y={y} width={width} height={height} color={color}>
					<uistroke Color={color.Lerp(INK, 0.5)} Thickness={1} />
					<uigradient
						Rotation={60}
						Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(196, 190, 186))}
					/>
				</Box>
			</React.Fragment>
		))}
		{[0.34, 0.5, 0.66, 0.8].map((y) => (
			<Box key={`Dash${y}`} x={0.483} y={y} width={0.005} height={0.05} color={PAPER.line} />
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
