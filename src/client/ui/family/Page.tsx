/**
 * How every page lies on the desk: one panel with the name of the place in front of half a sun, what it is about in the
 * middle, and along its lower edge the way back, where else to go, and the one decision on the right.
 */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Button, inOrder, Items, Text } from "client/ui/family/kit";
import { Tabs, View } from "client/ui/family/Tabs";
import { PANEL, STRONG, Tone, useSizes } from "client/ui/family/theme";

export type { View } from "client/ui/family/Tabs";

interface PageProps {
	/** Left out when what is there says it already. */
	readonly title?: string;
	/** What else matters about the whole page, in small print beside the title. */
	readonly kicker?: string;
	readonly tag?: { readonly text: string; readonly tone?: Tone };
	/** Pages of the same subject, one tap apart. */
	readonly views?: ReadonlyArray<View>;
	readonly view?: string;
	readonly onView?: (id: string) => void;
	/** Buttons beside Back. */
	readonly left?: Items;
	/** The decision, on the right. */
	readonly right?: Items;
	/** Why the decision has to wait, and what to do about it. */
	readonly why?: string;
	/** Paying for this is possible, but leaves too little for somebody's life. */
	readonly caution?: string;
	/** Something worth knowing before deciding. */
	readonly note?: string;
	/** Something else than going back one page. */
	readonly onBack?: () => void;
	/** The stations themselves have nothing behind them. */
	readonly noBack?: boolean;
	readonly children?: React.ReactNode;
}

/** The whole page under the header, for whoever lays it out by itself. */
export function useDeskArea(): {
	readonly position: UDim2;
	readonly size: UDim2;
	readonly tall: number;
	readonly wide: number;
} {
	const { margin, band, compact, screen } = useSizes();
	const foot = compact ? 6 : 16;
	return {
		position: UDim2.fromOffset(margin, band),
		size: new UDim2(1, -margin * 2, 1, -band - foot),
		tall: screen.Y - band - foot,
		wide: screen.X - margin * 2,
	};
}

/** Small print on the line of the title. */
function Aside({
	text,
	tone,
	right = false,
}: {
	readonly text: string;
	readonly tone: Tone;
	readonly right?: boolean;
}) {
	const { small } = useSizes();
	return (
		<textlabel
			AnchorPoint={new Vector2(right ? 1 : 0, 0.5)}
			Position={UDim2.fromScale(right ? 1 : 0, 0.5)}
			Size={new UDim2(0.3, 0, 0, small * 2 + 6)}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={text}
			TextColor3={PANEL[tone]}
			TextSize={small}
			TextWrapped={true}
			TextXAlignment={right ? Enum.TextXAlignment.Right : Enum.TextXAlignment.Left}
		/>
	);
}

/** Back, where else to go, and the decision. The same line on every page. */
export function Dispatch({
	left,
	right,
	onBack,
	noBack,
	views,
	view,
	onView,
	room,
}: PageProps & { readonly room: number }) {
	const { tap, gap, zoom } = useSizes();
	const { back } = useDesk();
	const [rightWidth, setRightWidth] = React.useState(0);
	const [leftWidth, setLeftWidth] = React.useState(0);
	const row = (key: string, at: number, items: Items, onWide: (width: number) => void) => (
		<frame
			key={key}
			AnchorPoint={new Vector2(at, 0)}
			Position={UDim2.fromScale(at, 0)}
			Size={UDim2.fromScale(0, 1)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			Change={{ AbsoluteSize: (frame) => onWide(math.ceil(frame.AbsoluteSize.X / zoom)) }}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				SortOrder={Enum.SortOrder.LayoutOrder}
				Padding={new UDim(0, gap)}
			/>
			{inOrder(items)}
		</frame>
	);
	const begins = leftWidth > 0 ? leftWidth + gap : 0;
	const free = room - begins - (rightWidth > 0 ? rightWidth + gap : 0);
	const centered = rightWidth === 0 && leftWidth === 0;
	return (
		<frame Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1} ZIndex={5}>
			{row(
				"Left",
				0,
				[noBack !== true && <Button key="Back" text="Back" width="text" onPress={onBack ?? back} />, left],
				setLeftWidth,
			)}
			{row("Right", 1, right, setRightWidth)}
			{views !== undefined && (
				<frame
					key="Views"
					AnchorPoint={new Vector2(centered ? 0.5 : 0, 0)}
					Position={centered ? UDim2.fromScale(0.5, 0) : UDim2.fromOffset(begins, 0)}
					Size={UDim2.fromScale(0, 1)}
					AutomaticSize={Enum.AutomaticSize.X}
					BackgroundTransparency={1}
				>
					<Tabs views={views} view={view} onView={onView} room={free} />
				</frame>
			)}
		</frame>
	);
}

export function Page(props: PageProps) {
	const { title, kicker, tag, why, caution, note, left, right, views, noBack, children } = props;
	const { compact, page, small, tap, pad } = useSizes();
	const { position, size, wide } = useDeskArea();
	const warned = why ?? caution;
	const said = warned ?? note;
	const edge = pad + (compact ? 2 : 6);
	const room = wide - edge * 2;
	const head = title !== undefined ? plaqueHeight(page) + (compact ? 0 : 6) : 0;
	const acts = noBack !== true || left !== undefined || right !== undefined || views !== undefined;
	const foot = (acts ? tap + (compact ? 6 : 12) : 0) + (said !== undefined ? small + 6 : 0);
	return (
		<Panel position={position} size={size} opens={true}>
			{title !== undefined && (
				<frame
					key="Title"
					Position={UDim2.fromOffset(edge, compact ? 6 : 12)}
					Size={new UDim2(1, -edge * 2, 0, plaqueHeight(page))}
					BackgroundTransparency={1}
				>
					{kicker !== undefined && <Aside key="Kicker" text={kicker} tone="faded" />}
					<Plaque key="Name" text={title} size={page} />
					{tag !== undefined && <Aside key="Tag" text={tag.text} tone={tag.tone ?? "good"} right={true} />}
				</frame>
			)}
			<frame
				key="Body"
				Position={UDim2.fromOffset(edge, edge - 2 + head)}
				Size={new UDim2(1, -edge * 2, 1, -edge * 2 + 4 - head - foot)}
				BackgroundTransparency={1}
			>
				{children}
			</frame>
			{said !== undefined && (
				<frame
					key="Said"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, edge, 1, -edge - (acts ? tap + 3 : 0))}
					Size={new UDim2(1, -edge * 2, 0, small + 2)}
					BackgroundTransparency={1}
				>
					<Text
						text={said}
						face={warned !== undefined ? "strong" : "body"}
						size="small"
						tone={warned !== undefined ? "bad" : "faded"}
						right={true}
						cut={true}
					/>
				</frame>
			)}
			{acts && (
				<frame
					key="Foot"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, edge, 1, -edge + 2)}
					Size={new UDim2(1, -edge * 2, 0, tap)}
					BackgroundTransparency={1}
					ZIndex={5}
				>
					<Dispatch {...props} room={room} />
				</frame>
			)}
		</Panel>
	);
}
