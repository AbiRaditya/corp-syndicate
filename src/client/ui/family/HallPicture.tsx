/** The pool hall at night, as somebody sees it from the door. Drawn until it is painted, and never with anybody in it. */

import React from "@rbxts/react";
import { Rim } from "client/ui/family/enamel";
import { BRASS, EMBER, NIGHT, useSizes } from "client/ui/family/theme";
import { SHEETS } from "client/ui/pictures";

const WOOD = Color3.fromRGB(58, 30, 16);
const BOARDS = Color3.fromRGB(92, 50, 24);
const FELT = Color3.fromRGB(20, 104, 66);
const SHADE = Color3.fromRGB(24, 108, 62);
const WARM = Color3.fromRGB(255, 214, 132);
const LAMPS = [0.38, 0.52, 0.66];
const MIDDLE = new Vector2(0.5, 0.5);

function Box(props: {
	readonly x: number;
	readonly y: number;
	readonly wide: number;
	readonly tall: number;
	readonly color: Color3;
	readonly fade?: number;
	readonly round?: number;
	readonly layer?: number;
	readonly children?: React.ReactNode;
}) {
	return (
		<frame
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(props.x, props.y)}
			Size={UDim2.fromScale(props.wide, props.tall)}
			BackgroundColor3={props.color}
			BackgroundTransparency={props.fade ?? 0}
			BorderSizePixel={0}
			ZIndex={props.layer ?? 1}
		>
			{props.round !== undefined && <uicorner CornerRadius={new UDim(props.round, 0)} />}
			{props.children}
		</frame>
	);
}

export const HallPicture = React.memo(() => {
	const { compact } = useSizes();
	const corner = new UDim(0, compact ? 16 : 24);
	if (SHEETS.hall !== "")
		return (
			<imagelabel
				Size={UDim2.fromScale(1, 1)}
				BackgroundTransparency={1}
				Image={SHEETS.hall}
				ScaleType={Enum.ScaleType.Crop}
			>
				<uicorner CornerRadius={corner} />
			</imagelabel>
		);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={WOOD} BorderSizePixel={0}>
			<uicorner CornerRadius={corner} />
			<uigradient Rotation={90} Color={new ColorSequence(Color3.fromRGB(140, 140, 140), new Color3(1, 1, 1))} />
			<Box x={0.5} y={0.9} wide={0.97} tall={0.16} color={BOARDS} />
			<Box x={0.84} y={0.34} wide={0.2} tall={0.3} color={NIGHT}>
				<Rim radius={2} color={EMBER} thick={4} />
				{[0.2, 0.5, 0.78].map((at, index) => (
					<Box key={`Light${at}`} x={at} y={0.62 + (index % 2) * 0.14} wide={0.1} tall={0.1} color={BRASS} />
				))}
			</Box>
			{LAMPS.map((x) => (
				<React.Fragment key={`Lamp${x}`}>
					<Box x={x} y={0.1} wide={0.004} tall={0.24} color={BRASS} layer={2} />
					<Box x={x} y={0.46} wide={0.15} tall={0.42} color={WARM} fade={0.88} round={0.4} layer={2} />
					<Box x={x} y={0.25} wide={0.11} tall={0.1} color={SHADE} round={0.5} layer={3} />
					<Box x={x} y={0.295} wide={0.1} tall={0.022} color={WARM} round={0.5} layer={4} />
				</React.Fragment>
			))}
			<Box x={0.52} y={0.7} wide={0.56} tall={0.17} color={EMBER} round={0.16} layer={3}>
				<Rim radius={8} color={BRASS} />
			</Box>
			<Box x={0.52} y={0.68} wide={0.5} tall={0.11} color={FELT} round={0.1} layer={4} />
			{[0.28, 0.76].map((x) => (
				<Box key={`Leg${x}`} x={x} y={0.84} wide={0.035} tall={0.14} color={EMBER} layer={2} />
			))}
		</frame>
	);
});
