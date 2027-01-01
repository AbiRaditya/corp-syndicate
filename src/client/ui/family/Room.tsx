/** The back wall of the pool hall: the painted band, warm plaster under the lamps, and the boards at the bottom. Drawn once and never again. */

import React from "@rbxts/react";
import { BRASS, COURSES, GREEN, INK, OAK, PLASTER, RED } from "client/ui/family/theme";

const RAIL = Color3.fromRGB(116, 72, 41);
const GAP = Color3.fromRGB(33, 19, 12);
const BOARDS = 16;

interface ShadeProps {
	readonly turned: number;
	readonly fades: ReadonlyArray<readonly [number, number]>;
}

/** Where the lamps do not reach. */
function Dark({ turned, fades }: ShadeProps) {
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={INK} BorderSizePixel={0}>
			<uigradient
				Rotation={turned}
				Transparency={new NumberSequence(fades.map(([at, fade]) => new NumberSequenceKeypoint(at, fade)))}
			/>
		</frame>
	);
}

interface RoomProps {
	/** Pixels, as they are on this screen. */
	readonly band: number;
	readonly foot: number;
}

export const Room = React.memo(({ band, foot }: RoomProps) => {
	const boards = new Array<number>();
	for (let board = 1; board < BOARDS; board++) boards.push(board);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={PLASTER} BorderSizePixel={0} ClipsDescendants={true}>
			<Dark
				key="Sides"
				turned={0}
				fades={[
					[0, 0.25],
					[0.3, 0.85],
					[0.5, 0.95],
					[0.7, 0.85],
					[1, 0.25],
				]}
			/>
			<Dark
				key="Height"
				turned={90}
				fades={[
					[0, 0.3],
					[0.3, 0.9],
					[0.55, 0.85],
					[1, 0.35],
				]}
			/>
			<frame key="Band" Size={new UDim2(1, 0, 0, band)} BackgroundColor3={GREEN} BorderSizePixel={0} ZIndex={2}>
				<uishadow
					Color={new Color3(0, 0, 0)}
					Transparency={0.5}
					BlurRadius={new UDim(0, 16)}
					Offset={UDim2.fromOffset(0, 8)}
				/>
				<frame
					key="Gold"
					Position={new UDim2(0, 0, 1, 0)}
					Size={new UDim2(1, 0, 0, 2)}
					BackgroundColor3={BRASS}
					BorderSizePixel={0}
				/>
				<frame
					key="Red"
					Position={new UDim2(0, 0, 1, 2)}
					Size={new UDim2(1, 0, 0, COURSES - 2)}
					BackgroundColor3={RED}
					BorderSizePixel={0}
				/>
			</frame>
			<frame
				key="Boards"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, foot)}
				BackgroundColor3={OAK}
				BorderSizePixel={0}
				ZIndex={2}
			>
				{boards.map((board) => (
					<frame
						key={`Gap${board}`}
						Position={UDim2.fromScale(board / BOARDS, 0)}
						Size={new UDim2(0, 2, 1, 0)}
						BackgroundColor3={GAP}
						BorderSizePixel={0}
					/>
				))}
				<frame
					key="Rail"
					AnchorPoint={new Vector2(0, 1)}
					Size={new UDim2(1, 0, 0, 6)}
					BackgroundColor3={RAIL}
					BorderSizePixel={0}
					ZIndex={2}
				/>
			</frame>
		</frame>
	);
});
