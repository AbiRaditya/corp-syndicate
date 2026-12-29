/** The back room behind every page: dark walls, blinds, and a few lamps. Drawn once and never again. */

import React from "@rbxts/react";
import { BRASS, INK, PINE } from "client/ui/family/theme";

const WOOD = Color3.fromRGB(58, 32, 24);
const FELT = Color3.fromRGB(38, 92, 68);
const DUSK = Color3.fromRGB(196, 122, 70);

interface BoxProps {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
	readonly color: Color3;
	readonly fade?: number;
	readonly radius?: number;
	readonly layer?: number;
	readonly children?: React.ReactNode;
}

/** Placed by shares of the picture, so it fits any screen. */
export function Box({ x, y, width, height, color, fade = 0, radius, layer, children }: BoxProps) {
	return (
		<frame
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromScale(width, height)}
			BackgroundColor3={color}
			BackgroundTransparency={fade}
			BorderSizePixel={0}
			ZIndex={layer}
		>
			{radius !== undefined && <uicorner CornerRadius={new UDim(radius, 0)} />}
			{children}
		</frame>
	);
}

/** Late light through half-closed blinds. */
export function Blinds({ x, y, width, height }: Pick<BoxProps, "x" | "y" | "width" | "height">) {
	const slats = [0, 1, 2, 3, 4, 5, 6, 7, 8];
	return (
		<Box x={x} y={y} width={width} height={height} color={DUSK}>
			<uigradient
				Rotation={90}
				Color={new ColorSequence(Color3.fromRGB(150, 120, 140), Color3.fromRGB(255, 190, 120))}
			/>
			{slats.map((slat) => (
				<Box
					key={`Slat${slat}`}
					x={0}
					y={slat / 9}
					width={1}
					height={0.066}
					color={Color3.fromRGB(104, 62, 34)}
				/>
			))}
			<uistroke Color={WOOD} Thickness={4} />
		</Box>
	);
}

/** A green shade on a brass chain. */
export function Lamp({ x, y, size }: { readonly x: number; readonly y: number; readonly size: number }) {
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(x, 0)}
			Size={UDim2.fromScale(size, 1)}
			BackgroundTransparency={1}
		>
			<Box x={0.49} y={0} width={0.02} height={y} color={Color3.fromRGB(150, 108, 52)} />
			<Box x={0.36} y={y} width={0.28} height={0.03} color={BRASS} radius={0.5} />
			<Box x={0} y={y + 0.018} width={1} height={0.055} color={FELT} radius={0.5}>
				<uigradient
					Rotation={90}
					Color={new ColorSequence(Color3.fromRGB(150, 210, 180), Color3.fromRGB(120, 160, 140))}
				/>
			</Box>
			<Box x={0.08} y={y + 0.056} width={0.84} height={0.02} color={Color3.fromRGB(255, 232, 170)} radius={0.5} />
		</frame>
	);
}

/** The wall, the wainscot and the shadows, quiet enough to read on. `lit` leaves the right side bright. */
export const Room = React.memo(({ lit = false }: { readonly lit?: boolean }) => (
	<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={INK} BorderSizePixel={0} ClipsDescendants={true} ZIndex={0}>
		<Box x={0} y={0} width={1} height={1} color={Color3.fromRGB(70, 40, 32)}>
			<uigradient Rotation={90} Color={new ColorSequence(Color3.fromRGB(150, 150, 150), new Color3(1, 1, 1))} />
		</Box>
		{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((panel) => (
			<Box
				key={`Panel${panel}`}
				x={panel / 12}
				y={0}
				width={0.003}
				height={1}
				color={Color3.fromRGB(34, 20, 18)}
			/>
		))}
		<Blinds key="Left" x={0.36} y={0.06} width={0.13} height={0.34} />
		<Blinds key="Right" x={0.86} y={0.06} width={0.13} height={0.34} />
		<Box key="Rail" x={0} y={0.56} width={1} height={0.012} color={Color3.fromRGB(120, 78, 40)} />
		<Box key="Wainscot" x={0} y={0.572} width={1} height={0.43} color={WOOD} />
		<frame key="Shadow" Size={UDim2.fromScale(1, 1)} BackgroundColor3={INK} BorderSizePixel={0} ZIndex={3}>
			<uigradient
				Transparency={
					lit
						? new NumberSequence([
								new NumberSequenceKeypoint(0, 0),
								new NumberSequenceKeypoint(0.36, 0.06),
								new NumberSequenceKeypoint(0.56, 0.75),
								new NumberSequenceKeypoint(1, 0.8),
							])
						: new NumberSequence(0.07, 0.13)
				}
			/>
		</frame>
		<frame key="Floor" Size={UDim2.fromScale(1, 1)} BackgroundColor3={INK} BorderSizePixel={0} ZIndex={4}>
			<uigradient
				Rotation={90}
				Transparency={
					new NumberSequence([
						new NumberSequenceKeypoint(0, 0.35),
						new NumberSequenceKeypoint(0.22, 0.9),
						new NumberSequenceKeypoint(0.75, 0.9),
						new NumberSequenceKeypoint(1, 0.1),
					])
				}
			/>
		</frame>
		<Box key="Tint" x={0} y={0} width={1} height={1} color={PINE} fade={0.72} layer={2} />
	</frame>
));
