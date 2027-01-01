/** Behind every page: the city at night, far off and out of the way. Drawn once and never again. */

import React from "@rbxts/react";
import { BRASS, ENAMEL, NIGHT, PETROL } from "client/ui/family/theme";
import { SHEETS } from "client/ui/pictures";

/** Roofs along the bottom: where, how wide and how high, as shares of the picture. */
const ROOFS: ReadonlyArray<readonly [x: number, wide: number, tall: number]> = [
	...([
		[0, 0.07, 0.3],
		[0.06, 0.05, 0.42],
		[0.1, 0.09, 0.24],
		[0.18, 0.02, 0.5],
		[0.21, 0.08, 0.3],
	] as const),
	...([
		[0.28, 0.1, 0.2],
		[0.39, 0.03, 0.44],
		[0.41, 0.11, 0.26],
		[0.51, 0.08, 0.34],
		[0.58, 0.1, 0.22],
	] as const),
	...([
		[0.67, 0.02, 0.54],
		[0.7, 0.02, 0.5],
		[0.69, 0.1, 0.3],
		[0.78, 0.09, 0.4],
		[0.86, 0.14, 0.27],
	] as const),
];
const WINDOW = { wide: 5, tall: 7 };

export const Night = React.memo(() => (
	<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={PETROL} BorderSizePixel={0} ClipsDescendants={true}>
		<frame key="Glow" Size={UDim2.fromScale(1, 1)} BackgroundColor3={ENAMEL} BorderSizePixel={0}>
			<uigradient
				Rotation={90}
				Transparency={
					new NumberSequence([
						new NumberSequenceKeypoint(0, 1),
						new NumberSequenceKeypoint(0.55, 0.8),
						new NumberSequenceKeypoint(1, 0.35),
					])
				}
			/>
		</frame>
		{SHEETS.skyline !== "" ? (
			<imagelabel
				key="Skyline"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={UDim2.fromScale(1, 0.4)}
				BackgroundTransparency={1}
				Image={SHEETS.skyline}
				ScaleType={Enum.ScaleType.Crop}
				ZIndex={2}
			/>
		) : (
			ROOFS.map(([x, wide, tall], index) => (
				<frame
					key={`Roof${index}`}
					AnchorPoint={new Vector2(0, 1)}
					Position={UDim2.fromScale(x, 1)}
					Size={UDim2.fromScale(wide, tall)}
					BackgroundColor3={index % 2 === 0 ? NIGHT : PETROL}
					BorderSizePixel={0}
					ZIndex={2}
				>
					{wide > 0.04 && (
						<frame
							Position={UDim2.fromScale(0.24 + (index % 3) * 0.2, 0.16)}
							Size={UDim2.fromOffset(WINDOW.wide, WINDOW.tall)}
							BackgroundColor3={BRASS}
							BackgroundTransparency={0.25}
							BorderSizePixel={0}
						/>
					)}
				</frame>
			))
		)}
	</frame>
));
