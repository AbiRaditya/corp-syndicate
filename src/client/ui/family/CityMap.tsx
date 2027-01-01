/**
 * The city from above. Pins stand on it, and the way from the pool hall to the picked one is laid out dot by dot. What
 * a pin stands for is up to whoever shows the map.
 */

import React from "@rbxts/react";
import { Icon, Rim } from "client/ui/family/enamel";
import { BRASS, ENAMEL, HEADING, IGNITION, IVORY, MINT, NIGHT, PETROL, useSizes } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { inTurn, strike } from "client/ui/motion";
import { cellOf, LANDMARK_GRID, SHEETS } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { curbOf, dotsAlong, Landmark, LANDMARKS, PLACES, routeThrough, Spot } from "shared/ui/city";
import { nextAt, Pin, pinsToShow } from "shared/ui/pins";

const TweenService = game.GetService("TweenService");

const HOME: Landmark = "pool hall";
/** From one dot to the next, as a share of the picture, and the most there ever are. */
const APART = 0.021;
const MOST_DOTS = 96;
/** A city smaller than this only has room for the name of the picked place. */
const FITS_NAMES = 560;
/** Names closer together than this would lie on each other. */
const CROWDED = { x: 0.24, y: 0.085 };
/** How far a roof is over the middle of its picture, and what is left under the lowest street, as shares of the city. */
const ROOF = 0.125;
const STREET_ROOM = 0.055;
/** A window this much wider than it is tall shows the city from edge to edge, and a whole way through it. */
const WIDER = 1.5;

/** How wide a map may be that is this tall. Whatever stands beside it has the rest. */
export function mapWidth(tall: number): number {
	return math.floor(tall * WIDER);
}

const RIVER = Color3.fromRGB(28, 118, 138);
const STREET = Color3.fromRGB(104, 168, 138);
const BLOCK = Color3.fromRGB(9, 42, 48);
const LAND = Color3.fromRGB(14, 68, 66);
const MIDDLE = new Vector2(0.5, 0.5);

type Line = ReadonlyArray<readonly [x: number, y: number]>;
const WATER: Line = [
	[0.87, -0.02],
	[0.74, 0.12],
	[0.69, 0.22],
	[0.58, 0.31],
	[0.55, 0.42],
	[0.6, 0.5],
	[0.55, 0.6],
	[0.46, 0.68],
	[0.38, 0.79],
	[0.4, 0.9],
	[0.5, 1.02],
];
/** Streets nobody has to take, so that the city is more than one way. */
const STREETS: ReadonlyArray<Line> = [
	[
		[0, 0.04],
		[0.12, 0.05],
		[0.22, 0.09],
		[0.34, 0.03],
		[0.42, 0],
		[0.54, 0.05],
		[0.62, 0.11],
		[0.6, 0.2],
		[0.516, 0.263],
	],
	[
		[0.34, 0.03],
		[0.43, 0.11],
		[0.34, 0.17],
		[0.34, 0.22],
		[0.218, 0.281],
		[0.05, 0.23],
		[0.02, 0.17],
		[0.12, 0.11],
		[0.22, 0.09],
	],
	[
		[0.34, 0.22],
		[0.447, 0.249],
	],
	[
		[0, 0.33],
		[0.09, 0.34],
		[0.218, 0.281],
	],
	[
		[0.09, 0.34],
		[0.13, 0.43],
		[0.286, 0.448],
	],
	[
		[0, 0.48],
		[0.1, 0.53],
		[0.156, 0.51],
	],
	[
		[0.1, 0.53],
		[0.14, 0.58],
		[0.207, 0.612],
	],
	[
		[0, 0.62],
		[0.14, 0.58],
	],
	[
		[0, 0.66],
		[0.1, 0.645],
		[0.222, 0.684],
	],
	[
		[0.867, 0.288],
		[1, 0.288],
	],
	[
		[0.703, 0.391],
		[0.75, 0.48],
		[0.89, 0.527],
		[1, 0.49],
	],
	[
		[0.75, 0.48],
		[0.67, 0.51],
		[0.61, 0.62],
		[0.644, 0.648],
	],
	[
		[0.692, 0.703],
		[0.8, 0.68],
		[0.86, 0.63],
		[1, 0.6],
	],
	[
		[0.75, 0.841],
		[0.9, 0.9],
		[1, 0.97],
	],
	[
		[0.488, 0.827],
		[0.56, 0.93],
		[0.7, 0.95],
	],
	[
		[0, 0.81],
		[0.14, 0.84],
		[0.3, 0.81],
		[0.297, 0.675],
	],
	[
		[0.14, 0.84],
		[0.06, 0.93],
		[0, 0.95],
	],
];
/** Ordinary houses: x, y and how wide. */
const HOUSES: ReadonlyArray<readonly [number, number, number]> = [
	...([
		[0.06, 0.1, 0.07],
		[0.27, 0.03, 0.07],
		[0.48, 0.07, 0.09],
		[0.66, 0.06, 0.09],
		[0.36, 0.1, 0.08],
	] as const),
	...([
		[0.03, 0.28, 0.06],
		[0.12, 0.29, 0.06],
		[0.32, 0.31, 0.1],
		[0.44, 0.31, 0.07],
		[0.17, 0.37, 0.08],
	] as const),
	...([
		[0.25, 0.39, 0.08],
		[0.03, 0.4, 0.07],
		[0.66, 0.33, 0.09],
		[0.81, 0.36, 0.07],
		[0.7, 0.46, 0.06],
	] as const),
	...([
		[0.37, 0.46, 0.08],
		[0.24, 0.54, 0.1],
		[0.33, 0.62, 0.08],
		[0.16, 0.63, 0.06],
		[0.74, 0.55, 0.08],
	] as const),
	...([
		[0.68, 0.6, 0.06],
		[0.95, 0.56, 0.08],
		[0.87, 0.59, 0.07],
		[0.58, 0.64, 0.05],
		[0.77, 0.64, 0.08],
	] as const),
	...([
		[0.97, 0.66, 0.06],
		[0.62, 0.74, 0.07],
		[0.53, 0.78, 0.09],
		[0.65, 0.87, 0.1],
		[0.04, 0.88, 0.07],
	] as const),
];
/** The nine places everybody knows, drawn larger. */
const LARGE = 0.15;

/** A stroke that never changes, as wide as a share of the picture. */
function Stroke({ line, wide, color, layer }: { line: Line; wide: number; color: Color3; layer: number }) {
	const ref = React.useRef<Path2D>();
	React.useEffect(() => {
		ref.current?.SetControlPoints(line.map(([x, y]) => new Path2DControlPoint(UDim2.fromScale(x, y))));
	}, []);
	return <path2d ref={ref} Color3={color} Thickness={wide} ZIndex={layer} />;
}

function House({ x, y, wide, large = false }: { x: number; y: number; wide: number; large?: boolean }) {
	return (
		<frame
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromScale(wide, wide * (large ? 0.56 : 0.62))}
			BackgroundColor3={BLOCK}
			BorderSizePixel={0}
			ZIndex={3}
		>
			<frame
				key="Roof"
				Size={UDim2.fromScale(1, 0.34)}
				BackgroundColor3={BLOCK.Lerp(ENAMEL, 0.55)}
				BorderSizePixel={0}
				ZIndex={3}
			/>
			{(large ? [0.14, 0.34, 0.54, 0.74] : [0.2, 0.56]).map((at) => (
				<frame
					key={`Window${at}`}
					Position={UDim2.fromScale(at, 0.54)}
					Size={UDim2.fromScale(0.12, 0.2)}
					BackgroundColor3={BRASS}
					BackgroundTransparency={large ? 0.15 : 0.4}
					BorderSizePixel={0}
					ZIndex={3}
				/>
			))}
		</frame>
	);
}

/** The ground everything stands on: painted, or drawn from streets, water and roofs. It never changes. */
const Ground = React.memo(({ side }: { readonly side: number }) => {
	if (SHEETS.map !== "")
		return <imagelabel Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} Image={SHEETS.map} />;
	const ways = LANDMARKS.filter((each) => each !== HOME).map((each) =>
		routeThrough([HOME, each]).map(({ x, y }) => [x, y] as const),
	);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={LAND} BorderSizePixel={0}>
			<Stroke key="Water" line={WATER} wide={side * 0.1} color={RIVER} layer={1} />
			{[...STREETS, ...ways].map((line, index) => (
				<Stroke key={`Street${index}`} line={line} wide={side * 0.011} color={STREET} layer={2} />
			))}
			{HOUSES.map(([x, y, wide], index) => (
				<House key={`House${index}`} x={x} y={y} wide={wide} />
			))}
			{LANDMARKS.map((place) => (
				<House key={place} x={PLACES[place].art.x} y={PLACES[place].art.y} wide={LARGE} large={true} />
			))}
		</frame>
	);
});

/** The way, from a pool of dots that is made once. */
function Route({ stops, side }: { readonly stops: ReadonlyArray<Landmark>; readonly side: number }) {
	const holder = React.useRef<Frame>();
	const key = stops.join(">");
	React.useEffect(() => {
		const dots = holder.current?.GetChildren() as Array<Frame> | undefined;
		if (dots === undefined) return;
		const spots = dotsAlong(routeThrough(stops), APART);
		for (const dot of dots) dot.Visible = false;
		if (spots.size() < 2) return;
		playTune("brush");
		return inTurn(math.min(spots.size(), dots.size()), (index) => {
			const { x, y } = spots[index];
			dots[index].Position = UDim2.fromScale(x, y);
			dots[index].Visible = true;
		});
	}, [key]);
	const size = math.max(5, math.floor(side * 0.0115));
	const pool = new Array<number>();
	for (let index = 0; index < MOST_DOTS; index++) pool.push(index);
	return (
		<frame ref={holder} Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={4}>
			{pool.map((index) => (
				<frame
					key={`Dot${index}`}
					AnchorPoint={MIDDLE}
					Size={UDim2.fromOffset(size, size)}
					BackgroundColor3={IGNITION.Lerp(BRASS, 0.25)}
					BorderSizePixel={0}
					Visible={false}
					ZIndex={4}
				>
					<uicorner CornerRadius={new UDim(0.5, 0)} />
				</frame>
			))}
		</frame>
	);
}

interface MarkerProps {
	readonly pin: Pin;
	readonly picked: boolean;
	/** Without its name, where that would lie on another one. */
	readonly bare: boolean;
	readonly onPress: () => void;
}

/** A pin on the curb, and its name over it. Much larger to tap than it looks. */
function Marker({ pin, picked, bare, onPress }: MarkerProps) {
	const { compact, tap } = useSizes();
	const sign = React.useRef<TextLabel>();
	const { x, y } = curbOf(pin.place);
	const locked = pin.locked !== undefined;
	// Never across the building itself.
	const under = PLACES[pin.place].art.y < y;
	const size = compact ? (picked ? 15 : 13) : picked ? 20 : 16;
	const dot = picked ? 20 : 14;
	// Names at the right edge grow to the left.
	const lean = math.clamp(x, 0.16, 0.84);
	React.useEffect(() => {
		if (picked && sign.current !== undefined) strike(sign.current, 1.25);
	}, [picked]);
	return (
		<textbutton
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			ZIndex={picked ? 8 : 6}
			Event={{ Activated: onPress }}
		>
			<frame
				key="Pin"
				AnchorPoint={MIDDLE}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromOffset(dot, dot)}
				BackgroundColor3={picked ? IVORY : NIGHT}
				BorderSizePixel={0}
				ZIndex={7}
			>
				<Rim color={picked ? BRASS : IVORY} thick={picked ? 4 : 2.5} />
				{bare && locked && (
					<Icon name="lock" size={9} anchor={MIDDLE} position={UDim2.fromScale(0.5, 0.5)} behind={NIGHT} />
				)}
			</frame>
			{!bare && (
				<textlabel
					key="Name"
					ref={sign}
					AnchorPoint={new Vector2(lean, under ? 0 : 1)}
					Position={new UDim2(0.5, 0, 0.5, (dot / 2 + 7) * (under ? 1 : -1))}
					Size={UDim2.fromOffset(0, size + 12)}
					AutomaticSize={Enum.AutomaticSize.X}
					BackgroundColor3={NIGHT}
					BorderSizePixel={0}
					FontFace={HEADING}
					Text={capitals(pin.title)}
					TextColor3={IVORY}
					TextSize={size}
					ZIndex={7}
				>
					<uipadding
						PaddingLeft={new UDim(0, locked ? size + 15 : 9)}
						PaddingRight={new UDim(0, 9)}
						PaddingTop={new UDim(0, 2)}
					/>
					<Rim radius={6} color={picked ? BRASS : IVORY} thick={picked ? 2 : 1.5} />
					{locked && (
						<Icon
							name="lock"
							size={size}
							behind={NIGHT}
							anchor={new Vector2(1, 0.5)}
							position={new UDim2(0, -6, 0.5, -1)}
						/>
					)}
				</textlabel>
			)}
		</textbutton>
	);
}

/** Where every way begins. */
function Garage() {
	const { compact } = useSizes();
	const { x, y } = curbOf(HOME);
	const size = compact ? 32 : 48;
	return (
		<frame
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(size, size)}
			BackgroundColor3={MINT}
			BorderSizePixel={0}
			ZIndex={6}
		>
			<Rim color={PETROL} thick={3} />
			<Icon
				name="house"
				size={math.floor(size * 0.62)}
				color={PETROL}
				behind={MINT}
				anchor={MIDDLE}
				position={UDim2.fromScale(0.5, 0.47)}
			/>
		</frame>
	);
}

/** The picked place with its lights on. */
function Lit({ place }: { readonly place: Landmark }) {
	const { art } = PLACES[place];
	const { offset, size } = cellOf(LANDMARKS.indexOf(place), LANDMARK_GRID);
	return SHEETS.landmarks !== "" ? (
		<imagelabel
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(art.x, art.y)}
			Size={UDim2.fromScale(0.29, 0.29)}
			BackgroundTransparency={1}
			Image={SHEETS.landmarks}
			ImageRectOffset={offset}
			ImageRectSize={size}
			ZIndex={5}
		/>
	) : (
		<frame
			AnchorPoint={MIDDLE}
			Position={UDim2.fromScale(art.x, art.y)}
			Size={UDim2.fromScale(LARGE, LARGE * 0.56)}
			BackgroundColor3={BRASS}
			BackgroundTransparency={0.35}
			BorderSizePixel={0}
			ZIndex={5}
		>
			<Rim radius={4} color={IVORY} thick={2} />
		</frame>
	);
}

interface CityMapProps {
	readonly pins: ReadonlyArray<Pin>;
	readonly picked: string | undefined;
	/** Where the way goes, one after the other. To the picked pin when left out. */
	readonly stops?: ReadonlyArray<Landmark>;
	readonly onPick: (id: string) => void;
}

const GLIDES = new TweenInfo(0.35, Enum.EasingStyle.Quart, Enum.EasingDirection.Out);

export function CityMap({ pins, picked, stops, onPick }: CityMapProps) {
	const { zoom } = useSizes();
	const scroller = React.useRef<ScrollingFrame>();
	const [room, setRoom] = React.useState(Vector2.zero);
	const chosen = pins.find((each) => each.id === picked);
	const way = stops ?? (chosen !== undefined ? [HOME, chosen.place] : []);
	const shown = pinsToShow(pins, picked);
	const key = way.join(">");
	// From the roof of the highest place to the street in front of the lowest one: all of that has to be seen at once.
	const spots = way.size() > 0 ? way : [HOME];
	const top = math.max(0, math.min(...spots.map((each) => math.min(PLACES[each].art.y - ROOF, curbOf(each).y))));
	const bottom = math.min(1, math.max(...spots.map((each) => curbOf(each).y)) + STREET_ROOM);
	const side = math.floor(math.min(room.X, room.Y / (bottom - top)));
	const tall = math.min(room.Y, side);
	React.useEffect(() => {
		const frame = scroller.current;
		if (frame === undefined || side === 0) return;
		const to = math.clamp(((top + bottom) / 2) * side - tall / 2, 0, side - tall);
		TweenService.Create(frame, GLIDES, { CanvasPosition: new Vector2(0, to * zoom) }).Play();
	}, [key, side, tall]);
	const near = (a: Spot, b: Spot) => math.abs(a.x - b.x) < CROWDED.x && math.abs(a.y - b.y) < CROWDED.y;
	const named = new Array<Pin>();
	// The picked one always keeps its name, then whatever is open.
	const first = (pin: Pin) => (pin.id === picked ? 0 : pin.locked === undefined ? 1 : 2);
	for (const pin of [...shown].sort((a, b) => first(a) < first(b))) {
		const here = curbOf(pin.place);
		const free = !named.some((other) => near(here, curbOf(other.place)));
		// On a small map even two names are one too many.
		if (pin.id === picked || (free && side > FITS_NAMES)) named.push(pin);
	}
	return (
		<frame
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			Change={{ AbsoluteSize: (frame) => setRoom(frame.AbsoluteSize.div(zoom)) }}
		>
			<scrollingframe
				ref={scroller}
				AnchorPoint={MIDDLE}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromOffset(side, tall)}
				BackgroundColor3={LAND}
				BorderSizePixel={0}
				ScrollBarThickness={0}
				ScrollingDirection={Enum.ScrollingDirection.Y}
				CanvasSize={UDim2.fromOffset(0, side)}
			>
				{side > 0 && (
					<frame Size={UDim2.fromOffset(side, side)} BackgroundTransparency={1}>
						<Ground key="Ground" side={side} />
						{chosen !== undefined && <Lit key={`Lit ${chosen.place}`} place={chosen.place} />}
						<Route key="Route" stops={way} side={side} />
						<Garage key="Garage" />
						{shown.map((pin) => (
							<Marker
								key={pin.place}
								pin={pin}
								picked={pin.id === picked}
								bare={!named.includes(pin)}
								onPress={() => {
									const to = nextAt(pins, pin.place, picked);
									if (to === undefined) return;
									playTune("click");
									onPick(to.id);
								}}
							/>
						))}
					</frame>
				)}
			</scrollingframe>
			<frame
				key="Edge"
				AnchorPoint={MIDDLE}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromOffset(side, tall)}
				BackgroundTransparency={1}
				ZIndex={9}
			>
				<Rim radius={4} color={BRASS} thick={2} />
			</frame>
		</frame>
	);
}
