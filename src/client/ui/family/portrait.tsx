/** People's faces, drawn from what they wear: photographs in frames, always cropped the same way so they are easy to know again. */

import React from "@rbxts/react";
import { Placed, Shadow, Text } from "client/ui/family/kit";
import {
	backdropOf,
	CREAM,
	FRAME,
	HAND,
	HEADING,
	INK,
	PAPER,
	STONE,
	SurfaceContext,
	useSizes,
} from "client/ui/family/theme";
import { focus, LAMP, Pictured, pose } from "client/ui/likeness";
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

interface LikenessProps {
	readonly person: Pictured;
	/** Head and shoulders, or all of them. */
	readonly whole?: boolean;
	/** Degrees they have been turned. */
	readonly turn?: number;
	readonly zoom?: number;
	readonly grey?: boolean;
}

/** Somebody's likeness, drawn from what they wear. */
export function Likeness({ person, whole = false, turn = 0, zoom = 1, grey = false }: LikenessProps) {
	const ref = React.useRef<ViewportFrame>();
	const { complexion, face, outfit, marks = 0, story } = person;
	const key = PARTS.map((part) => outfit[part]).join(",");
	React.useEffect(() => {
		const figure = ref.current !== undefined ? pose(ref.current, person, whole) : undefined;
		return () => figure?.Destroy();
	}, [key, complexion, face, whole, marks, story]);
	React.useEffect(() => {
		if (ref.current !== undefined) focus(ref.current, whole, turn, zoom);
	}, [turn, zoom, whole]);
	return (
		<viewportframe
			ref={ref}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			{...LAMP}
			ImageColor3={grey ? Color3.fromRGB(150, 150, 150) : new Color3(1, 1, 1)}
		/>
	);
}

/** The painted cloth behind them, darker towards the floor. */
export function Backlight({ look, grey = false }: { readonly look: number; readonly grey?: boolean }) {
	const color = grey ? STONE : backdropOf(look);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={new Color3(1, 1, 1)} BorderSizePixel={0} ZIndex={0}>
			<uigradient Rotation={82} Color={new ColorSequence(color.Lerp(CREAM, 0.16), color.Lerp(INK, 0.5))} />
		</frame>
	);
}

interface FaceProps extends Placed {
	readonly name: string;
	readonly look: number;
	readonly size: number;
	/** Drained of colour, for someone who has fallen. */
	readonly grey?: boolean;
	/** Fill the width instead of being square. */
	readonly wide?: boolean;
	/** Who it is. Without this, only their initials show. */
	readonly person?: Pictured;
}

/** A small print with a white edge, or their initials when nobody knows what they looked like. */
export function Face({ name, look, size, person, grey = false, wide = false, order }: FaceProps) {
	const edge = size < 60 ? 2 : 4;
	return (
		<frame
			LayoutOrder={order}
			Size={wide ? new UDim2(1, 0, 0, size) : UDim2.fromOffset(size, size)}
			BackgroundColor3={CREAM}
			BorderSizePixel={0}
		>
			<Shadow near={true} />
			<frame
				key="Print"
				Position={UDim2.fromOffset(edge, edge)}
				Size={new UDim2(1, -edge * 2, 1, -edge * 2)}
				BackgroundTransparency={1}
				ClipsDescendants={true}
			>
				<Backlight look={look} grey={grey} />
				{person !== undefined ? (
					<Likeness person={person} grey={grey} zoom={wide ? 1.55 : 1} />
				) : (
					<textlabel
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
						FontFace={HEADING}
						Text={initials(name)}
						TextColor3={CREAM}
						TextSize={math.max(12, math.floor(size * 0.5))}
					/>
				)}
			</frame>
		</frame>
	);
}

interface PhotoProps {
	readonly look: number;
	readonly person: Pictured;
	readonly grey?: boolean;
	readonly whole?: boolean;
	readonly turn?: number;
	readonly zoom?: number;
	/** How wide the wood is. */
	readonly wood?: number;
	/** How tall the white strip under the picture is, and what is written on it. */
	readonly strip?: number;
	readonly children?: React.ReactNode;
}

/** A photograph in a dark wooden frame, as large as the place it is given. */
export function Photo(props: PhotoProps) {
	const { look, person, grey, whole, turn, zoom = 1, strip = 0, children } = props;
	const { compact } = useSizes();
	const wood = props.wood ?? (compact ? 5 : 9);
	const mat = strip > 0 ? (compact ? 3 : 5) : 0;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={FRAME} BorderSizePixel={0}>
			<Shadow />
			<frame
				key="Mat"
				Position={UDim2.fromOffset(wood, wood)}
				Size={new UDim2(1, -wood * 2, 1, -wood * 2)}
				BackgroundColor3={CREAM}
				BorderSizePixel={0}
			>
				{/* The bevel, where the lamp catches the inner edge of the wood. */}
				<uistroke Color={Color3.fromRGB(122, 82, 48)} Thickness={1} />
				<frame
					key="Print"
					Position={UDim2.fromOffset(mat, mat)}
					Size={new UDim2(1, -mat * 2, 1, -mat - math.max(strip, mat))}
					BackgroundTransparency={1}
					ClipsDescendants={true}
				>
					<Backlight look={look} grey={grey} />
					<Likeness person={person} grey={grey} whole={whole} turn={turn} zoom={zoom} />
				</frame>
				<SurfaceContext.Provider value={PAPER}>
					<frame
						key="Strip"
						AnchorPoint={new Vector2(0, 1)}
						Position={UDim2.fromScale(0, 1)}
						Size={new UDim2(1, 0, 0, strip)}
						BackgroundTransparency={1}
						ZIndex={3}
					>
						{children}
					</frame>
				</SurfaceContext.Provider>
			</frame>
		</frame>
	);
}

interface HungProps extends Placed {
	readonly name: string;
	readonly look: number;
	readonly person: Pictured;
	readonly grey?: boolean;
	/** Without it, as large as the place it is given. */
	readonly size?: Vector2;
	/** Something that matters about them now, in print. */
	readonly line?: string;
	/** Taller than it is wide by a lot, so they stand further back. */
	readonly tall?: boolean;
	readonly disabled?: boolean;
	readonly onPress: () => void;
	readonly children?: React.ReactNode;
}

/** Their photograph on the wall, signed. Tap it to take it down. */
export function Hung({
	name,
	look,
	person,
	grey,
	size,
	line,
	tall,
	disabled = false,
	onPress,
	children,
	order,
}: HungProps) {
	const { compact, small } = useSizes();
	const large = size === undefined || size.X > (compact ? 120 : 200);
	const signature = large ? (compact ? 21 : 32) : compact ? 16 : 22;
	const strip = math.floor(signature * 1.3) + (line !== undefined ? small : 0);
	return (
		<textbutton
			LayoutOrder={order}
			Size={size !== undefined ? UDim2.fromOffset(size.X, size.Y) : UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			Text=""
			Active={!disabled}
			Event={{
				Activated: () => {
					if (!disabled) onPress();
				},
			}}
		>
			<Photo
				look={look}
				person={person}
				grey={grey}
				wood={large ? undefined : compact ? 4 : 6}
				strip={strip}
				zoom={tall ? 0.84 : 1}
			>
				<uipadding PaddingLeft={new UDim(0, large ? 10 : 6)} PaddingRight={new UDim(0, 4)} />
				<textlabel
					key="Name"
					Size={new UDim2(1, 0, 0, math.floor(signature * 1.3))}
					BackgroundTransparency={1}
					FontFace={HAND}
					Text={name}
					TextColor3={PAPER.written}
					TextSize={signature}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				{line !== undefined && (
					<frame
						key="Line"
						AnchorPoint={new Vector2(0, 1)}
						Position={new UDim2(0, 0, 1, -2)}
						Size={new UDim2(1, 0, 0, small)}
						BackgroundTransparency={1}
					>
						<Text text={line} size="small" tone="bad" face="strong" cut={true} />
					</frame>
				)}
			</Photo>
			{children}
		</textbutton>
	);
}
