/** The few building blocks every page is made of: words, rows, switches and the one orange button. */

import React from "@rbxts/react";
import { DeskContext } from "client/ui/family/desk";
import { Icon, Panel, Plaque, plaqueHeight, Rim, Tick, Weight } from "client/ui/family/enamel";
import {
	BODY,
	BRASS,
	EMBER,
	ENAMEL,
	GAUGE,
	HEADING,
	HEADLINE,
	IGNITION,
	IVORY,
	MASTHEAD,
	NIGHT,
	PANEL,
	PETROL,
	SAID,
	STRONG,
	Surface,
	SurfaceContext,
	TOPBAR,
	Tone,
	useSizes,
	useSurface,
} from "client/ui/family/theme";
import { capitals, signWidth } from "client/ui/letters";
import { arrive, sink, SINK } from "client/ui/motion";
import { playTune } from "client/ui/tunes";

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

/** Print, print that matters, station names, amounts, and somebody's own words. */
type Face = "body" | "strong" | "heading" | "gauge" | "said" | "masthead" | "headline";
type Height = "small" | "body" | "heading" | "title" | "page" | "figure";
const FACES: Record<Face, Font> = {
	body: BODY,
	strong: STRONG,
	heading: HEADING,
	gauge: GAUGE,
	said: SAID,
	masthead: MASTHEAD,
	headline: HEADLINE,
};
const IN_CAPITALS: ReadonlySet<Face> = new Set<Face>(["heading", "headline"]);
/** Sign letters sit high in their line. */
const DROP = 0.16;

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
	const drop = face === "heading" ? math.floor(tall * DROP) : 0;
	return (
		<textlabel
			LayoutOrder={order}
			Size={cut === true ? new UDim2(1, 0, 0, tall + drop) : UDim2.fromScale(1, 0)}
			AutomaticSize={cut === true ? Enum.AutomaticSize.None : Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			FontFace={FACES[face]}
			Text={IN_CAPITALS.has(face) ? capitals(text) : text}
			TextColor3={surface[tone]}
			TextSize={tall}
			LineHeight={face === "headline" ? 0.82 : 1}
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
			{face === "heading" && <Weight size={tall} color={surface[tone]} />}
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

/** An amount, as on a gauge. */
export function Amount(props: WordsProps) {
	return <Text size="figure" {...props} face="gauge" />;
}

/** In somebody's own words. */
export function Quote(props: WordsProps) {
	return <Text {...props} text={`“${props.text}”`} face="said" />;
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

/** Puts everything inside on another surface, such as newsprint. */
export function On({ surface, children }: { readonly surface: Surface; readonly children?: React.ReactNode }) {
	return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

/** How something lies there: on the desk itself, in a well of its own, lit because it is chosen, or a warning. */
export type Shade = "quiet" | "panel" | "picked" | "warning";

interface CardProps extends StackProps {
	readonly shade?: Shade;
}

/** One subject in a list. */
export function Card({ gap = 4, order, shade = "quiet", children }: CardProps) {
	const { pad } = useSizes();
	const surface = useSurface();
	const quiet = shade === "quiet";
	const edge = shade === "warning" ? IGNITION : shade === "picked" ? BRASS : surface.line;
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={surface.dark ? ENAMEL : surface.track}
			BackgroundTransparency={quiet ? 1 : surface.dark ? 0.62 : 0.3}
			BorderSizePixel={0}
		>
			{quiet ? (
				<frame
					key="Line"
					Size={new UDim2(1, 0, 0, 1)}
					BackgroundColor3={surface.line}
					BackgroundTransparency={0.3}
					BorderSizePixel={0}
				/>
			) : (
				<Rim key="Rim" radius={14} color={edge} thick={shade === "panel" ? 1 : 2} />
			)}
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
	);
}

/** Something that can go wrong. Never only a color: a sign and the words say what. */
export function Warning({ title, text, order }: { readonly title?: string; readonly text: string } & Placed) {
	const { compact } = useSizes();
	const size = compact ? 20 : 26;
	return (
		<Card order={order} shade="warning" gap={2}>
			<Beside side={<Icon name="alarm" size={size} color={BRASS} />} sideWidth={size}>
				{title !== undefined && <Text text={title} face="strong" />}
				<Text text={text} size="small" />
			</Beside>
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
	/** Orange is for the one decision of a page. */
	readonly kind?: "main" | "plain" | "picked";
	/** Why it cannot be pressed now, and what to do about it. Shown under the button. */
	readonly why?: string;
	/** For when the reason is already written beside it. */
	readonly disabled?: boolean;
	/** Asks the server for something, so it waits for the last answer first. */
	readonly sends?: boolean;
	/** What it comes to, in a second line. Only on a tall one. */
	readonly under?: string;
	/** Taller than usual, for the one that starts the engine. */
	readonly tall?: number;
	/** Pixels, as wide as its words, or the full width when left out. */
	readonly width?: number | "text";
}

/** A capsule with a word on it. The orange one sinks over its plate like a starter, and a latch closes. */
export function Button({
	text,
	onPress,
	kind = "plain",
	why,
	disabled,
	sends = false,
	width,
	tall,
	under,
	order,
}: ButtonProps) {
	const { tap, compact, pad, body, zoom } = useSizes();
	const desk = React.useContext(DeskContext);
	const face = React.useRef<Frame>();
	const waiting = sends && desk?.waiting === true;
	const off = disabled === true || why !== undefined || waiting;
	const main = kind === "main" && !off;
	const picked = kind === "picked";
	const words = width === "text";
	const size = (compact ? body - 1 : body + (main ? 2 : 0)) + (tall !== undefined ? (compact ? 1 : 6) : 0);
	const said = capitals(waiting ? "One moment" : text);
	const sides = words ? pad + (compact ? 2 : main ? 10 : 4) : 0;
	const across = typeIs(width, "number")
		? new UDim(0, width)
		: words
			? new UDim(0, signWidth(said, size) + sides * 2)
			: new UDim(1, 0);
	const drop = math.floor(size * 0.17);
	const inset = compact || words ? 8 : 13;
	const button = (
		<textbutton
			key="Button"
			Size={new UDim2(across, new UDim(0, tall ?? tap))}
			BackgroundTransparency={1}
			Active={!off}
			AutoButtonColor={false}
			Text=""
			LayoutOrder={why === undefined ? order : 1}
			Event={{
				Activated: () => {
					if (off) return;
					if (face.current !== undefined) sink(face.current);
					playTune(main ? "latch" : "click");
					onPress();
				},
			}}
		>
			{main && (
				<frame
					key="Plate"
					Position={UDim2.fromOffset(0, SINK)}
					Size={new UDim2(1, 0, 1, -2)}
					BackgroundColor3={EMBER}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0.5, 0)} />
				</frame>
			)}
			<frame
				key="Face"
				ref={face}
				Size={new UDim2(1, 0, 1, -2)}
				BackgroundColor3={main || picked ? IGNITION : PETROL}
				BorderSizePixel={0}
			>
				<Rim color={off ? PANEL.line : main || picked ? BRASS : IVORY} double={main} thick={main ? 2 : 1.5} />
				<textlabel
					key="Word"
					Position={UDim2.fromOffset(inset, drop)}
					Size={new UDim2(1, -inset * 2, under !== undefined ? 0.6 : 1, -drop)}
					BackgroundTransparency={1}
					FontFace={HEADING}
					Text={said}
					TextColor3={off ? PANEL.faded : IVORY}
					TextTransparency={off ? 0.35 : 0}
					TextSize={size}
					TextScaled={!words}
					TextWrapped={!words}
					ZIndex={2}
				>
					{/* Long words on a narrow button get smaller instead of spilling over. The limit is in pixels of the screen. */}
					{!off && <Weight size={size} />}
					{!words && <uitextsizeconstraint MaxTextSize={math.floor(size * zoom)} MinTextSize={12} />}
				</textlabel>
				{under !== undefined && (
					<textlabel
						key="Under"
						Position={new UDim2(0, 14, 0.56, 0)}
						Size={new UDim2(1, -28, 0.3, 0)}
						BackgroundTransparency={1}
						FontFace={GAUGE}
						Text={under}
						TextColor3={off ? PANEL.faded : IVORY}
						TextSize={compact ? 17 : body + 2}
						TextTruncate={Enum.TextTruncate.AtEnd}
						ZIndex={2}
					/>
				)}
				{picked && <Tick key="Tick" size={compact ? 18 : 22} position={new UDim2(1, -6, 0, 3)} />}
			</frame>
		</textbutton>
	);
	if (why === undefined) return button;
	return (
		<Stack order={order} gap={3}>
			{button}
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
			Event={{
				Activated: () => {
					playTune("click");
					onPress();
				},
			}}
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
	/** On the plaque over the rim. */
	readonly title?: string;
	readonly width?: number;
	/** Always in view under the scrolling part. */
	readonly footer: Items;
}

const FOOTER_GAP = 12;
const MARGIN = 2;

/** A panel in front of everything. Tapping outside does nothing, so it cannot be closed by accident. */
export function Dialog({ children, title, width = 460, footer }: DialogProps) {
	const sizes = useSizes();
	const sheet = React.useRef<Frame>();
	const [contentHeight, setContentHeight] = React.useState(0);
	const [footerHeight, setFooterHeight] = React.useState(0);
	const { compact, heading, screen, zoom } = sizes;
	const inset = sizes.pad + (compact ? 4 : 8);
	const over = title !== undefined ? math.floor(heading * 0.8) : 0;
	const wide = math.min(compact ? width : width * 1.25, screen.X - 24);
	const wanted = contentHeight + MARGIN * 2 + footerHeight + inset * 2 + FOOTER_GAP + over;
	const tall = math.min(wanted, screen.Y - TOPBAR - 14);
	React.useEffect(() => {
		if (sheet.current !== undefined) arrive(sheet.current, new Vector2(0, 26));
	}, []);
	return (
		<On surface={PANEL}>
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
					BackgroundColor3={NIGHT}
					BackgroundTransparency={0.3}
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
					{/* Its place follows its contents, so only what is inside may move. */}
					<frame key="Sheet" ref={sheet} Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
						<Panel key="Panel">
							<frame
								key="Written"
								Position={UDim2.fromOffset(inset, inset + over)}
								Size={new UDim2(1, -inset * 2, 1, -inset * 2 - over)}
								BackgroundTransparency={1}
							>
								<scrollingframe
									key="Content"
									Size={new UDim2(1, 0, 1, -footerHeight - FOOTER_GAP)}
									BackgroundTransparency={1}
									BorderSizePixel={0}
									ScrollBarThickness={4}
									ScrollBarImageColor3={BRASS}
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
										AbsoluteSize: (frame) =>
											setFooterHeight(math.ceil(frame.AbsoluteSize.Y / zoom)),
									}}
								>
									<uilistlayout
										SortOrder={Enum.SortOrder.LayoutOrder}
										Padding={new UDim(0, sizes.gap)}
									/>
									{inOrder(footer)}
								</frame>
							</frame>
						</Panel>
						{title !== undefined && (
							<frame
								key="Title"
								AnchorPoint={new Vector2(0, 0.5)}
								Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
								BackgroundTransparency={1}
								ZIndex={3}
							>
								<Plaque text={title} />
							</frame>
						)}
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
