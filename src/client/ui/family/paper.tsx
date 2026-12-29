/** Receipts, quotes and records: what is written down on cream paper, or along the wall. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { Items, inOrder, On, Outline, Placed, Round, Scroll, Stack } from "client/ui/family/kit";
import { BODY, BRASS, FIGURES, HEADING, LIP, PAPER, STRONG, Tone, useSizes, useSurface } from "client/ui/family/theme";
import { Figure } from "shared/raid/raidText";

const SHEET = new ColorSequence(Color3.fromRGB(252, 243, 220), Color3.fromRGB(234, 219, 184));

/** The sheet itself, with the thin printed border. */
function Sheet() {
	const { compact } = useSizes();
	const inset = compact ? 4 : 8;
	return (
		<frame
			Position={UDim2.fromOffset(inset, inset)}
			Size={new UDim2(1, -inset * 2, 1, -inset * 2)}
			BackgroundTransparency={1}
			ZIndex={0}
		>
			<uistroke Color={PAPER.line} Thickness={1} />
		</frame>
	);
}

interface PaperProps extends Placed {
	readonly children?: Items;
	readonly gap?: number;
}

/** A slip of paper as long as what is on it. */
export function Slip({ children, gap = 6, order }: PaperProps) {
	const { pad, compact } = useSizes();
	const room = pad + (compact ? 4 : 8);
	return (
		<On surface={PAPER}>
			<frame
				LayoutOrder={order}
				Size={UDim2.fromScale(1, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundColor3={new Color3(1, 1, 1)}
				BorderSizePixel={0}
			>
				<Round radius={3} />
				<uigradient Rotation={40} Color={SHEET} />
				<Sheet />
				<frame
					key="Written"
					Size={UDim2.fromScale(1, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					<uipadding
						PaddingLeft={new UDim(0, room)}
						PaddingRight={new UDim(0, room)}
						PaddingTop={new UDim(0, room)}
						PaddingBottom={new UDim(0, room)}
					/>
					<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap)} />
					{inOrder(children)}
				</frame>
			</frame>
		</On>
	);
}

/** A page that fills the room it is given, and scrolls when there is more on it. */
export function FullPaper({ children, gap = 6, keep }: PaperProps & { readonly keep?: string }) {
	const { pad, compact } = useSizes();
	const room = pad + (compact ? 2 : 8);
	return (
		<On surface={PAPER}>
			<frame Size={UDim2.fromScale(1, 1)} BackgroundColor3={new Color3(1, 1, 1)} BorderSizePixel={0}>
				<Round radius={3} />
				<uigradient Rotation={40} Color={SHEET} />
				<Sheet />
				<frame
					key="Written"
					Position={UDim2.fromOffset(room, room)}
					Size={new UDim2(1, -room - (compact ? 7 : 14), 1, -room * 2)}
					BackgroundTransparency={1}
				>
					<Scroll gap={gap} keep={keep}>
						{children}
					</Scroll>
				</frame>
			</frame>
		</On>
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
					FontFace={sum ? HEADING : STRONG}
					Text={value}
					TextColor3={surface[tone]}
					TextSize={sum ? heading : size}
					TextWrapped={true}
					TextXAlignment={Enum.TextXAlignment.Right}
				/>
			</frame>
			{!bare && (
				<frame Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={surface.line} BorderSizePixel={0}>
					<uigradient Transparency={new NumberSequence(0.4)} />
				</frame>
			)}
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
	const { figure, title } = useSizes();
	const surface = useSurface();
	const half = ([label, value]: readonly [string, string], right: boolean) => (
		<frame
			key={right ? "After" : "Now"}
			AnchorPoint={new Vector2(right ? 1 : 0, 0)}
			Position={UDim2.fromScale(right ? 1 : 0, 0)}
			Size={UDim2.fromScale(0.49, 1)}
			BackgroundTransparency={1}
		>
			<textlabel
				key="Label"
				Size={new UDim2(1, 0, 0, figure)}
				BackgroundTransparency={1}
				FontFace={FIGURES}
				Text={capitals(label)}
				TextColor3={surface.accent}
				TextSize={figure}
				TextXAlignment={right ? Enum.TextXAlignment.Right : Enum.TextXAlignment.Left}
			/>
			<textlabel
				key="Value"
				Position={UDim2.fromOffset(0, figure + 2)}
				Size={new UDim2(1, 0, 0, title)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={capitals(value)}
				TextColor3={right ? (props.worse === true ? surface.bad : surface.good) : surface.text}
				TextSize={title}
				TextXAlignment={right ? Enum.TextXAlignment.Right : Enum.TextXAlignment.Left}
			/>
		</frame>
	);
	return (
		<frame LayoutOrder={props.order} Size={new UDim2(1, 0, 0, figure + title + 4)} BackgroundTransparency={1}>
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
				>
					<Round radius={2} />
					{step > done && step <= done + adds && <Outline color={LIP} />}
				</frame>
			))}
		</frame>
	);
}
