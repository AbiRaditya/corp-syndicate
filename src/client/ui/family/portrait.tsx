/** People's faces, drawn from what they wear, always cropped the same way so they are easy to know again. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { inOrder, Items, Outline, Placed, Round } from "client/ui/family/kit";
import {
	backdropOf,
	BODY,
	BRASS,
	CORAL,
	CREAM,
	EDGE,
	FIGURES,
	HEADING,
	INK,
	STONE,
	useSizes,
} from "client/ui/family/theme";
import { firstName, initials } from "shared/family/familyText";
import { Candidate, Recruit } from "shared/family/familyTypes";
import { visibleScars } from "shared/family/people/history";
import { buildFigure } from "shared/family/wardrobe/dress";
import { showKeepsake } from "shared/family/wardrobe/keepsakes";
import { Outfit, PARTS } from "shared/family/wardrobe/outfit";

/** What a portrait needs to know about somebody. */
export interface Pictured {
	readonly complexion: number;
	readonly outfit: Outfit;
	/** Healed scars that show. */
	readonly marks?: number;
	/** Their past, for the one thing they always have on them. */
	readonly story?: string;
}

export function picture(
	who: Pick<Candidate, "complexion" | "wardrobe" | "story"> & Pick<Recruit, "history">,
): Pictured {
	return {
		complexion: who.complexion,
		outfit: who.wardrobe.strip,
		marks: visibleScars(who),
		story: who.story,
	};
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
	const { complexion, outfit, marks = 0, story } = person;
	const key = PARTS.map((part) => outfit[part]).join(",");
	React.useEffect(() => {
		const frame = ref.current;
		if (frame === undefined) return;
		const figure = buildFigure(outfit, complexion, whole, marks);
		if (story !== undefined) showKeepsake(figure, story);
		figure.Name = "Figure";
		figure.Parent = frame;
		return () => figure.Destroy();
	}, [key, complexion, whole, marks, story]);
	React.useEffect(() => {
		const frame = ref.current;
		if (frame === undefined) return;
		const camera = (frame.FindFirstChild("Eye") as Camera | undefined) ?? new Instance("Camera");
		camera.Name = "Eye";
		camera.FieldOfView = whole ? 30 : 24;
		const middle = whole ? new Vector3(0, 2.7 + (zoom - 1) * 1.7, 0) : new Vector3(0, zoom > 1 ? 4.6 : 4.42, 0);
		const far = (whole ? 12.4 : 6.6) / zoom;
		const angle = math.rad(turn + (whole ? 0 : 14));
		camera.CFrame = CFrame.lookAt(
			middle.add(new Vector3(math.sin(angle) * far, whole ? 0.5 : 0.12, -math.cos(angle) * far)),
			middle,
		);
		camera.Parent = frame;
		frame.CurrentCamera = camera;
	}, [turn, zoom, whole]);
	return (
		<viewportframe
			ref={ref}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			Ambient={Color3.fromRGB(150, 140, 134)}
			LightColor={Color3.fromRGB(255, 226, 186)}
			LightDirection={new Vector3(0.6, -0.8, 1)}
			ImageColor3={grey ? Color3.fromRGB(120, 124, 132) : new Color3(1, 1, 1)}
		/>
	);
}

/** The lamp behind them, darker towards the floor. */
export function Backlight({ look, grey = false }: { readonly look: number; readonly grey?: boolean }) {
	const color = grey ? backdropOf(look).Lerp(STONE, 0.75) : backdropOf(look);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={new Color3(1, 1, 1)} BorderSizePixel={0} ZIndex={0}>
			<Round />
			<uigradient Rotation={78} Color={new ColorSequence(color, color.Lerp(INK, 0.72))} />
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

/** Somebody's portrait, or a tile with their initials when nobody knows what they looked like. */
export function Face({ name, look, size, person, grey = false, wide = false, order }: FaceProps) {
	return (
		<frame
			LayoutOrder={order}
			Size={wide ? new UDim2(1, 0, 0, size) : UDim2.fromOffset(size, size)}
			BackgroundTransparency={1}
			ClipsDescendants={true}
		>
			<Round />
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
			<Outline />
		</frame>
	);
}

interface FramedProps extends Placed {
	readonly name: string;
	readonly look: number;
	readonly person: Pictured;
	readonly level: number;
	/** What they are up to, or what they need. */
	readonly line: string;
	readonly alarm?: boolean;
	readonly good?: boolean;
	readonly picked?: boolean;
	readonly grey?: boolean;
	readonly height: number;
	readonly onPress: () => void;
	/** Something in the corner that wants attention. */
	readonly badge?: string;
}

/** One seat on the wall. */
export function Framed(props: FramedProps) {
	const { name, look, person, level, line, alarm, good, picked, grey = false, height, onPress, badge, order } = props;
	const { small, figure, heading, compact } = useSizes();
	const x = compact ? 8 : 14;
	const plate = (text: string, right: boolean, color: Color3, back: Color3) => (
		<textlabel
			key={right ? "Badge" : "Level"}
			AnchorPoint={new Vector2(right ? 1 : 0, 0)}
			Position={new UDim2(right ? 1 : 0, right ? -5 : 5, 0, 5)}
			Size={UDim2.fromOffset(0, figure + 6)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundColor3={back}
			BorderSizePixel={0}
			FontFace={FIGURES}
			Text={capitals(text)}
			TextColor3={color}
			TextSize={figure}
			ZIndex={4}
		>
			<Round radius={2} />
			<uipadding PaddingLeft={new UDim(0, 6)} PaddingRight={new UDim(0, 6)} />
		</textlabel>
	);
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, height)}
			BackgroundTransparency={1}
			Text=""
			ClipsDescendants={true}
			Event={{ Activated: onPress }}
		>
			<Round />
			<Outline
				color={picked === true || badge !== undefined ? BRASS : EDGE}
				thickness={picked === true ? 3 : 1}
			/>
			<Backlight look={look} grey={grey} />
			<Likeness person={person} grey={grey} zoom={1.3} />
			<frame
				key="Shadow"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={UDim2.fromScale(1, 0.62)}
				BackgroundColor3={INK}
				BorderSizePixel={0}
				ZIndex={2}
			>
				<uigradient Rotation={90} Transparency={new NumberSequence(1, 0.05)} />
			</frame>
			{plate(`Lv ${level}`, false, CREAM, INK)}
			{badge !== undefined && plate(badge, true, INK, BRASS)}
			<textlabel
				key="Name"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, x, 1, -small - (compact ? 5 : 12))}
				Size={new UDim2(1, -x * 2, 0, heading)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={capitals(firstName(name))}
				TextColor3={CREAM}
				TextSize={heading}
				TextTruncate={Enum.TextTruncate.AtEnd}
				TextXAlignment={Enum.TextXAlignment.Left}
				ZIndex={4}
			/>
			<textlabel
				key="State"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, x, 1, compact ? -4 : -10)}
				Size={new UDim2(1, -x * 2, 0, small)}
				BackgroundTransparency={1}
				FontFace={BODY}
				Text={line}
				TextColor3={alarm === true ? CORAL : good === true ? BRASS : CREAM}
				TextSize={small}
				TextTruncate={Enum.TextTruncate.AtEnd}
				TextXAlignment={Enum.TextXAlignment.Left}
				ZIndex={4}
			/>
		</textbutton>
	);
}

interface PolaroidProps extends Placed {
	readonly look: number;
	readonly person: Pictured;
	readonly grey?: boolean;
	readonly children?: Items;
	readonly height: number;
}

/** A photograph pinned to a dossier, a little crooked. */
export function Polaroid({ look, person, grey, height, children, order }: PolaroidProps) {
	const { compact } = useSizes();
	const rim = compact ? 5 : 8;
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, height)} BackgroundTransparency={1}>
			<frame
				key="Photo"
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={new UDim2(1, -12, 1, -14)}
				Rotation={-1.6}
				BackgroundColor3={CREAM}
				BorderSizePixel={0}
			>
				<frame
					Position={UDim2.fromOffset(rim, rim)}
					Size={new UDim2(1, -rim * 2, 1, -rim * 2)}
					BackgroundTransparency={1}
				>
					<Backlight look={look} grey={grey} />
					<Likeness person={person} grey={grey} zoom={1.12} />
				</frame>
			</frame>
			{inOrder(children)}
		</frame>
	);
}
