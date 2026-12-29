/** The bright half of the back room: portraits in brass frames, lamps, and the pool table under them. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { inOrder } from "client/ui/family/kit";
import { Backlight, Likeness, picture } from "client/ui/family/portrait";
import { Box, Lamp } from "client/ui/family/Room";
import { BRASS, CREAM, FIGURES, INK, useSizes } from "client/ui/family/theme";
import { firstName } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";

/** Few enough to stay light, and large enough to know who is who. */
const HUNG = 6;
const BRASS_FRAME = Color3.fromRGB(150, 104, 50);

function Hung({ recruit, onPress }: { readonly recruit?: Recruit; readonly onPress: () => void }) {
	const { figure, compact } = useSizes();
	const rim = compact ? 3 : 6;
	const fallen = recruit?.fellAt !== undefined;
	return (
		<textbutton BackgroundColor3={BRASS_FRAME} BorderSizePixel={0} Text="" Event={{ Activated: onPress }}>
			<uigradient
				Rotation={60}
				Color={new ColorSequence(Color3.fromRGB(255, 236, 190), Color3.fromRGB(140, 120, 100))}
			/>
			<frame
				Position={UDim2.fromOffset(rim, rim)}
				Size={new UDim2(1, -rim * 2, 1, -rim * 2)}
				BackgroundColor3={Color3.fromRGB(30, 26, 24)}
				BorderSizePixel={0}
				ClipsDescendants={true}
			>
				{recruit !== undefined && <Backlight look={recruit.look} grey={fallen} />}
				{recruit !== undefined && <Likeness person={picture(recruit)} grey={fallen} zoom={1.25} />}
				<textlabel
					key="Plate"
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, 1)}
					Size={new UDim2(1, 0, 0, figure + 4)}
					BackgroundColor3={INK}
					BackgroundTransparency={recruit !== undefined ? 0.2 : 1}
					BorderSizePixel={0}
					FontFace={FIGURES}
					Text={recruit !== undefined ? firstName(recruit.name) : "Open seat"}
					TextColor3={recruit !== undefined ? CREAM : BRASS}
					TextSize={figure}
					TextTruncate={Enum.TextTruncate.AtEnd}
					ZIndex={3}
				/>
			</frame>
		</textbutton>
	);
}

export function Wall() {
	const { view, goTo, start } = useDesk();
	const { compact } = useSizes();
	const { recruits } = view.state;
	const seats = new Array<Recruit | false>();
	for (let seat = 0; seat < HUNG; seat++) seats.push(recruits[seat] ?? false);
	return (
		<frame Size={UDim2.fromScale(1, compact ? 0.68 : 0.6)} BackgroundTransparency={1} ZIndex={2}>
			<uigridlayout
				CellSize={UDim2.fromScale(0.29, 0.46)}
				CellPadding={UDim2.fromScale(0.05, 0.06)}
				HorizontalAlignment={Enum.HorizontalAlignment.Center}
				SortOrder={Enum.SortOrder.LayoutOrder}
			/>
			{inOrder(
				seats.map((recruit, seat) => (
					<Hung
						key={`Seat${seat}`}
						recruit={recruit !== false ? recruit : undefined}
						onPress={() => (recruit !== false ? goTo("person", recruit.id) : start("hire"))}
					/>
				)),
			)}
		</frame>
	);
}

const WOOD = Color3.fromRGB(94, 50, 30);
const FELT = Color3.fromRGB(34, 104, 74);
const BALLS: ReadonlyArray<readonly [number, number, Color3]> = [
	[0.2, 0.34, Color3.fromRGB(196, 58, 44)],
	[0.33, 0.6, Color3.fromRGB(236, 190, 70)],
	[0.46, 0.26, Color3.fromRGB(247, 236, 211)],
	[0.62, 0.52, Color3.fromRGB(74, 64, 140)],
	[0.74, 0.3, Color3.fromRGB(196, 58, 44)],
	[0.82, 0.62, Color3.fromRGB(40, 40, 44)],
];
/** Where the lamps fall on the felt: two pools of light, brighter in the middle. */
const LIGHT: ReadonlyArray<readonly [number, number, number]> = [
	[0.06, 0.4, 0.95],
	[0.11, 0.3, 0.94],
	[0.17, 0.18, 0.92],
	[0.54, 0.4, 0.95],
	[0.59, 0.3, 0.94],
	[0.65, 0.18, 0.92],
];
const GLEAM = Color3.fromRGB(255, 236, 170);
const POCKETS: ReadonlyArray<readonly [number, number]> = [
	[0, 0],
	[0.5, 0],
	[1, 0],
	[0, 1],
	[0.5, 1],
	[1, 1],
];

/** Nothing to tap: it is there because it is their table. */
export function PoolTable() {
	const { compact } = useSizes();
	const ball = compact ? 9 : 15;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={1}>
			{!compact && <Lamp key="First" x={0.28} y={0.6} size={0.17} />}
			{!compact && <Lamp key="Second" x={0.72} y={0.6} size={0.17} />}
			<frame
				key="Table"
				Position={UDim2.fromScale(0.05, compact ? 0.74 : 0.75)}
				Size={UDim2.fromScale(0.9, compact ? 0.24 : 0.24)}
				BackgroundColor3={WOOD}
				BorderSizePixel={0}
				ZIndex={3}
			>
				<uicorner CornerRadius={new UDim(0, 10)} />
				<uigradient
					Rotation={90}
					Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(130, 110, 110))}
				/>
				<Box x={0.03} y={0.13} width={0.94} height={0.7} color={FELT}>
					<uigradient
						Rotation={90}
						Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(170, 170, 170))}
					/>
					{!compact &&
						LIGHT.map(([x, width, fade]) => (
							<Box
								key={`Light${x}`}
								x={x}
								y={0.06}
								width={width}
								height={0.88}
								color={GLEAM}
								fade={fade}
								radius={0.5}
							/>
						))}
					{BALLS.map(([x, y, color], index) => (
						<frame
							key={`Ball${index}`}
							Position={UDim2.fromScale(x, y)}
							Size={UDim2.fromOffset(ball, ball)}
							BackgroundColor3={color}
							BorderSizePixel={0}
						>
							<uicorner CornerRadius={new UDim(0.5, 0)} />
							<uigradient
								Rotation={60}
								Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(120, 120, 120))}
							/>
						</frame>
					))}
				</Box>
				{POCKETS.map(([x, y], index) => (
					<frame
						key={`Pocket${index}`}
						AnchorPoint={new Vector2(0.5, 0.5)}
						Position={UDim2.fromScale(0.03 + x * 0.94, 0.13 + y * 0.7)}
						Size={UDim2.fromOffset(ball + 5, ball + 5)}
						BackgroundColor3={INK}
						BorderSizePixel={0}
						ZIndex={2}
					>
						<uicorner CornerRadius={new UDim(0.5, 0)} />
						<uistroke Color={BRASS_FRAME} Thickness={compact ? 1 : 2} />
					</frame>
				))}
			</frame>
		</frame>
	);
}
