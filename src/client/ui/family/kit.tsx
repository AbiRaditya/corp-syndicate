/** The few building blocks every screen is made of: paper, print, typing, handwriting, and the Boss's red pencil. */

import React from "@rbxts/react";
import { DeskContext } from "client/ui/family/desk";
import {
	BODY,
	BRICK,
	CREAM,
	HAND,
	HEADING,
	INK,
	MANILA,
	PAPER,
	RED,
	STRONG,
	Surface,
	SurfaceContext,
	Tone,
	TOPBAR,
	TYPED,
	useSizes,
	useSurface,
} from "client/ui/family/theme";
import { drawn, lay, stamp } from "client/ui/motion";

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

/** Whatever hangs or lies a little in front of something else. */
export function Shadow({ near = false }: { readonly near?: boolean }) {
	return (
		<uishadow
			Color={new Color3(0, 0, 0)}
			Transparency={near ? 0.62 : 0.45}
			BlurRadius={new UDim(0, near ? 6 : 18)}
			Offset={UDim2.fromOffset(0, near ? 2 : 8)}
		/>
	);
}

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

/** One shape in a drawing. Placed by shares of the picture, so it fits any screen. */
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

// ── Words ──────────────────────────────────────────────────────────────────

/** Print, print that matters, letters as on a sign, the typewriter, and somebody's own hand. */
type Face = "body" | "strong" | "heading" | "typed" | "hand";
type Height = "small" | "body" | "heading" | "title" | "page" | "figure";
const FACES: Record<Face, Font> = { body: BODY, strong: STRONG, heading: HEADING, typed: TYPED, hand: HAND };
/** Sign letters sit high in their line, and the pen needs more room between lines. */
const DROP: Partial<Record<Face, number>> = { heading: 0.16, typed: 0.08 };

interface TextProps extends Placed {
	readonly text: string;
	readonly face?: Face;
	/** One of the sizes, or pixels. */
	readonly size?: Height | number;
	readonly tone?: Tone;
	readonly center?: boolean;
	readonly right?: boolean;
	/** One line, cut off with dots when it is too long. */
	readonly cut?: boolean;
}

export function Text({ text, face = "body", size = "body", tone = "text", center, right, cut, order }: TextProps) {
	const sizes = useSizes();
	const surface = useSurface();
	const tall = typeIs(size, "number") ? size : sizes[size];
	const drop = math.floor(tall * (DROP[face] ?? 0));
	return (
		<textlabel
			LayoutOrder={order}
			Size={cut === true ? new UDim2(1, 0, 0, tall + drop) : UDim2.fromScale(1, 0)}
			AutomaticSize={cut === true ? Enum.AutomaticSize.None : Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			FontFace={FACES[face]}
			Text={text}
			TextColor3={surface[tone]}
			TextSize={tall}
			TextWrapped={cut !== true}
			TextTruncate={cut === true ? Enum.TextTruncate.AtEnd : Enum.TextTruncate.None}
			TextXAlignment={
				center === true
					? Enum.TextXAlignment.Center
					: right === true
						? Enum.TextXAlignment.Right
						: Enum.TextXAlignment.Left
			}
			TextYAlignment={Enum.TextYAlignment.Top}
		>
			{drop > 0 && <uipadding PaddingTop={new UDim(0, drop)} />}
		</textlabel>
	);
}

type WordsProps = Omit<TextProps, "face">;

/** Letters as on a shop front. */
export function Heading(props: WordsProps) {
	return <Text size="heading" {...props} face="heading" />;
}

/** What the next few lines are about, in small print. */
export function Kicker(props: Omit<WordsProps, "size">) {
	return <Text tone="faded" {...props} size="small" face="strong" />;
}

/** Less important, but still worth reading. */
export function Note(props: WordsProps) {
	return <Text tone="faded" size="small" {...props} />;
}

/** Filled in by whoever sat at the typewriter. */
export function Typed(props: WordsProps) {
	return <Text tone="written" size="figure" {...props} face="typed" />;
}

/** In somebody's own words, and their own hand. */
export function Quote(props: WordsProps) {
	return <Text tone="written" {...props} text={`“${props.text}”`} face="hand" />;
}

// ── The Boss's pencil ──────────────────────────────────────────────────────

const TICK: ReadonlyArray<Vector2> = [
	new Vector2(0.02, 0.56),
	new Vector2(0.14, 0.7),
	new Vector2(0.27, 0.92),
	new Vector2(0.4, 0.62),
	new Vector2(0.62, 0.3),
	new Vector2(0.98, 0.02),
];
const STROKE: ReadonlyArray<Vector2> = [
	new Vector2(0, 0.7),
	new Vector2(0.24, 0.42),
	new Vector2(0.5, 0.5),
	new Vector2(0.78, 0.3),
	new Vector2(1, 0.34),
];
const MARKS = { tick: TICK, stroke: STROKE };

/** A line drawn by hand, as large as whatever it is in: a tick beside a name, or a stroke under a word. */
export function Pencil({
	mark,
	thick,
	color,
}: {
	readonly mark: keyof typeof MARKS;
	readonly thick?: number;
	/** Chalk, on dark cloth. */
	readonly color?: Color3;
}) {
	const { compact } = useSizes();
	const { pencil } = useSurface();
	const line = React.useRef<Path2D>();
	React.useEffect(() => (line.current !== undefined ? drawn(line.current, MARKS[mark]) : undefined), [mark]);
	return <path2d ref={line} Color3={color ?? pencil} Thickness={thick ?? (compact ? 3 : 4)} ZIndex={5} />;
}

/** The stroke under what is picked. Never only a color. */
export function Underline({ inset = 0 }: { readonly inset?: number }) {
	return (
		<frame
			key="Picked"
			AnchorPoint={new Vector2(0, 1)}
			Position={new UDim2(0, inset, 1, -3)}
			Size={new UDim2(1, -inset * 2, 0, 8)}
			BackgroundTransparency={1}
		>
			<Pencil mark="stroke" />
		</frame>
	);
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

/** Puts everything inside on another surface, such as paper. */
export function On({ surface, children }: { readonly surface: Surface; readonly children?: React.ReactNode }) {
	return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

/** How something lies there: part of the page, on a slip of its own, marked by the Boss, or a warning. */
export type Shade = "quiet" | "panel" | "picked" | "warning";

interface CardProps extends StackProps {
	readonly shade?: Shade;
}

/** One subject in a list. Only what is picked or wrong gets paper of its own. */
export function Card({ gap = 4, order, shade = "quiet", children }: CardProps) {
	const { pad } = useSizes();
	const surface = useSurface();
	const quiet = shade === "quiet";
	const marked = shade === "picked" || shade === "warning";
	return (
		<On surface={quiet ? surface : PAPER}>
			<frame
				LayoutOrder={order}
				Size={UDim2.fromScale(1, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundColor3={surface.dark ? MANILA : PAPER.track}
				BackgroundTransparency={quiet ? 1 : surface.dark ? 0 : 0.5}
				BorderSizePixel={0}
			>
				{quiet ? (
					<frame
						key="Line"
						Size={new UDim2(1, 0, 0, 1)}
						BackgroundColor3={surface.line}
						BackgroundTransparency={0.4}
						BorderSizePixel={0}
					/>
				) : (
					surface.dark && <Shadow key="Shadow" near={true} />
				)}
				{marked && <frame key="Mark" Size={new UDim2(0, 5, 1, 0)} BackgroundColor3={RED} BorderSizePixel={0} />}
				<frame
					key="Contents"
					Size={UDim2.fromScale(1, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					<Pad x={quiet ? 0 : pad} y={math.floor(pad * (quiet ? 0.5 : 0.8))} />
					<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap)} />
					{inOrder(children)}
				</frame>
			</frame>
		</On>
	);
}

/** Something that can go wrong. Never only a color: the words say what. */
export function Warning({ title, text, order }: { readonly title?: string; readonly text: string } & Placed) {
	return (
		<Card order={order} shade="warning" gap={2}>
			{title !== undefined && <Text text={title} face="strong" />}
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
	return <frame LayoutOrder={order} Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={line} BorderSizePixel={0} />;
}

/** One or two words about a state: available, owned, locked. */
export function Tag({ text, tone = "good", order }: { readonly text: string; readonly tone?: Tone } & Placed) {
	const { small } = useSizes();
	const surface = useSurface();
	return (
		<textlabel
			LayoutOrder={order}
			Size={UDim2.fromOffset(0, small + 4)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={text}
			TextColor3={surface[tone]}
			TextSize={small}
		/>
	);
}

// ── Buttons ────────────────────────────────────────────────────────────────

interface ButtonProps extends Placed {
	readonly text: string;
	readonly onPress: () => void;
	/** Red is for the one decision of a screen. */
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

/** How thick the enamel of the main button is. */
const LIP = 3;

export function Button({ text, onPress, kind = "plain", why, disabled, sends = false, width, order }: ButtonProps) {
	const { tap, compact, pad, body, zoom } = useSizes();
	const surface = useSurface();
	const desk = React.useContext(DeskContext);
	const plate = React.useRef<TextButton>();
	const waiting = sends && desk?.waiting === true;
	const off = disabled === true || why !== undefined || waiting;
	const main = kind === "main" && !off;
	const picked = kind === "picked";
	const words = width === "text";
	const size = compact ? body + 1 : body + 3;
	const across = typeIs(width, "number") ? new UDim(0, width) : words ? new UDim(0, 0) : new UDim(1, 0);
	const face = (
		<textbutton
			key="Face"
			ref={plate}
			Size={new UDim2(across, new UDim(0, tap))}
			AutomaticSize={words ? Enum.AutomaticSize.X : Enum.AutomaticSize.None}
			BackgroundColor3={main ? RED : surface.plain}
			BackgroundTransparency={off ? 1 : 0}
			BorderSizePixel={0}
			Active={!off}
			AutoButtonColor={!off}
			FontFace={HEADING}
			Text={waiting ? "One moment" : text}
			TextColor3={main ? CREAM : surface.text}
			TextTransparency={off ? 0.45 : 0}
			TextSize={size}
			TextWrapped={!words}
			TextScaled={!words}
			LayoutOrder={why === undefined ? order : 1}
			Event={{
				Activated: () => {
					if (off) return;
					if (kind === "main" && plate.current !== undefined) stamp(plate.current);
					onPress();
				},
			}}
		>
			<uicorner CornerRadius={new UDim(0, 2)} />
			<uipadding
				PaddingLeft={new UDim(0, words ? pad + 4 : 6)}
				PaddingRight={new UDim(0, words ? pad + 4 : 6)}
				PaddingTop={new UDim(0, math.floor(size * 0.2))}
			/>
			{/* Long words on a narrow button get smaller instead of spilling over. The limit is in pixels of the screen. */}
			{!words && <uitextsizeconstraint MaxTextSize={math.floor(size * zoom)} MinTextSize={12} />}
			{main && <uishadow Color={BRICK} BlurRadius={new UDim(0, 0)} Offset={UDim2.fromOffset(0, LIP)} />}
			{picked && <Underline key="Picked" />}
		</textbutton>
	);
	if (why === undefined) return face;
	return (
		<Stack order={order} gap={3}>
			{face}
			<Text text={why} size="small" tone="bad" center={width === undefined} />
		</Stack>
	);
}

/** Words to tap, for something that is not the point of the screen. */
export function Link({
	text,
	onPress,
	right = false,
	order,
}: {
	readonly text: string;
	readonly onPress: () => void;
	readonly right?: boolean;
} & Placed) {
	const { body, tap } = useSizes();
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
			TextSize={body}
			TextXAlignment={right ? Enum.TextXAlignment.Right : Enum.TextXAlignment.Left}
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
	/** Lines go all the way to the edges. */
	readonly flush?: boolean;
}

/** Everything a page shows, scrolling when it does not fit. */
export function Scroll({ children, keep, gap, flush = false }: ScrollProps) {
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
	// A list that takes the place of another one can be seen but not pressed until it has been moved once.
	React.useEffect(() => {
		const frame = ref.current;
		if (frame === undefined) return;
		frame.Position = UDim2.fromOffset(0, 1);
		const thread = task.delay(0, () => (frame.Position = UDim2.fromOffset(0, 0)));
		return () => task.cancel(thread);
	}, []);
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
			{!flush && (
				<uipadding
					PaddingLeft={new UDim(0, 2)}
					PaddingRight={new UDim(0, 9)}
					PaddingTop={new UDim(0, 2)}
					PaddingBottom={new UDim(0, 8)}
				/>
			)}
			<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap ?? sizes.gap)} />
			{inOrder(children)}
		</scrollingframe>
	);
}

interface DialogProps {
	readonly children?: Items;
	readonly width?: number;
	readonly warning?: boolean;
	/** Always in view under the scrolling part. */
	readonly footer: Items;
}

const FOOTER_GAP = 10;
const MARGIN = 2;

/** A sheet of paper put down on top of everything. Tapping outside does nothing, so it cannot be closed by accident. */
export function Dialog({ children, width = 460, warning = false, footer }: DialogProps) {
	const sizes = useSizes();
	const sheet = React.useRef<Frame>();
	const [contentHeight, setContentHeight] = React.useState(0);
	const [footerHeight, setFooterHeight] = React.useState(0);
	const { screen, zoom } = sizes;
	const inset = sizes.pad + (sizes.compact ? 2 : 8);
	const wide = math.min(sizes.compact ? width : width * 1.3, screen.X - 24);
	const wanted = contentHeight + MARGIN * 2 + footerHeight + inset * 2 + FOOTER_GAP;
	const tall = math.min(wanted, screen.Y - TOPBAR - 8);
	React.useEffect(() => {
		if (sheet.current !== undefined) lay(sheet.current, new Vector2(0, 26), -1.5);
	}, []);
	return (
		<On surface={PAPER}>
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
					BackgroundColor3={INK}
					BackgroundTransparency={0.35}
					BorderSizePixel={0}
				/>
				<frame
					key="Place"
					AnchorPoint={new Vector2(0.5, 0)}
					Position={new UDim2(0.5, 0, 0, math.max(TOPBAR, math.floor((screen.Y - tall) / 2)))}
					Size={UDim2.fromOffset(wide, tall)}
					BackgroundTransparency={1}
					ZIndex={2}
				>
					<frame
						key="Panel"
						ref={sheet}
						Size={UDim2.fromScale(1, 1)}
						BackgroundColor3={MANILA}
						BorderSizePixel={0}
					>
						<Shadow />
						{warning && (
							<frame
								key="Warning"
								Size={new UDim2(1, 0, 0, 6)}
								BackgroundColor3={RED}
								BorderSizePixel={0}
							/>
						)}
						<frame
							key="Written"
							Position={UDim2.fromOffset(inset, inset)}
							Size={new UDim2(1, -inset * 2, 1, -inset * 2)}
							BackgroundTransparency={1}
						>
							<scrollingframe
								key="Content"
								Size={new UDim2(1, 0, 1, -footerHeight - FOOTER_GAP)}
								BackgroundTransparency={1}
								BorderSizePixel={0}
								ScrollBarThickness={4}
								ScrollBarImageColor3={PAPER.faded}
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
