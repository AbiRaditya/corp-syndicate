/** The few building blocks every screen is made of. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { DeskContext } from "client/ui/family/desk";
import {
	BODY,
	BRASS,
	CORAL,
	CREAM,
	EDGE,
	FADED,
	FIGURES,
	GLOW,
	HEADING,
	INK,
	LIP,
	PANEL,
	PINE,
	ROOM,
	RUST,
	SPOKEN,
	STRONG,
	Surface,
	SurfaceContext,
	Tone,
	TOPBAR,
	useSizes,
	useSurface,
} from "client/ui/family/theme";

/** `false` leaves something out, so a screen can write `condition && <Thing />`. */
export type Items = React.Element | false | undefined | ReadonlyArray<Items>;

/** Anything placed in a Stack gets its place in the order this way. */
export interface Placed {
	readonly order?: number;
}

/** Number the children so they stay in the order they are written. */
export function inOrder(children: Items): Array<React.Element> {
	const out = new Array<React.Element>();
	const add = (item: Items) => {
		if (item === undefined || item === false) return;
		if (React.isValidElement(item)) {
			const order = out.size() + 1;
			const key = item.key !== undefined ? item.key : `Item${order}`;
			// Plain Roblox elements take the engine's own name for it.
			const place = typeIs(item.type, "string") ? { LayoutOrder: order, key } : { order, key };
			out.push(React.cloneElement(item as React.ReactElement<object>, place));
			return;
		}
		for (const each of item as ReadonlyArray<Items & defined>) add(each);
	};
	add(children);
	return out;
}

export function Round({ radius = 5 }: { readonly radius?: number }) {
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

export function Outline({ color = EDGE, thickness = 1 }: { readonly color?: Color3; readonly thickness?: number }) {
	return <uistroke Color={color} Thickness={thickness} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />;
}

// ── Words ──────────────────────────────────────────────────────────────────

type Face = "body" | "strong" | "heading" | "figure" | "spoken";
type Height = "small" | "body" | "heading" | "title" | "page" | "figure";
const FACES: Record<Face, Font> = {
	body: BODY,
	strong: STRONG,
	heading: HEADING,
	figure: FIGURES,
	spoken: SPOKEN,
};

interface TextProps extends Placed {
	readonly text: string;
	readonly face?: Face;
	readonly size?: Height;
	readonly tone?: Tone;
	readonly center?: boolean;
	/** One line, cut off with dots when it is too long. */
	readonly cut?: boolean;
}

export function Text({ text, face = "body", size = "body", tone = "text", center = false, cut, order }: TextProps) {
	const sizes = useSizes();
	const surface = useSurface();
	return (
		<textlabel
			LayoutOrder={order}
			Size={cut === true ? new UDim2(1, 0, 0, sizes[size]) : UDim2.fromScale(1, 0)}
			AutomaticSize={cut === true ? Enum.AutomaticSize.None : Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			FontFace={FACES[face]}
			Text={text}
			TextColor3={surface[tone]}
			TextSize={sizes[size]}
			TextWrapped={cut !== true}
			TextTruncate={cut === true ? Enum.TextTruncate.AtEnd : Enum.TextTruncate.None}
			TextXAlignment={center ? Enum.TextXAlignment.Center : Enum.TextXAlignment.Left}
			TextYAlignment={Enum.TextYAlignment.Top}
		/>
	);
}

type WordsProps = Omit<TextProps, "face">;

/** Tall and narrow capitals. */
export function Heading(props: WordsProps) {
	return <Text size="heading" {...props} text={capitals(props.text)} face="heading" />;
}

/** "FAMILY / 5 OF 6 SEATS", over a heading. */
export function Kicker(props: Omit<WordsProps, "size">) {
	return <Text tone="accent" {...props} text={capitals(props.text)} size="figure" face="figure" />;
}

/** Less important, but still worth reading. */
export function Note(props: WordsProps) {
	return <Text tone="faded" size="small" {...props} />;
}

export function Quote(props: WordsProps) {
	return <Text {...props} text={`“${props.text}”`} face="spoken" />;
}

// ── Putting things together ────────────────────────────────────────────────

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

export type Shade = "panel" | "picked" | "warning" | "quiet";
const SHADES: Record<Shade, { readonly fill: Color3; readonly edge: Color3 }> = {
	panel: { fill: PINE, edge: EDGE },
	picked: { fill: GLOW, edge: BRASS },
	warning: { fill: RUST, edge: CORAL },
	quiet: { fill: PANEL, edge: Color3.fromRGB(52, 70, 66) },
};

/** Pine cloth under a lamp: a little lighter where the light falls. */
export function Sheen({ rotation = 35 }: { readonly rotation?: number }) {
	return (
		<uigradient Rotation={rotation} Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(176, 186, 182))} />
	);
}

interface CardProps extends StackProps {
	readonly shade?: Shade;
}

export function Card({ gap = 4, order, shade = "quiet", children }: CardProps) {
	const sizes = useSizes();
	const { fill, edge } = SHADES[shade];
	const warning = shade === "warning";
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={fill}
			BorderSizePixel={0}
		>
			<Round />
			<Sheen />
			<Outline color={edge} thickness={shade === "picked" ? 2 : 1} />
			<Pad x={sizes.pad} y={math.floor(sizes.pad * (warning ? 0.7 : 0.9))} />
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap)} />
			{inOrder(children)}
		</frame>
	);
}

/** Something that can go wrong. Never only a color: the words say what. */
export function Warning({ title, text, order }: { readonly title?: string; readonly text: string } & Placed) {
	return (
		<Card order={order} shade="warning" gap={2}>
			{title !== undefined && <Text text={title} face="strong" size="small" />}
			<Text text={text} size="small" />
		</Card>
	);
}

interface ColumnsProps extends Placed {
	readonly count: number;
	/** Shares of the width, when they are not all the same. */
	readonly shares?: ReadonlyArray<number>;
	readonly gap?: number;
	readonly children?: Items;
}

/** Side by side, wrapping onto as many rows as needed. */
export function Columns({ count, shares, gap, order, children }: ColumnsProps) {
	const sizes = useSizes();
	const between = gap ?? sizes.gap;
	const rows = new Array<Array<React.Element>>();
	inOrder(children).forEach((item, index) => {
		if (index % count === 0) rows.push([]);
		rows[rows.size() - 1].push(item);
	});
	return (
		<Stack order={order} gap={between}>
			{rows.map((row, rowIndex) => (
				<Line key={`Row${rowIndex}`} gap={between}>
					{row.map((item, index) => {
						const share = shares?.[index] ?? 1 / count;
						return (
							<Cell key={`Cell${index}`} width={new UDim(share, -between * (count - 1) * share)}>
								{item}
							</Cell>
						);
					})}
				</Line>
			))}
		</Stack>
	);
}

interface LineProps extends Placed {
	readonly gap?: number;
	readonly center?: boolean;
	readonly children?: Items;
}

/** Left to right, as tall as its tallest item. */
export function Line({ gap, center = false, order, children }: LineProps) {
	const sizes = useSizes();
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
				VerticalAlignment={center ? Enum.VerticalAlignment.Center : Enum.VerticalAlignment.Top}
				Padding={new UDim(0, gap ?? sizes.gap)}
			/>
			{inOrder(children)}
		</frame>
	);
}

function Cell({ width, order, children }: { readonly width: UDim; readonly children?: Items } & Placed) {
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(width, new UDim(0, 0))}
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
	readonly gap?: number;
	readonly children?: Items;
}

/** A picture or button beside text that fills the rest of the line. */
export function Beside({ side, sideWidth, after = false, gap = 2, order, children }: BesideProps) {
	const sizes = useSizes();
	return (
		<Line order={order} center={true}>
			{[
				!after && (
					<Cell key="Side" width={new UDim(0, sideWidth)}>
						{side}
					</Cell>
				),
				<Cell key="Main" width={new UDim(1, -sideWidth - sizes.gap)}>
					<Stack gap={gap}>{children}</Stack>
				</Cell>,
				after && (
					<Cell key="SideAfter" width={new UDim(0, sideWidth)}>
						{side}
					</Cell>
				),
			]}
		</Line>
	);
}

/** A thin line between two subjects. */
export function Rule({ order }: Placed) {
	const { line } = useSurface();
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={line} BorderSizePixel={0}>
			<uigradient Transparency={new NumberSequence(0.35)} />
		</frame>
	);
}

/** A small stamped label. Available, owned, locked: always in words. */
export function Tag({ text, tone = "good", order }: { readonly text: string; readonly tone?: Tone } & Placed) {
	const { figure, compact } = useSizes();
	const surface = useSurface();
	const color = surface[tone];
	return (
		<textlabel
			LayoutOrder={order}
			Size={UDim2.fromOffset(0, figure + (compact ? 9 : 14))}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundColor3={color}
			BackgroundTransparency={0.86}
			BorderSizePixel={0}
			FontFace={FIGURES}
			Text={capitals(text)}
			TextColor3={color}
			TextSize={figure}
		>
			<Round radius={2} />
			<Outline color={color} />
			<Pad x={compact ? 7 : 10} y={0} />
		</textlabel>
	);
}

// ── Buttons ────────────────────────────────────────────────────────────────

interface ButtonProps extends Placed {
	readonly text: string;
	readonly onPress: () => void;
	/** Brass is for the one main decision. */
	readonly kind?: "main" | "plain" | "picked";
	/** Why it cannot be pressed now, and what to do about it. Shown under the button. */
	readonly why?: string;
	/** For when the reason is already written beside it. */
	readonly disabled?: boolean;
	/** Asks the server for something, so it waits for the last answer first. */
	readonly sends?: boolean;
	/** Pixels, as wide as its words, or the full width when left out. */
	readonly width?: number | "text";
}

const BRASS_SHINE = new ColorSequence(Color3.fromRGB(255, 219, 138), Color3.fromRGB(255, 174, 74));
/** The dark edge under a brass plate. */
const LIP_HEIGHT = 3;

export function Button({ text, onPress, kind = "plain", why, disabled, sends = false, width, order }: ButtonProps) {
	const { tap, compact, pad, body } = useSizes();
	const desk = React.useContext(DeskContext);
	const waiting = sends && desk?.waiting === true;
	const off = disabled === true || why !== undefined || waiting;
	const brass = kind === "main" && !off;
	const picked = kind === "picked";
	const size = compact ? body + 3 : body + 5;
	const across = typeIs(width, "number") ? new UDim(0, width) : width === "text" ? new UDim(0, 0) : new UDim(1, 0);
	const face = (
		<textbutton
			key="Face"
			Size={new UDim2(across, new UDim(0, tap))}
			AutomaticSize={width === "text" ? Enum.AutomaticSize.X : Enum.AutomaticSize.None}
			BackgroundColor3={brass ? new Color3(1, 1, 1) : picked ? GLOW : INK}
			BackgroundTransparency={off ? 0.55 : 0}
			BorderSizePixel={0}
			Active={!off}
			AutoButtonColor={!off}
			FontFace={HEADING}
			Text={capitals(waiting ? "One moment" : text)}
			TextColor3={brass ? Color3.fromRGB(34, 26, 14) : off ? FADED : picked ? BRASS : CREAM}
			TextSize={size}
			TextWrapped={width !== "text"}
			TextScaled={width !== "text"}
			LayoutOrder={why === undefined ? order : 1}
			Event={{
				Activated: () => {
					if (!off) onPress();
				},
			}}
		>
			<Round radius={4} />
			<Pad x={width === "text" ? pad + (compact ? 6 : 8) : 6} y={width === "text" ? 0 : 3} />
			{/* Long words on a narrow button get smaller instead of spilling over. */}
			{width !== "text" && <uitextsizeconstraint MaxTextSize={size} MinTextSize={12} />}
			{brass ? (
				<uigradient Rotation={90} Color={BRASS_SHINE} />
			) : (
				<Outline color={picked ? BRASS : off ? EDGE.Lerp(INK, 0.4) : Color3.fromRGB(116, 134, 124)} />
			)}
		</textbutton>
	);
	if (why !== undefined) {
		return (
			<Stack order={order} gap={3}>
				{face}
				<Text text={why} size="small" tone="bad" center={width === undefined} />
			</Stack>
		);
	}
	if (!brass) return face;
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(across, new UDim(0, tap))}
			AutomaticSize={width === "text" ? Enum.AutomaticSize.X : Enum.AutomaticSize.None}
			BackgroundTransparency={1}
		>
			<frame
				key="Lip"
				Position={UDim2.fromOffset(0, LIP_HEIGHT)}
				Size={UDim2.fromScale(1, 1)}
				BackgroundColor3={LIP}
				BorderSizePixel={0}
			>
				<Round radius={4} />
			</frame>
			{face}
		</frame>
	);
}

/** Words to tap, for something that is not the point of the screen. */
export function Link({ text, onPress, order }: { readonly text: string; readonly onPress: () => void } & Placed) {
	const { small, tap } = useSizes();
	const { accent } = useSurface();
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, tap)}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={`<u>${text}</u>`}
			RichText={true}
			TextColor3={accent}
			TextSize={small + 1}
			TextXAlignment={Enum.TextXAlignment.Right}
			Event={{ Activated: onPress }}
		/>
	);
}

// ── Scrolling and dialogs ──────────────────────────────────────────────────

interface ScrollProps {
	readonly children?: Items;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
	readonly gap?: number;
}

/** Everything a page shows, scrolling when it does not fit. */
export function Scroll({ children, keep, gap }: ScrollProps) {
	const sizes = useSizes();
	const surface = useSurface();
	const kept = React.useContext(DeskContext)?.kept;
	const ref = React.useRef<ScrollingFrame>();
	const name = `scroll ${keep}`;
	React.useEffect(() => {
		const before = keep !== undefined ? (kept?.get(name) as number | undefined) : undefined;
		if (before === undefined) return;
		// Its contents have to be laid out before there is anywhere to scroll to.
		const thread = task.delay(0.05, () => {
			if (ref.current !== undefined) ref.current.CanvasPosition = new Vector2(0, before);
		});
		return () => task.cancel(thread);
	}, [name]);
	return (
		<scrollingframe
			ref={ref}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			BorderSizePixel={0}
			ScrollBarThickness={4}
			ScrollBarImageColor3={surface.faded}
			ScrollingDirection={Enum.ScrollingDirection.Y}
			AutomaticCanvasSize={Enum.AutomaticSize.Y}
			CanvasSize={UDim2.fromOffset(0, 0)}
			Change={{
				CanvasPosition: (frame) => {
					if (keep !== undefined) kept?.set(name, frame.CanvasPosition.Y);
				},
			}}
		>
			<uipadding
				PaddingLeft={new UDim(0, 2)}
				PaddingRight={new UDim(0, 9)}
				PaddingTop={new UDim(0, 2)}
				PaddingBottom={new UDim(0, 8)}
			/>
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap ?? sizes.gap)} />
			{inOrder(children)}
		</scrollingframe>
	);
}

/** Puts everything inside on another surface, such as paper. */
export function On({ surface, children }: { readonly surface: Surface; readonly children?: React.ReactNode }) {
	return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

interface DialogProps {
	readonly children?: Items;
	readonly width?: number;
	readonly warning?: boolean;
	/** Always in view under the scrolling part. */
	readonly footer: Items;
}

const FOOTER_GAP = 10;
/** Outlines are drawn just outside a card, where scrolling would cut them off. */
const MARGIN = 2;

/** A panel over everything else. Tapping outside does nothing, so it cannot be closed by accident. */
export function Dialog({ children, width = 460, warning = false, footer }: DialogProps) {
	const sizes = useSizes();
	const [contentHeight, setContentHeight] = React.useState(0);
	const [footerHeight, setFooterHeight] = React.useState(0);
	const { screen, zoom } = sizes;
	const wide = math.min(sizes.compact ? width : width * 1.3, screen.X - 24);
	const wanted = contentHeight + MARGIN * 2 + footerHeight + sizes.pad * 2 + FOOTER_GAP;
	const tall = math.min(wanted, screen.Y - TOPBAR - 8);
	return (
		<On surface={ROOM}>
			<textbutton
				Size={UDim2.fromScale(1, 1)}
				BackgroundTransparency={1}
				AutoButtonColor={false}
				Text=""
				ZIndex={10}
				Modal={true}
			>
				<frame
					key="Dark"
					Position={UDim2.fromScale(-0.5, -0.5)}
					Size={UDim2.fromScale(2, 2)}
					BackgroundColor3={Color3.fromRGB(6, 10, 10)}
					BackgroundTransparency={0.35}
					BorderSizePixel={0}
				/>
				<frame
					key="Panel"
					AnchorPoint={new Vector2(0.5, 0)}
					Position={new UDim2(0.5, 0, 0, math.max(TOPBAR, math.floor((screen.Y - tall) / 2)))}
					Size={UDim2.fromOffset(wide, tall)}
					BackgroundColor3={PINE}
					BorderSizePixel={0}
					ZIndex={2}
				>
					<Round />
					<Sheen rotation={60} />
					<Outline color={warning ? CORAL : BRASS} thickness={2} />
					<Pad x={sizes.pad} y={sizes.pad} />
					<scrollingframe
						key="Content"
						Size={new UDim2(1, 0, 1, -footerHeight - FOOTER_GAP)}
						BackgroundTransparency={1}
						BorderSizePixel={0}
						ScrollBarThickness={4}
						ScrollBarImageColor3={FADED}
						ScrollingDirection={Enum.ScrollingDirection.Y}
						CanvasSize={UDim2.fromOffset(0, contentHeight + MARGIN * 2)}
					>
						<uipadding
							PaddingLeft={new UDim(0, MARGIN)}
							PaddingRight={new UDim(0, 8)}
							PaddingTop={new UDim(0, MARGIN)}
							PaddingBottom={new UDim(0, MARGIN)}
						/>
						<uilistlayout
							SortOrder={Enum.SortOrder.LayoutOrder}
							Padding={new UDim(0, sizes.gap)}
							Change={{
								AbsoluteContentSize: (layout) =>
									setContentHeight(math.ceil(layout.AbsoluteContentSize.Y / zoom)),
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
						Change={{
							AbsoluteSize: (frame) => setFooterHeight(math.ceil(frame.AbsoluteSize.Y / zoom)),
						}}
					>
						<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, sizes.gap)} />
						{inOrder(footer)}
					</frame>
				</frame>
			</textbutton>
		</On>
	);
}

/** Two buttons of equal width, for the bottom of a dialog. */
export function Pair({ order, children }: { readonly children?: Items } & Placed) {
	return (
		<Columns order={order} count={2}>
			{children}
		</Columns>
	);
}
