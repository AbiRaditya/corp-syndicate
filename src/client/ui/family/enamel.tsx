/** The shapes every page is built from: double rims, fins, plaques in front of half a sun, flat signs and round ticks. */

import React from "@rbxts/react";
import { BRASS, HEADING, IGNITION, INSET, IVORY, NIGHT, PETROL, RIM, useSizes, WEIGHT } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { arrive } from "client/ui/motion";
import { playTune } from "client/ui/tunes";
import { AnyIcon, cellOf, DRAWN, ICON_GRID, IconName, ICONS, Piece, SHEETS } from "client/ui/pictures";

const ROUND = new UDim(0.5, 0);

interface RimProps {
	/** Pixels. As round as it can be when left out. */
	readonly radius?: number;
	readonly color?: Color3;
	/** The thin line inside the strong one. */
	readonly double?: boolean;
	readonly thick?: number;
}

/** A line in metal around whatever it is put in. */
export function Rim({ radius, color = BRASS, double = false, thick = RIM }: RimProps) {
	const corner = radius !== undefined ? new UDim(0, radius) : ROUND;
	const within = radius !== undefined ? new UDim(0, math.max(2, radius - INSET)) : ROUND;
	return (
		<React.Fragment>
			<uicorner CornerRadius={corner} />
			<uistroke Color={color} Thickness={thick} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
			{double && (
				<frame
					key="Inner"
					Position={UDim2.fromOffset(INSET, INSET)}
					Size={new UDim2(1, -INSET * 2, 1, -INSET * 2)}
					BackgroundTransparency={1}
				>
					<uicorner CornerRadius={within} />
					<uistroke Color={IVORY} Thickness={1} Transparency={0.35} />
				</frame>
			)}
		</React.Fragment>
	);
}

const FINS: ReadonlyArray<number> = [1, 0.76, 0.5];
/** How thick one of them is. */
const FIN = 3;

interface FinsProps {
	readonly side: "left" | "right";
	readonly long: number;
	readonly color?: Color3;
	readonly order?: number;
	/** Between two of them. */
	readonly apart?: number;
}

/** Three short lines beside an instrument, longest at the top. */
export function Fins({ side, long, color = BRASS, order, apart = 7 }: FinsProps) {
	// The large ones are cut from thicker metal.
	const thick = long >= 40 ? FIN + 1 : FIN;
	const left = side === "left";
	return (
		<frame LayoutOrder={order} Size={UDim2.fromOffset(long, apart * 2 + thick)} BackgroundTransparency={1}>
			{FINS.map((share, index) => (
				<frame
					key={`Fin${index}`}
					AnchorPoint={new Vector2(left ? 1 : 0, 0)}
					Position={new UDim2(left ? 1 : 0, 0, 0, index * apart)}
					Size={new UDim2(share, 0, 0, thick)}
					BackgroundColor3={color}
					BorderSizePixel={0}
				/>
			))}
		</frame>
	);
}

interface PlaqueProps {
	readonly text: string;
	readonly size?: number;
	readonly order?: number;
	/** Half a sun behind it, for the one title of a page or a panel. */
	readonly sun?: boolean;
	readonly width?: UDim;
	/** How long its fins are, where there is little room. */
	readonly fin?: number;
}

/** The sun behind a plaque, as a share of its height. */
const SUN = 1.52;

function boxHeight(letters: number): number {
	return math.floor(letters * 1.62);
}

/** Put into a label with sign letters, this makes them as heavy as painted ones. */
export function Weight({ size, color = IVORY }: { readonly size: number; readonly color?: Color3 }) {
	return <uistroke Color={color} Thickness={size * WEIGHT} LineJoinMode={Enum.LineJoinMode.Miter} />;
}

/** How tall the line of a plaque is, sun and all, for whoever places one. */
export function plaqueHeight(letters: number): number {
	return math.ceil(boxHeight(letters) * SUN) + 3;
}

/** A station name in its frame, with fins on both sides and the sun behind it. */
export function Plaque({ text, size, order, sun = true, width = new UDim(1, 0), fin }: PlaqueProps) {
	const { compact, heading } = useSizes();
	const tall = size ?? heading;
	const box = boxHeight(tall);
	const disc = math.floor(box * SUN);
	return (
		<frame LayoutOrder={order} Size={new UDim2(width, new UDim(0, plaqueHeight(tall)))} BackgroundTransparency={1}>
			{sun && (
				<frame
					key="Sun"
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromScale(0.5, 0.5)}
					Size={UDim2.fromOffset(disc, disc)}
					BackgroundColor3={IGNITION}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={ROUND} />
					<uistroke Color={BRASS} Thickness={1.5} />
				</frame>
			)}
			<frame key="Row" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={2}>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					HorizontalAlignment={Enum.HorizontalAlignment.Center}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, 7)}
				/>
				<Fins key="Left" side="left" long={fin ?? (compact ? 22 : 40)} order={1} />
				<textlabel
					key="Name"
					LayoutOrder={2}
					Size={UDim2.fromOffset(0, box)}
					AutomaticSize={Enum.AutomaticSize.X}
					BackgroundColor3={PETROL}
					BorderSizePixel={0}
					FontFace={HEADING}
					Text={capitals(text)}
					TextColor3={IVORY}
					TextSize={tall}
				>
					<uipadding
						PaddingLeft={new UDim(0, math.floor(tall * 0.6))}
						PaddingRight={new UDim(0, math.floor(tall * 0.6))}
						PaddingTop={new UDim(0, math.floor(tall * 0.16))}
					/>
					<uicorner CornerRadius={new UDim(0, 8)} />
					<uistroke Color={IVORY} Thickness={2} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
					<Weight size={tall} />
				</textlabel>
				<Fins key="Right" side="right" long={fin ?? (compact ? 22 : 40)} order={3} />
			</frame>
		</frame>
	);
}

interface PanelProps {
	readonly children?: React.ReactNode;
	readonly position?: UDim2;
	readonly size?: UDim2;
	readonly radius?: number;
	/** Slides into place when it first shows. Its size stays, or everything in it would be laid out again every frame. */
	readonly opens?: boolean;
	readonly layer?: number;
}

/** A piece of the desk with a double rim. Everything on a page lies in one of these. */
export function Panel({ children, position, size, radius, opens = false, layer }: PanelProps) {
	const { compact } = useSizes();
	const ref = React.useRef<Frame>();
	React.useEffect(() => {
		if (opens && ref.current !== undefined) arrive(ref.current);
	}, []);
	return (
		<frame
			ref={ref}
			Position={position}
			Size={size ?? UDim2.fromScale(1, 1)}
			BackgroundColor3={PETROL}
			BorderSizePixel={0}
			ZIndex={layer}
		>
			<Rim radius={radius ?? (compact ? 18 : 28)} double={true} />
			{children}
		</frame>
	);
}

interface IconProps {
	readonly name: AnyIcon;
	readonly size: number;
	readonly color?: Color3;
	/** What it is drawn on. */
	readonly behind?: Color3;
	readonly order?: number;
	readonly position?: UDim2;
	readonly anchor?: Vector2;
}

interface ShapeProps {
	readonly piece: Piece;
	readonly unit: number;
	readonly color: Color3;
	readonly behind: Color3;
}

function Shape({ piece, unit, color, behind }: ShapeProps) {
	const { at, round, turn = 0, line, cut } = piece;
	const [x, y, wide, tall] = at;
	const edge = line !== undefined ? line * unit : 0;
	const corner = (radius: number) => new UDim(0, math.max(0, radius * unit - edge));
	return (
		<frame
			Position={UDim2.fromOffset(x * unit + edge, y * unit + edge)}
			Size={UDim2.fromOffset(wide * unit - edge * 2, tall * unit - edge * 2)}
			Rotation={turn}
			BackgroundColor3={cut === true ? behind : color}
			BackgroundTransparency={line !== undefined ? 1 : 0}
			BorderSizePixel={0}
		>
			{round !== undefined && (
				<uicorner
					TopLeftRadius={corner(round[0])}
					TopRightRadius={corner(round[0])}
					BottomLeftRadius={corner(round[1])}
					BottomRightRadius={corner(round[1])}
				/>
			)}
			{line !== undefined && (
				<uistroke
					Color={color}
					Thickness={edge}
					LineJoinMode={round !== undefined ? Enum.LineJoinMode.Round : Enum.LineJoinMode.Miter}
				/>
			)}
		</frame>
	);
}

/** The painted crate has too many boards to be read smaller than this. */
export const PLAIN_UNDER = 40;

/** A flat sign: painted once there is a sheet, and drawn from a few shapes until then. */
export function Icon({ name, size, color = IVORY, behind = PETROL, order, position, anchor }: IconProps) {
	const index = ICONS.indexOf(name as IconName);
	const cell = cellOf(index, ICON_GRID);
	return (
		<frame
			LayoutOrder={order}
			AnchorPoint={anchor}
			Position={position}
			Size={UDim2.fromOffset(size, size)}
			BackgroundTransparency={1}
		>
			{SHEETS.icons !== "" && index >= 0 && !(name === "crate" && size < PLAIN_UNDER) ? (
				<imagelabel
					key="Painted"
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					Image={SHEETS.icons}
					ImageRectOffset={cell.offset}
					ImageRectSize={cell.size}
					ImageColor3={color}
				/>
			) : (
				DRAWN[name].map((piece, index) => (
					<Shape key={`Piece${index}`} piece={piece} unit={size / 24} color={color} behind={behind} />
				))
			)}
		</frame>
	);
}

interface TickProps {
	readonly size: number;
	readonly position?: UDim2;
}

/** The round tick on whatever is chosen, on its lower right edge. */
export function Tick({ size, position = UDim2.fromScale(0.86, 0.86) }: TickProps) {
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={position}
			Size={UDim2.fromOffset(size, size)}
			BackgroundColor3={NIGHT}
			BorderSizePixel={0}
			ZIndex={6}
		>
			<Rim />
			<Icon
				name="tick"
				size={math.floor(size * 0.58)}
				color={BRASS}
				behind={NIGHT}
				anchor={new Vector2(0.5, 0.5)}
				position={UDim2.fromScale(0.5, 0.5)}
			/>
		</frame>
	);
}

interface ChevronProps {
	readonly way: 1 | -1;
	readonly onPress: () => void;
	readonly order?: number;
	readonly position?: UDim2;
	readonly anchor?: Vector2;
}

/** One further, or one back. */
export function Chevron({ way, onPress, order, position, anchor }: ChevronProps) {
	const { tap } = useSizes();
	return (
		<textbutton
			LayoutOrder={order}
			AnchorPoint={anchor}
			Position={position}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("click");
					onPress();
				},
			}}
		>
			{[1, -1].map((half) => (
				<frame
					key={`Stroke${half}`}
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={new UDim2(0.5, 0, 0.5, half * 5)}
					Size={UDim2.fromOffset(17, 4)}
					Rotation={-45 * half * way}
					BackgroundColor3={IVORY}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0, 2)} />
				</frame>
			))}
		</textbutton>
	);
}

/** A thin line between two stations. */
export function Divider({ order, tall = 0.44 }: { readonly order?: number; readonly tall?: number }) {
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(0, 1, tall, 0)}
			BackgroundColor3={IVORY}
			BackgroundTransparency={0.45}
			BorderSizePixel={0}
		/>
	);
}
