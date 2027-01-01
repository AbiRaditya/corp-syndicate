/** People: in a round window, always cropped the same way so they are easy to know again, or whole on a small stage. */

import React from "@rbxts/react";
import { Chevron, Icon, Rim, Tick, Weight } from "client/ui/family/enamel";
import { Placed } from "client/ui/family/kit";
import {
	ALERT,
	ASH,
	backdropOf,
	BRASS,
	DIM,
	GAUGE,
	HEADING,
	IVORY,
	NIGHT,
	PETROL,
	STRONG,
	useSizes,
} from "client/ui/family/theme";
import { focus, glow, LAMP, Pictured, pose } from "client/ui/likeness";
import { capitals, signWidth } from "client/ui/letters";
import { playTune } from "client/ui/tunes";
import { SHEETS } from "client/ui/pictures";
import { initials } from "shared/family/familyText";
import { Candidate, Recruit } from "shared/family/familyTypes";
import { dressOf } from "shared/family/people/looks";
import { PARTS } from "shared/family/wardrobe/outfit";

export type { Pictured } from "client/ui/likeness";

export function picture(
	who: Pick<Candidate, "complexion" | "face" | "wardrobe" | "story"> & Pick<Recruit, "history">,
): Pictured {
	return dressOf(who, "strip");
}

const GREY = Color3.fromRGB(150, 158, 158);
const WHITE = new Color3(1, 1, 1);
const ROUND = new UDim(0.5, 0);

interface LikenessProps {
	readonly person: Pictured;
	/** Head and shoulders, or all of them. */
	readonly whole?: boolean;
	/** Degrees they have been turned. */
	readonly turn?: number;
	readonly zoom?: number;
	/** What the middle of the picture is, in studs over the ground. */
	readonly high?: number;
	readonly grey?: boolean;
	/** In a round window, which cuts the picture itself. */
	readonly behind?: Color3;
	/** Nothing but their outline in this light. */
	readonly glows?: Color3;
}

/** Somebody's likeness, drawn from what they wear. */
export function Likeness({
	person,
	whole = false,
	turn = 0,
	zoom = 1,
	high,
	grey = false,
	behind,
	glows,
}: LikenessProps) {
	const ref = React.useRef<ViewportFrame>();
	const { complexion, face, outfit, marks = 0, story } = person;
	const key = PARTS.map((part) => outfit[part]).join(",");
	React.useEffect(() => {
		const figure = ref.current !== undefined ? pose(ref.current, person, whole) : undefined;
		if (figure !== undefined && glows !== undefined) glow(figure, glows);
		return () => figure?.Destroy();
	}, [key, complexion, face, whole, marks, story]);
	React.useEffect(() => {
		if (ref.current !== undefined) focus(ref.current, whole, turn, zoom, high);
	}, [turn, zoom, whole, high]);
	return (
		<viewportframe
			ref={ref}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={behind !== undefined ? 0 : 1}
			BackgroundColor3={behind}
			BorderSizePixel={0}
			{...LAMP}
			ImageColor3={grey ? GREY : WHITE}
		>
			{behind !== undefined && <uicorner CornerRadius={ROUND} />}
		</viewportframe>
	);
}

interface FaceProps extends Placed {
	readonly name: string;
	readonly look: number;
	readonly size: number;
	/** Drained of colour, for someone who has fallen. */
	readonly grey?: boolean;
	/** Who it is. Without this, only their initials show. */
	readonly person?: Pictured;
	/** A player, who has a face of their own. */
	readonly player?: number;
	/** Comes along, or is the one being looked at. Brass and a tick, never only the color. */
	readonly picked?: boolean;
	readonly rim?: Color3;
}

/** A round window with somebody in it, or their initials when nobody knows what they looked like. */
export function Face({ name, look, size, person, player, grey = false, picked = false, rim, order }: FaceProps) {
	const thick = math.clamp(math.floor(size / 26), 2, 4);
	const behind = grey ? ASH : backdropOf(look).Lerp(IVORY, 0.08);
	return (
		<frame LayoutOrder={order} Size={UDim2.fromOffset(size, size)} BackgroundTransparency={1}>
			<frame
				key="Glass"
				Position={UDim2.fromOffset(thick, thick)}
				Size={new UDim2(1, -thick * 2, 1, -thick * 2)}
				BackgroundColor3={behind}
				BorderSizePixel={0}
			>
				<Rim color={rim ?? (picked ? BRASS : grey ? ASH : IVORY)} thick={thick} />
				{player !== undefined ? (
					<imagelabel
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
						Image={`rbxthumb://type=AvatarHeadShot&id=${player}&w=150&h=150`}
					>
						<uicorner CornerRadius={ROUND} />
					</imagelabel>
				) : person !== undefined ? (
					<Likeness person={person} grey={grey} zoom={1.06} behind={behind} />
				) : (
					<textlabel
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
						FontFace={HEADING}
						Text={initials(name)}
						TextColor3={IVORY}
						TextSize={math.max(12, math.floor(size * 0.4))}
					/>
				)}
			</frame>
			{picked && <Tick key="Tick" size={math.max(18, math.floor(size * 0.3))} />}
		</frame>
	);
}

interface SeatProps extends Omit<FaceProps, "size"> {
	/** The window. The button around it is as wide as its column. */
	readonly size: number;
	/** What matters about them now, beside or under the name. */
	readonly line?: string;
	readonly bad?: boolean;
	/** Something there wants the Boss. */
	readonly mark?: boolean;
	/** The name stands beside the window instead of under it. */
	readonly beside?: boolean;
	readonly width?: UDim;
	readonly disabled?: boolean;
	readonly onPress: () => void;
}

/** How much room the name under a window takes. */
export function seatHeight(size: number, compact: boolean, lined = false): number {
	return size + (compact ? 19 : 31) + (lined ? (compact ? 14 : 21) : 0);
}

/** Somebody in their window, with their name. All of it can be tapped. */
export function Seat(props: SeatProps) {
	const { beside = false, disabled = false, line, mark = false, name, onPress, order, size, width } = props;
	const { compact, body, small } = useSizes();
	const usual = compact ? body : beside ? body + 1 : body + 5;
	const room = (width?.Offset ?? 0) - size - (compact ? 9 : 14);
	// A whole name in smaller letters says more than half of one in large letters.
	const text =
		beside && width?.Scale === 0
			? math.clamp(math.floor((room / signWidth(capitals(name), 100)) * 100), 12, usual)
			: usual;
	const names = (
		<textlabel
			key="Name"
			AnchorPoint={beside ? new Vector2(0, 1) : Vector2.zero}
			Position={
				beside
					? new UDim2(0, size + (compact ? 7 : 12), 0.5, line !== undefined ? 0 : text / 2 + 2)
					: UDim2.fromOffset(0, size + (compact ? 1 : 4))
			}
			Size={beside ? new UDim2(1, -size - 8, 0, text + 3) : new UDim2(1, 0, 0, text + 3)}
			BackgroundTransparency={1}
			FontFace={beside ? HEADING : GAUGE}
			Text={beside ? capitals(name) : name}
			TextColor3={disabled ? DIM : props.bad === true ? ALERT : IVORY}
			TextSize={text}
			TextXAlignment={beside ? Enum.TextXAlignment.Left : Enum.TextXAlignment.Center}
			TextTruncate={Enum.TextTruncate.AtEnd}
		>
			{beside && <Weight size={text} color={disabled ? DIM : IVORY} />}
		</textlabel>
	);
	const tall = beside ? size : seatHeight(size, compact, line !== undefined);
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(width ?? new UDim(1, 0), new UDim(0, tall))}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			Active={!disabled}
			Event={{
				Activated: () => {
					if (disabled) return;
					playTune("click");
					onPress();
				},
			}}
		>
			<frame
				key="Window"
				AnchorPoint={new Vector2(beside ? 0 : 0.5, 0)}
				Position={UDim2.fromScale(beside ? 0 : 0.5, 0)}
				Size={UDim2.fromOffset(size, size)}
				BackgroundTransparency={1}
			>
				<Face {...props} order={undefined} />
				{mark && <Badge />}
			</frame>
			{names}
			{line !== undefined && (
				<textlabel
					key="Line"
					Position={
						beside
							? new UDim2(0, size + (compact ? 7 : 12), 0.5, 3)
							: UDim2.fromOffset(0, size + text + (compact ? 3 : 8))
					}
					Size={beside ? new UDim2(1, -size - 8, 0, small + 2) : new UDim2(1, 0, 0, small + 2)}
					BackgroundTransparency={1}
					FontFace={STRONG}
					Text={line}
					TextColor3={props.bad === true ? ALERT : DIM}
					TextSize={small}
					TextXAlignment={beside ? Enum.TextXAlignment.Left : Enum.TextXAlignment.Center}
					TextTruncate={Enum.TextTruncate.AtEnd}
				/>
			)}
		</textbutton>
	);
}

/** An arrow up on the shoulder of a window: they can be promoted, or want a word. */
function Badge() {
	const { compact } = useSizes();
	const size = compact ? 18 : 26;
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(0.86, 0.14)}
			Size={UDim2.fromOffset(size, size)}
			BackgroundColor3={PETROL}
			BorderSizePixel={0}
			ZIndex={6}
		>
			<Rim color={BRASS} />
			<Icon
				name="star"
				size={math.floor(size * 0.6)}
				color={BRASS}
				anchor={new Vector2(0.5, 0.5)}
				position={UDim2.fromScale(0.5, 0.5)}
			/>
		</frame>
	);
}

interface FreeSeatProps extends Placed {
	readonly size: number;
	readonly text: string;
	readonly line?: string;
	readonly width?: UDim;
	readonly onPress: () => void;
}

const DASHES = 16;

/** A window nobody sits in yet. */
export function FreeSeat({ size, text, line, width, onPress, order }: FreeSeatProps) {
	const { compact, body, small } = useSizes();
	const letters = compact ? body : body + 3;
	const dashes = new Array<number>();
	for (let dash = 0; dash < DASHES; dash++) dashes.push(dash);
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(width ?? new UDim(1, 0), new UDim(0, seatHeight(size, compact, line !== undefined)))}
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
			<frame
				key="Window"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromScale(0.5, 0)}
				Size={UDim2.fromOffset(size, size)}
				BackgroundTransparency={1}
			>
				{dashes.map((dash) => {
					const turn = (dash / DASHES) * math.pi * 2;
					return (
						<frame
							key={`Dash${dash}`}
							AnchorPoint={new Vector2(0.5, 0.5)}
							Position={UDim2.fromScale(0.5 + math.sin(turn) * 0.48, 0.5 - math.cos(turn) * 0.48)}
							Size={UDim2.fromOffset(math.floor(size * 0.11), 2)}
							Rotation={math.deg(turn)}
							BackgroundColor3={IVORY}
							BorderSizePixel={0}
						/>
					);
				})}
				{[0, 90].map((turn) => (
					<frame
						key={`Plus${turn}`}
						AnchorPoint={new Vector2(0.5, 0.5)}
						Position={UDim2.fromScale(0.5, 0.5)}
						Size={UDim2.fromOffset(math.floor(size * 0.34), math.floor(size * 0.1))}
						Rotation={turn}
						BackgroundColor3={IVORY}
						BorderSizePixel={0}
					/>
				))}
			</frame>
			<textlabel
				key="Name"
				Position={UDim2.fromOffset(0, size + (compact ? 1 : 4))}
				Size={new UDim2(1, 0, 0, letters + 3)}
				BackgroundTransparency={1}
				FontFace={GAUGE}
				Text={text}
				TextColor3={IVORY}
				TextSize={letters}
				TextTruncate={Enum.TextTruncate.AtEnd}
			/>
			{line !== undefined && (
				<textlabel
					key="Line"
					Position={UDim2.fromOffset(0, size + letters + (compact ? 3 : 8))}
					Size={new UDim2(1, 0, 0, small + 2)}
					BackgroundTransparency={1}
					FontFace={STRONG}
					Text={line}
					TextColor3={DIM}
					TextSize={small}
					TextTruncate={Enum.TextTruncate.AtEnd}
				/>
			)}
		</textbutton>
	);
}

interface StageProps {
	readonly person: Pictured;
	readonly grey?: boolean;
	readonly zoom?: number;
	/** Nobody is turned around who cannot turn themselves. */
	readonly still?: boolean;
}

const QUARTER = 45;
/** Room for the lamp over their head, with their feet still on the stage. */
const SMALLER = 0.86;
const UNDER_LAMP = 3;
const LIGHT = Color3.fromRGB(255, 222, 150);

/** Somebody on a round stage under a lamp. Turn them with the two arrows. */
/** Where the light from behind shows past them, in pixels. */
const RIMS: ReadonlyArray<readonly [x: number, y: number]> = [
	[-2, -2],
	[2, -2],
];

export function Stage({ person, grey, zoom = 1, still = false }: StageProps) {
	const { compact, tap, body } = useSizes();
	const [turn, setTurn] = React.useState(-14);
	const foot = still ? 0.05 : 0.13;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ClipsDescendants={true}>
			{SHEETS.dressing !== "" ? (
				<imagelabel
					key="Room"
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					Image={SHEETS.dressing}
					ScaleType={Enum.ScaleType.Crop}
				>
					<uicorner CornerRadius={new UDim(0, compact ? 18 : 28)} />
				</imagelabel>
			) : (
				<Lamplight foot={foot} />
			)}
			<frame key="Figure" Size={UDim2.fromScale(1, 1 - foot)} BackgroundTransparency={1} ZIndex={3}>
				{/* A lamp behind them, as a thin line of light around their whole outline. */}
				{RIMS.map(([x, y], index) => (
					<frame
						key={`Rim${index}`}
						Position={UDim2.fromOffset(x, y)}
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
					>
						<Likeness
							person={person}
							whole={true}
							turn={turn}
							zoom={zoom * SMALLER}
							high={zoom === 1 ? UNDER_LAMP : undefined}
							glows={LIGHT}
						/>
					</frame>
				))}
				<frame key="Person" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={2}>
					<Likeness
						person={person}
						grey={grey}
						whole={true}
						turn={turn}
						zoom={zoom * SMALLER}
						high={zoom === 1 ? UNDER_LAMP : undefined}
					/>
				</frame>
			</frame>
			{!still && (
				<frame
					key="Turn"
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, 1)}
					Size={UDim2.fromOffset(tap * 2 + 90, tap)}
					BackgroundTransparency={1}
					ZIndex={4}
				>
					<uilistlayout
						FillDirection={Enum.FillDirection.Horizontal}
						HorizontalAlignment={Enum.HorizontalAlignment.Center}
						VerticalAlignment={Enum.VerticalAlignment.Center}
						SortOrder={Enum.SortOrder.LayoutOrder}
					/>
					<Chevron key="Left" order={1} way={-1} onPress={() => setTurn(turn - QUARTER)} />
					<textlabel
						key="Word"
						LayoutOrder={2}
						Size={UDim2.fromOffset(compact ? 56 : 74, tap)}
						BackgroundTransparency={1}
						FontFace={HEADING}
						Text="TURN"
						TextColor3={IVORY}
						TextSize={compact ? body : body + 1}
					/>
					<Chevron key="Right" order={3} way={1} onPress={() => setTurn(turn + QUARTER)} />
				</frame>
			)}
		</frame>
	);
}

/** The lamp, its light and the stage, drawn until they are painted. */
function Lamplight({ foot }: { readonly foot: number }) {
	const beam = (wide: number, fade: number) => (
		<frame
			key={`Beam${wide}`}
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.05)}
			Size={UDim2.fromScale(wide, 0.95 - foot)}
			BackgroundColor3={LIGHT}
			BorderSizePixel={0}
		>
			<uigradient
				Transparency={
					new NumberSequence([
						new NumberSequenceKeypoint(0, 1),
						new NumberSequenceKeypoint(0.35, fade),
						new NumberSequenceKeypoint(0.65, fade),
						new NumberSequenceKeypoint(1, 1),
					])
				}
			/>
		</frame>
	);
	return (
		<React.Fragment>
			{beam(0.9, 0.9)}
			{beam(0.56, 0.86)}
			<frame
				key="Lamp"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromScale(0.5, 0)}
				Size={new UDim2(0.34, 0, 0, 16)}
				BackgroundColor3={LIGHT}
				BorderSizePixel={0}
				ZIndex={2}
			>
				<Rim color={BRASS} thick={3} />
			</frame>
			<frame
				key="Stage"
				AnchorPoint={new Vector2(0.5, 1)}
				Position={UDim2.fromScale(0.5, 1 - foot + 0.05)}
				Size={UDim2.fromScale(0.78, 0.12)}
				BackgroundColor3={NIGHT}
				BorderSizePixel={0}
				ZIndex={2}
			>
				<Rim color={BRASS} double={true} thick={3} />
			</frame>
		</React.Fragment>
	);
}
