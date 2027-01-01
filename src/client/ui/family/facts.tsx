/** What is known, line by line: facts with their sign, figures and sums, bars, and the cutting from the Ledger. */

import React from "@rbxts/react";
import { Icon } from "client/ui/family/enamel";
import { inOrder, Items, On, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import {
	BODY,
	BRASS,
	GAUGE,
	NEWSPRINT,
	PETROL,
	PRINT,
	STRONG,
	Tone,
	useSizes,
	useSurface,
} from "client/ui/family/theme";
import { arrive } from "client/ui/motion";
import { IconName } from "client/ui/pictures";
import { Figure } from "shared/raid/raidText";

/** How much is missing at the torn corner, and the scraps along the tear: how far along it, how large, and how turned. */
const TORN = { compact: 30, large: 58 };
const SCRAPS: ReadonlyArray<readonly [along: number, size: number, turn: number]> = [
	...([
		[0.02, 0.2, 12],
		[0.14, 0.3, 70],
		[0.29, 0.2, 35],
		[0.4, 0.38, 20],
	] as const),
	...([
		[0.58, 0.24, 62],
		[0.7, 0.34, 8],
		[0.86, 0.22, 50],
		[0.97, 0.26, 28],
	] as const),
];

/** Cut out along a ruler, and then somebody was in a hurry: the upper left corner is torn off. */
function Torn() {
	const { compact } = useSizes();
	const size = compact ? TORN.compact : TORN.large;
	return (
		<React.Fragment>
			<frame
				key="Gone"
				AnchorPoint={new Vector2(0.5, 0.5)}
				Size={UDim2.fromOffset(size * math.sqrt(2), size * math.sqrt(2))}
				Rotation={45}
				BackgroundColor3={PETROL}
				BorderSizePixel={0}
			>
				{/* Only the half that lies on the paper. The other one would be a dark patch on the city. */}
				<uigradient
					Transparency={
						new NumberSequence([
							new NumberSequenceKeypoint(0, 1),
							new NumberSequenceKeypoint(0.49, 1),
							new NumberSequenceKeypoint(0.5, 0),
							new NumberSequenceKeypoint(1, 0),
						])
					}
				/>
			</frame>
			{SCRAPS.map(([along, share, turn], index) => (
				<frame
					key={`Scrap${index}`}
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromOffset(along * size + 3, (1 - along) * size + 3)}
					Size={UDim2.fromOffset(share * size, share * size)}
					Rotation={turn}
					BackgroundColor3={NEWSPRINT}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0.25, 0)} />
				</frame>
			))}
		</React.Fragment>
	);
}

interface CuttingProps extends Placed {
	readonly children?: Items;
	readonly gap?: number;
	/** Remembers how far it was scrolled, by this name. */
	readonly keep?: string;
	/** Degrees. Nobody tears out a story straight. */
	readonly turned?: number;
	/** All of it at once, for a sheet that lies askew: nothing turned is ever cut off at its edge. */
	readonly whole?: boolean;
}

/** Torn out of the Ironvale Ledger. The only paper left on the desk. It is fed out from under the desk. */
export function Cutting({ children, gap = 6, keep, turned = 0, whole = false }: CuttingProps) {
	const { pad, compact } = useSizes();
	const room = pad + (compact ? 0 : 8);
	const sheet = React.useRef<Frame>();
	React.useEffect(() => {
		if (sheet.current !== undefined) arrive(sheet.current, new Vector2(0, 90));
	}, []);
	return (
		<On surface={PRINT}>
			<frame
				ref={sheet}
				Size={UDim2.fromScale(1, 1)}
				Rotation={turned}
				BackgroundColor3={NEWSPRINT}
				BorderSizePixel={0}
			>
				<uishadow
					Color={new Color3(0, 0, 0)}
					Transparency={0.5}
					BlurRadius={new UDim(0, 16)}
					Offset={UDim2.fromOffset(0, 8)}
				/>
				{whole && <Torn />}
				<frame
					key="Written"
					Position={UDim2.fromOffset(room, room)}
					Size={new UDim2(1, -room - (whole ? room : compact ? 5 : 12), 1, whole ? -room * 2 : -room)}
					BackgroundTransparency={1}
				>
					{whole ? (
						<React.Fragment>
							<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, gap)} />
							{inOrder(children)}
						</React.Fragment>
					) : (
						<Scroll gap={gap} keep={keep}>
							{children}
						</Scroll>
					)}
				</frame>
			</frame>
		</On>
	);
}

interface FactProps extends Placed {
	readonly icon?: IconName;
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

/** One line of a record: its sign, what it is about in brass, and what is so. */
export function Fact({ icon, label, title, text, tone = "text", side, sideWidth = 0, order }: FactProps) {
	const { compact, narrow, small, body } = useSizes();
	const surface = useSurface();
	const sign = icon !== undefined ? (compact ? 26 : 44) : 0;
	const asks = (compact ? (narrow ? 94 : 100) : 176) + sign;
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
		>
			<frame
				key="Line"
				Size={new UDim2(1, 0, 0, 1)}
				BackgroundColor3={surface.text}
				BackgroundTransparency={0.6}
				BorderSizePixel={0}
			/>
			{icon !== undefined && (
				<Icon key="Sign" name={icon} size={compact ? 18 : 28} position={UDim2.fromOffset(0, compact ? 7 : 9)} />
			)}
			<frame
				key="Label"
				Position={UDim2.fromOffset(sign, compact ? 6 : 10)}
				Size={
					title === undefined && text === undefined
						? new UDim2(1, -sign - sideWidth, 0, 0)
						: UDim2.fromOffset(asks - sign, 0)
				}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<uipadding PaddingBottom={new UDim(0, compact ? 6 : 11)} />
				<Text text={label} face="heading" size={compact ? 15 : 23} tone="accent" />
			</frame>
			<frame
				key="Between"
				Position={new UDim2(0, asks - (compact ? 10 : 20), 0.24, 0)}
				Size={new UDim2(0, 1, 0.52, 0)}
				BackgroundColor3={surface.text}
				BackgroundTransparency={title === undefined && text === undefined ? 1 : 0.5}
				BorderSizePixel={0}
			/>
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
						<Text text={title} face="strong" size={compact ? body : body + 2} tone={tone} />
					)}
					{text !== undefined && <Text text={text} size={small} tone="faded" />}
				</Stack>
			</frame>
			{side !== undefined && (
				<frame
					key="Side"
					AnchorPoint={new Vector2(1, 0.5)}
					Position={new UDim2(1, 0, 0.5, 1)}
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
					FontFace={GAUGE}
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

export function Bar({ share, more = 0, height = 9, tone = "good", order }: BarProps) {
	const surface = useSurface();
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, height)}
			BackgroundColor3={surface.track}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0.5, 0)} />
			<uistroke Color={surface.line} Thickness={1} />
			{more > 0 && (
				<frame
					key="More"
					Size={UDim2.fromScale(math.min(1, share + more), 1)}
					BackgroundColor3={BRASS}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0.5, 0)} />
				</frame>
			)}
			<frame key="Now" Size={UDim2.fromScale(share, 1)} BackgroundColor3={surface[tone]} BorderSizePixel={0}>
				<uicorner CornerRadius={new UDim(0.5, 0)} />
			</frame>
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
