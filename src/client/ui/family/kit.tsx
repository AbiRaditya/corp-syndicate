/** The few building blocks every management screen is made of. */

import React from "@rbxts/react";
import {
	CARD,
	DARK,
	FADED,
	GOLD,
	jacketColor,
	LIGHT,
	RAISED,
	RED,
	STONE,
	TOPBAR,
	useSizes,
} from "client/ui/family/theme";
import { initials } from "shared/family/familyText";
import { Candidate } from "shared/family/familyTypes";
import { buildFigure } from "shared/family/wardrobe/dress";
import { Outfit, PARTS } from "shared/family/wardrobe/outfit";

/** `false` leaves something out, so a screen can write `condition && <Thing />`. */
type Item = React.Element | false;
export type Items = Item | ReadonlyArray<Item | ReadonlyArray<Item>>;

/** Anything placed in a Stack gets its place in the order this way. */
export interface Placed {
	readonly order?: number;
}

/** Number the children so they stay in the order they are written. */
function inOrder(children: Items | undefined): Array<React.Element> {
	const out = new Array<React.Element>();
	const add = (item: Items | undefined) => {
		if (item === undefined || item === false) return;
		if (React.isValidElement(item)) {
			const order = out.size() + 1;
			const key = item.key !== undefined ? item.key : `Item${order}`;
			// Plain Roblox elements take the engine's own name for it.
			const place = typeIs(item.type, "string") ? { LayoutOrder: order, key } : { order, key };
			out.push(React.cloneElement(item as React.ReactElement<object>, place));
			return;
		}
		for (const each of item as ReadonlyArray<Items>) add(each);
	};
	add(children);
	return out;
}

export function Round({ radius = 8 }: { readonly radius?: number }) {
	return <uicorner CornerRadius={new UDim(0, radius)} />;
}

export function Pad({ x, y }: { readonly x: number; readonly y: number }) {
	return (
		<uipadding
			PaddingLeft={new UDim(0, x)}
			PaddingRight={new UDim(0, x)}
			PaddingTop={new UDim(0, y)}
			PaddingBottom={new UDim(0, y)}
		/>
	);
}

interface TextProps extends Placed {
	readonly text: string;
	readonly size?: "small" | "body" | "title";
	readonly color?: Color3;
	readonly center?: boolean;
	/** Regular weight, for longer reading. */
	readonly light?: boolean;
}

export function Text({ text, size = "body", color = LIGHT, center = false, light = false, order }: TextProps) {
	const sizes = useSizes();
	return (
		<textlabel
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			Font={light ? Enum.Font.GothamMedium : Enum.Font.GothamBold}
			Text={text}
			TextColor3={color}
			TextSize={sizes[size]}
			TextWrapped={true}
			TextXAlignment={center ? Enum.TextXAlignment.Center : Enum.TextXAlignment.Left}
			TextYAlignment={Enum.TextYAlignment.Top}
		/>
	);
}

interface StackProps extends Placed {
	readonly gap?: number;
	readonly children?: Items;
}

/** Top to bottom, as tall as its contents. */
export function Stack({ gap, order, children }: StackProps) {
	const sizes = useSizes();
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap ?? sizes.gap)} />
			{inOrder(children)}
		</frame>
	);
}

interface CardProps extends StackProps {
	readonly color?: Color3;
	readonly edge?: Color3;
}

export function Card({ gap = 4, order, color = CARD, edge, children }: CardProps) {
	const sizes = useSizes();
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={color}
			BorderSizePixel={0}
		>
			<Round />
			<Pad x={sizes.pad} y={sizes.pad} />
			{edge !== undefined && <uistroke Color={edge} Thickness={2} />}
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap)} />
			{inOrder(children)}
		</frame>
	);
}

interface ColumnsProps extends Placed {
	/** The width available, in pixels. */
	readonly width: number;
	readonly count: number;
	/** Shares of the width, when they are not all the same. */
	readonly shares?: ReadonlyArray<number>;
	readonly gap?: number;
	readonly children?: Items;
}

/** Side by side, wrapping onto as many rows as needed. Every row is as tall as its tallest item. */
export function Columns({ width, count, shares, gap, order, children }: ColumnsProps) {
	const sizes = useSizes();
	const between = gap ?? sizes.gap;
	const room = width - between * (count - 1);
	const items = inOrder(children);
	const rows = new Array<Array<React.Element>>();
	items.forEach((item, index) => {
		if (index % count === 0) rows.push([]);
		rows[rows.size() - 1].push(item);
	});
	return (
		<Stack order={order} gap={between}>
			{rows.map((row, rowIndex) => (
				<Row key={`Row${rowIndex}`} gap={between}>
					{row.map((item, index) => (
						<Cell key={`Cell${index}`} width={math.floor(room * (shares?.[index] ?? 1 / count))}>
							{item}
						</Cell>
					))}
				</Row>
			))}
		</Stack>
	);
}

function Row({ gap, order, children }: { readonly gap: number; readonly children?: Items } & Placed) {
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				SortOrder={Enum.SortOrder.LayoutOrder}
				Padding={new UDim(0, gap)}
			/>
			{inOrder(children)}
		</frame>
	);
}

function Cell({ width, order, children }: { readonly width: number; readonly children?: Items } & Placed) {
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromOffset(width, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			{children}
		</frame>
	);
}

interface BesideProps extends Placed {
	/** Something of a fixed size, before or after the part that takes the rest. */
	readonly side: React.Element;
	readonly sideWidth: number;
	readonly after?: boolean;
	readonly children?: Items;
}

/** A picture or button beside text that fills the rest of the line. */
export function Beside({ side, sideWidth, after = false, order, children }: BesideProps) {
	const { gap } = useSizes();
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				SortOrder={Enum.SortOrder.LayoutOrder}
				VerticalAlignment={Enum.VerticalAlignment.Center}
				Padding={new UDim(0, gap)}
			/>
			<frame
				key="Side"
				LayoutOrder={after ? 2 : 0}
				Size={UDim2.fromOffset(sideWidth, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				{side}
			</frame>
			<frame
				key="Main"
				LayoutOrder={1}
				Size={new UDim2(1, -sideWidth - gap, 0, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, 3)} />
				{inOrder(children)}
			</frame>
		</frame>
	);
}

interface ButtonProps extends Placed {
	readonly text: string;
	readonly onPress: () => void;
	readonly kind?: "primary" | "gold" | "plain" | "outline";
	readonly disabled?: boolean;
	/** Pixels, or the full width when left out. */
	readonly width?: number;
	readonly height?: number;
}

const FILL = { primary: RED, gold: GOLD, plain: RAISED, outline: DARK };

export function Button({ text, onPress, kind = "plain", disabled = false, width, height, order }: ButtonProps) {
	const sizes = useSizes();
	const tall = height ?? sizes.tap;
	return (
		<textbutton
			LayoutOrder={order}
			Size={width !== undefined ? UDim2.fromOffset(width, tall) : new UDim2(1, 0, 0, tall)}
			BackgroundColor3={FILL[kind]}
			BackgroundTransparency={disabled ? 0.7 : 0}
			BorderSizePixel={0}
			Active={!disabled}
			AutoButtonColor={!disabled}
			Font={Enum.Font.GothamBold}
			Text={text}
			TextColor3={kind === "gold" && !disabled ? DARK : LIGHT}
			TextTransparency={disabled ? 0.5 : 0}
			TextSize={sizes.body}
			TextWrapped={true}
			Event={{
				Activated: () => {
					if (!disabled) onPress();
				},
			}}
		>
			<Round />
			<Pad x={8} y={2} />
			{kind === "outline" && (
				<uistroke Color={RAISED} Thickness={2} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
			)}
		</textbutton>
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
	/** Pixels at the bottom taken by something else. */
	readonly low?: number;
	/** Who it is. Without this, only their initials show. */
	readonly person?: Pictured;
	readonly children?: React.ReactNode;
}

/** What a portrait needs to know about somebody. */
export interface Pictured {
	readonly complexion: number;
	readonly outfit: Outfit;
}

export function picture({ complexion, wardrobe }: Pick<Candidate, "complexion" | "wardrobe">): Pictured {
	return { complexion, outfit: wardrobe.strip };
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
	const { complexion, outfit } = person;
	const key = PARTS.map((part) => outfit[part]).join(",");
	React.useEffect(() => {
		const frame = ref.current;
		if (frame === undefined) return;
		const figure = buildFigure(outfit, complexion, whole);
		figure.Name = "Figure";
		figure.Parent = frame;
		return () => figure.Destroy();
	}, [key, complexion, whole]);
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
			Ambient={Color3.fromRGB(168, 160, 156)}
			LightColor={Color3.fromRGB(255, 236, 206)}
			LightDirection={new Vector3(0.5, -0.8, 1)}
			ImageColor3={grey ? Color3.fromRGB(120, 124, 132) : new Color3(1, 1, 1)}
		/>
	);
}

/** Somebody's portrait, or a tile with their initials when nobody knows what they looked like. */
export function Face({ name, look, size, person, grey = false, wide = false, low = 0, order, children }: FaceProps) {
	const jacket = jacketColor(look);
	const base = person !== undefined ? jacket.Lerp(DARK, 0.55) : jacket;
	const color = grey ? base.Lerp(STONE, 0.6) : base;
	const pale = color.R * 0.3 + color.G * 0.59 + color.B * 0.11 > 0.5;
	return (
		<frame
			LayoutOrder={order}
			Size={wide ? new UDim2(1, 0, 0, size) : UDim2.fromOffset(size, size)}
			BackgroundColor3={color}
			BorderSizePixel={0}
		>
			<Round radius={6} />
			{person !== undefined && (
				<frame
					key="Likeness"
					Size={new UDim2(1, 0, 1, -low)}
					BackgroundTransparency={1}
					ClipsDescendants={true}
				>
					<Likeness person={person} grey={grey} zoom={wide ? 1.55 : 1} />
				</frame>
			)}
			{person === undefined && (
				<textlabel
					Size={new UDim2(1, 0, 1, -low)}
					BackgroundTransparency={1}
					Font={Enum.Font.GothamBold}
					Text={initials(name)}
					TextColor3={pale ? DARK : LIGHT}
					TextSize={math.max(12, math.floor(size * 0.42))}
				/>
			)}
			{children}
		</frame>
	);
}

/** Everything a tab shows, scrolling when it does not fit. */
export function Scroll({ children }: { readonly children?: Items }) {
	const sizes = useSizes();
	return (
		<scrollingframe
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			BorderSizePixel={0}
			ScrollBarThickness={6}
			ScrollBarImageColor3={FADED}
			ScrollingDirection={Enum.ScrollingDirection.Y}
			AutomaticCanvasSize={Enum.AutomaticSize.Y}
			CanvasSize={UDim2.fromOffset(0, 0)}
		>
			<uipadding
				PaddingLeft={new UDim(0, 2)}
				PaddingRight={new UDim(0, 12)}
				PaddingTop={new UDim(0, 2)}
				PaddingBottom={new UDim(0, 12)}
			/>
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, sizes.gap)} />
			{inOrder(children)}
		</scrollingframe>
	);
}

interface DialogProps {
	readonly children?: Items;
	readonly width?: number;
	readonly edge?: Color3;
	/** Always in view under the scrolling part. */
	readonly footer: Items;
}

const FOOTER_GAP = 10;
/** Outlines are drawn just outside a card, where scrolling would cut them off. */
const EDGE = 2;

/** A panel over everything else. Tapping outside does nothing, so it cannot be closed by accident. */
export function Dialog({ children, width = 440, edge = RAISED, footer }: DialogProps) {
	const sizes = useSizes();
	const [contentHeight, setContentHeight] = React.useState(0);
	const [footerHeight, setFooterHeight] = React.useState(0);
	const { screen } = sizes;
	const wide = math.min(sizes.compact ? width : width * 1.2, screen.X - 24);
	const wanted = contentHeight + EDGE * 2 + footerHeight + sizes.pad * 2 + FOOTER_GAP;
	const tall = math.min(wanted, screen.Y - TOPBAR - 8);
	return (
		<textbutton
			Size={UDim2.fromScale(1, 1)}
			BackgroundColor3={Color3.fromRGB(0, 0, 0)}
			BackgroundTransparency={0.4}
			BorderSizePixel={0}
			AutoButtonColor={false}
			Text=""
			ZIndex={10}
			Modal={true}
		>
			<frame
				key="Panel"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={new UDim2(0.5, 0, 0, math.max(TOPBAR, math.floor((screen.Y - tall) / 2)))}
				Size={UDim2.fromOffset(wide, tall)}
				BackgroundColor3={DARK}
				BorderSizePixel={0}
			>
				<Round radius={12} />
				<uistroke Color={edge} Thickness={2} />
				<Pad x={sizes.pad} y={sizes.pad} />
				<scrollingframe
					key="Content"
					Size={new UDim2(1, 0, 1, -footerHeight - FOOTER_GAP)}
					BackgroundTransparency={1}
					BorderSizePixel={0}
					ScrollBarThickness={6}
					ScrollBarImageColor3={FADED}
					ScrollingDirection={Enum.ScrollingDirection.Y}
					CanvasSize={UDim2.fromOffset(0, contentHeight + EDGE * 2)}
				>
					<uipadding
						PaddingLeft={new UDim(0, EDGE)}
						PaddingRight={new UDim(0, 8)}
						PaddingTop={new UDim(0, EDGE)}
						PaddingBottom={new UDim(0, EDGE)}
					/>
					<uilistlayout
						SortOrder={Enum.SortOrder.LayoutOrder}
						Padding={new UDim(0, sizes.gap)}
						Change={{
							AbsoluteContentSize: (layout) => setContentHeight(math.ceil(layout.AbsoluteContentSize.Y)),
						}}
					/>
					{inOrder(children)}
				</scrollingframe>
				<frame
					key="Footer"
					AnchorPoint={new Vector2(0, 1)}
					Position={UDim2.fromScale(0, 1)}
					Size={UDim2.fromScale(1, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					Change={{ AbsoluteSize: (frame) => setFooterHeight(math.ceil(frame.AbsoluteSize.Y)) }}
				>
					<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, sizes.gap)} />
					{inOrder(footer)}
				</frame>
			</frame>
		</textbutton>
	);
}

/** Two buttons of equal width, for the bottom of a dialog. */
export function Pair({ order, children }: { readonly children?: Items } & Placed) {
	const { gap } = useSizes();
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			{inOrder(children).map((child, index) => (
				<frame
					key={`Half${index}`}
					Position={new UDim2(index * 0.5, index === 0 ? 0 : gap / 2, 0, 0)}
					Size={new UDim2(0.5, -gap / 2, 0, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					{child}
				</frame>
			))}
		</frame>
	);
}
