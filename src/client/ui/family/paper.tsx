/** Receipts, quotes and records: sheets of paper on the wall, and the lines filled in on them. */

import React from "@rbxts/react";
import { Items, On, Placed, Scroll, Shadow, Stack, Text } from "client/ui/family/kit";
import { BODY, BRASS, MANILA, PAPER, STRONG, Surface, Tone, useSizes, useSurface } from "client/ui/family/theme";
import { lay } from "client/ui/motion";
import { Figure } from "shared/raid/raidText";

interface SheetProps {
	readonly color?: Color3;
	readonly surface?: Surface;
	/** Degrees. Nobody pins a slip up straight. */
	readonly turned?: number;
	readonly children?: React.ReactNode;
}

/** A sheet of paper that fills the room it is given. It is put down when it first shows. */
export function Sheet({ color = MANILA, surface = PAPER, turned = 0, children }: SheetProps) {
	const sheet = React.useRef<Frame>();
	React.useEffect(() => {
		if (sheet.current !== undefined) lay(sheet.current);
	}, []);
	return (
		<On surface={surface}>
			<frame
				ref={sheet}
				Size={UDim2.fromScale(1, 1)}
				Rotation={turned}
				BackgroundColor3={color}
				BorderSizePixel={0}
			>
				<Shadow />
				{children}
			</frame>
		</On>
	);
}

interface PaperProps extends Placed {
	readonly children?: Items;
	readonly gap?: number;
	readonly color?: Color3;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
}

/** A written page that scrolls when there is more on it. */
export function FullPaper({ children, gap = 6, color, keep }: PaperProps) {
	const { pad, compact } = useSizes();
	const room = pad + (compact ? 2 : 6);
	return (
		<Sheet color={color}>
			<frame
				key="Written"
				Position={UDim2.fromOffset(room, room)}
				Size={new UDim2(1, -room - (compact ? 5 : 12), 1, -room)}
				BackgroundTransparency={1}
			>
				<Scroll gap={gap} keep={keep}>
					{children}
				</Scroll>
			</frame>
		</Sheet>
	);
}

interface FactProps extends Placed {
	readonly label: string;
	/** What matters about it, in a few words. */
	readonly title?: string;
	/** And the rest of it. */
	readonly text?: string;
	readonly tone?: Tone;
	/** Something to change it with, and how wide that is. */
	readonly side?: React.Element;
	readonly sideWidth?: number;
}

/** One line of a form: what it asks in small print, and beside it what somebody filled in. */
export function Fact({ label, title, text, tone = "text", side, sideWidth = 0, order }: FactProps) {
	const { compact, narrow, small, body } = useSizes();
	const surface = useSurface();
	const asks = compact ? (narrow ? 62 : 74) : 128;
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			<frame key="Line" Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={surface.line} BorderSizePixel={0} />
			<frame
				key="Label"
				Position={UDim2.fromOffset(0, compact ? 7 : 13)}
				Size={UDim2.fromOffset(asks, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<Text text={label} size="small" tone="faded" />
			</frame>
			<frame
				key="Filled"
				Position={UDim2.fromOffset(asks, 0)}
				Size={new UDim2(1, -asks - sideWidth, 0, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<uipadding PaddingTop={new UDim(0, compact ? 6 : 11)} PaddingBottom={new UDim(0, compact ? 7 : 12)} />
				<Stack gap={1}>
					{title !== undefined && (
						<Text text={title} face="strong" size={compact ? body - 1 : body + 1} tone={tone} />
					)}
					{text !== undefined && <Text text={text} size={compact ? small : small + 1} tone="text" />}
				</Stack>
			</frame>
			{side !== undefined && (
				<frame
					key="Side"
					AnchorPoint={new Vector2(1, 0)}
					Position={new UDim2(1, 0, 0, compact ? -6 : 1)}
					Size={UDim2.fromOffset(sideWidth, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					{side}
				</frame>
			)}
		</frame>
	);
}

interface RowProps extends Placed {
	readonly label: string;
	readonly value: string;
	readonly tone?: Tone;
	/** What the lines above come to. */
	readonly sum?: boolean;
	/** The last one needs no line under it. */
	readonly bare?: boolean;
}

/** What it is on the left, how much on the right, and a line under it. */
export function Row({ label, value, tone = "text", sum = false, bare = false, order }: RowProps) {
	const { compact, small, body, heading } = useSizes();
	const surface = useSurface();
	const size = compact ? small + 1 : body;
	return (
		<Stack order={order} gap={compact ? 4 : 7}>
			<frame Size={UDim2.fromScale(1, 0)} AutomaticSize={Enum.AutomaticSize.Y} BackgroundTransparency={1}>
				<textlabel
					key="Label"
					Size={UDim2.fromScale(0.56, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					FontFace={sum ? STRONG : BODY}
					Text={label}
					TextColor3={surface.text}
					TextSize={size}
					TextWrapped={true}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				<textlabel
					key="Value"
					AnchorPoint={new Vector2(1, 0)}
					Position={UDim2.fromScale(1, 0)}
					Size={UDim2.fromScale(0.43, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					FontFace={STRONG}
					Text={value}
					TextColor3={surface[tone]}
					TextSize={sum ? heading : size}
					TextWrapped={true}
					TextXAlignment={Enum.TextXAlignment.Right}
				/>
			</frame>
			{!bare && <frame Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={surface.line} BorderSizePixel={0} />}
		</Stack>
	);
}

/** Price lists and results. */
export function Figures({ lines, order }: { readonly lines: ReadonlyArray<Figure> } & Placed) {
	const { compact } = useSizes();
	return (
		<Stack order={order} gap={compact ? 4 : 8}>
			{lines.map(({ label, amount, tone, sum }) => (
				<Row key={label} label={label} value={amount} tone={tone} sum={sum} />
			))}
		</Stack>
	);
}

/** Two large figures side by side: how it is, and how it will be. */
export function NowAndThen(props: {
	readonly now: readonly [string, string];
	readonly after: readonly [string, string];
	/** It gets worse, and says so. */
	readonly worse?: boolean;
	readonly order?: number;
}) {
	const { small, title } = useSizes();
	const half = ([label, value]: readonly [string, string], right: boolean) => (
		<frame
			key={right ? "After" : "Now"}
			Position={UDim2.fromScale(right ? 0.5 : 0, 0)}
			Size={UDim2.fromScale(0.5, 1)}
			BackgroundTransparency={1}
		>
			<Stack gap={2}>
				<Text text={label} size="small" tone="faded" />
				<Text
					text={value}
					face="heading"
					size="title"
					tone={right ? (props.worse === true ? "bad" : "good") : "text"}
					cut={true}
				/>
			</Stack>
		</frame>
	);
	return (
		<frame
			LayoutOrder={props.order}
			Size={new UDim2(1, 0, 0, small + math.floor(title * 1.3) + 4)}
			BackgroundTransparency={1}
		>
			{half(props.now, false)}
			{half(props.after, true)}
		</frame>
	);
}

interface BarProps extends Placed {
	/** 0 to 1. */
	readonly share: number;
	/** What would be added on top. */
	readonly more?: number;
	readonly height?: number;
	readonly tone?: Tone;
}

export function Bar({ share, more = 0, height = 7, tone = "good", order }: BarProps) {
	const surface = useSurface();
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, height)}
			BackgroundColor3={surface.track}
			BorderSizePixel={0}
		>
			{more > 0 && (
				<frame
					key="More"
					Size={UDim2.fromScale(math.min(1, share + more), 1)}
					BackgroundColor3={BRASS}
					BorderSizePixel={0}
				/>
			)}
			<frame key="Now" Size={UDim2.fromScale(share, 1)} BackgroundColor3={surface[tone]} BorderSizePixel={0} />
		</frame>
	);
}

/** Work done and work still to do, one box for each win. */
export function Steps(props: {
	readonly done: number;
	readonly need: number;
	readonly adds?: number;
	readonly order?: number;
}) {
	const { done, need, adds = 0, order } = props;
	const surface = useSurface();
	const steps = new Array<number>();
	for (let step = 1; step <= need; step++) steps.push(step);
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, 10)} BackgroundTransparency={1}>
			{steps.map((step) => (
				<frame
					key={`Step${step}`}
					Position={new UDim2((step - 1) / need, 0, 0, 0)}
					Size={new UDim2(1 / need, step === need ? 0 : -5, 1, 0)}
					BackgroundColor3={step <= done ? surface.good : step <= done + adds ? BRASS : surface.track}
					BorderSizePixel={0}
				/>
			))}
		</frame>
	);
}
