/** How every page is laid out: where we are, what it is about, and what can be decided, always in the same places. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Heading, inOrder, Items, Kicker, Outline, Pad, Round, Stack, Tag } from "client/ui/family/kit";
import {
	BRASS,
	CORAL,
	CREAM,
	EDGE,
	FADED,
	FIGURES,
	GLOW,
	HEADING,
	PINE,
	STRONG,
	Tone,
	useSizes,
} from "client/ui/family/theme";
import { money } from "client/world";

export interface View {
	readonly id: string;
	readonly title: string;
	/** Something there wants attention. */
	readonly mark?: boolean;
}

interface PageProps {
	readonly kicker: string;
	readonly title: string;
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
	/** The back room itself has nothing behind it. */
	readonly noBack?: boolean;
	readonly children?: React.ReactNode;
}

function ViewTab({ view, on, onPress }: { readonly view: View; readonly on: boolean; readonly onPress: () => void }) {
	const { compact, body, tap } = useSizes();
	const lit = on || view.mark === true;
	return (
		<textbutton
			Size={UDim2.fromOffset(0, tap)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundColor3={GLOW}
			BackgroundTransparency={on ? 0.1 : 1}
			BorderSizePixel={0}
			FontFace={HEADING}
			Text={`${capitals(view.title)}${view.mark === true ? " •" : ""}`}
			TextColor3={lit ? BRASS : FADED}
			TextSize={compact ? body + 1 : body + 4}
			Event={{ Activated: onPress }}
		>
			<Pad x={compact ? 9 : 13} y={0} />
			<uisizeconstraint MinSize={new Vector2(tap, tap)} />
			<frame
				key="Under"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, 2)}
				BackgroundColor3={on ? BRASS : EDGE}
				BorderSizePixel={0}
			/>
		</textbutton>
	);
}

function viewTabs({ views, view, onView }: Pick<PageProps, "views" | "view" | "onView">): Array<React.Element> {
	return (views ?? []).map((each) => (
		<ViewTab key={each.id} view={each} on={each.id === view} onPress={() => onView?.(each.id)} />
	));
}

/** Straight back to the street, from anywhere. */
export function CloseButton({ onPress }: { readonly onPress: () => void }) {
	const { tap, heading } = useSizes();
	return (
		<textbutton
			AnchorPoint={new Vector2(1, 0)}
			Position={UDim2.fromScale(1, 0)}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundColor3={PINE}
			BorderSizePixel={0}
			FontFace={STRONG}
			Text="X"
			TextColor3={CREAM}
			TextSize={heading}
			Event={{ Activated: onPress }}
		>
			<Round radius={4} />
			<Outline />
		</textbutton>
	);
}

/** Cash and crates in the corner of a phone. A larger screen has them in the bar. */
function PocketMoney() {
	const { view } = useDesk();
	const { figure, body, tap } = useSizes();
	const { cash, crates } = view.spendable;
	const label = (text: string, y: number, height: number, font: Font, color: Color3) => (
		<textlabel
			key={text}
			AnchorPoint={new Vector2(1, 0)}
			Position={new UDim2(1, -tap - 8, 0, y)}
			Size={UDim2.fromOffset(110, height)}
			BackgroundTransparency={1}
			FontFace={font}
			Text={text}
			TextColor3={color}
			TextSize={height}
			TextXAlignment={Enum.TextXAlignment.Right}
		/>
	);
	return (
		<React.Fragment>
			{label(money(cash), 0, body + 6, HEADING, CREAM)}
			{label(crates === 1 ? "1 CRATE" : `${crates} CRATES`, body + 10, figure, FIGURES, BRASS)}
		</React.Fragment>
	);
}

function PhoneHeader({ kicker, title, tag, onBack, noBack }: PageProps & { readonly onBack: () => void }) {
	const { margin, menu, tap, body } = useSizes();
	const { close } = useDesk();
	const start = math.max(margin, menu + 4);
	const back = noBack === true ? 0 : 66;
	const tagged = tag !== undefined ? math.min(170, tag.text.size() * 8 + 22) : 0;
	return (
		<frame
			Position={UDim2.fromOffset(start, 6)}
			Size={new UDim2(1, -start - margin, 0, tap)}
			BackgroundTransparency={1}
		>
			{back > 0 && <Button key="Back" text="Back" width={back - 8} onPress={onBack} />}
			<frame
				key="Title"
				Position={UDim2.fromOffset(back, 0)}
				Size={new UDim2(1, -back - tap - 88 - tagged, 1, 0)}
				BackgroundTransparency={1}
			>
				<Stack gap={0}>
					<Kicker text={kicker} cut={true} />
					<Heading text={title} size="title" cut={true} />
				</Stack>
			</frame>
			{tag !== undefined && (
				<frame
					key="Tag"
					AnchorPoint={new Vector2(1, 0)}
					Position={new UDim2(1, -tap - 88, 0, (tap - body) / 2 - 4)}
					Size={UDim2.fromOffset(tagged - 8, tap)}
					BackgroundTransparency={1}
				>
					<Tag text={tag.text} tone={tag.tone} />
				</frame>
			)}
			<PocketMoney key="Money" />
			<CloseButton key="Close" onPress={close} />
		</frame>
	);
}

function WideHeader({ kicker, title, tag, views, view, onView }: PageProps) {
	const { margin, top, tap, figure, page } = useSizes();
	const height = figure + page;
	return (
		<frame
			Position={UDim2.fromOffset(margin, top - height - 14)}
			Size={new UDim2(1, -margin * 2, 0, height)}
			BackgroundTransparency={1}
		>
			<Stack key="Title" gap={0}>
				<Kicker text={kicker} />
				<Heading text={title} size="page" />
			</Stack>
			<frame
				key="Views"
				AnchorPoint={new Vector2(1, 1)}
				Position={UDim2.fromScale(1, 1)}
				Size={UDim2.fromOffset(0, tap)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					Padding={new UDim(0, 4)}
				/>
				{inOrder([
					...viewTabs({ views, view, onView }),
					tag !== undefined && <Tag key="Tag" text={tag.text} tone={tag.tone} />,
				])}
			</frame>
		</frame>
	);
}

/** Back on the left and the decision on the right. On a phone the other pages are down here too, to be swept sideways. */
function Footer({ left, right, onBack, noBack, views, view, onView }: PageProps & { readonly onBack: () => void }) {
	const { compact, tap, gap, foot, margin, zoom } = useSizes();
	const [rightWidth, setRightWidth] = React.useState(0);
	const strip = inOrder([
		...(compact ? viewTabs({ views, view, onView }) : []),
		!compact && noBack !== true && <Button key="Back" text="Back" width="text" onPress={onBack} />,
		...inOrder(left),
	]);
	return (
		<frame
			AnchorPoint={new Vector2(0, 1)}
			Position={new UDim2(0, margin, 1, compact ? -6 : tap - foot + 14)}
			Size={new UDim2(1, -margin * 2, 0, tap)}
			BackgroundTransparency={1}
		>
			<frame
				key="Right"
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(1, 0)}
				Size={UDim2.fromScale(0, 1)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
				Change={{ AbsoluteSize: (frame) => setRightWidth(math.ceil(frame.AbsoluteSize.X / zoom)) }}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					HorizontalAlignment={Enum.HorizontalAlignment.Right}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, gap)}
				/>
				{inOrder(right)}
			</frame>
			<scrollingframe
				key="Left"
				Position={UDim2.fromOffset(-1, -1)}
				Size={new UDim2(1, -rightWidth - gap, 1, 5)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={0}
				ScrollingDirection={Enum.ScrollingDirection.X}
				AutomaticCanvasSize={Enum.AutomaticSize.X}
				CanvasSize={UDim2.fromOffset(0, 0)}
			>
				<Pad x={1} y={1} />
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, compact ? 6 : gap)}
				/>
				{strip}
			</scrollingframe>
		</frame>
	);
}

export function Page(props: PageProps) {
	const { why, caution, note, children } = props;
	const { compact, margin, top, foot, small } = useSizes();
	const { back } = useDesk();
	const onBack = props.onBack ?? back;
	const warned = why ?? caution;
	const said = warned ?? note;
	const room = said !== undefined ? small + 5 : 0;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{compact ? <PhoneHeader key="Header" {...props} onBack={onBack} /> : <WideHeader key="Header" {...props} />}
			<frame
				key="Body"
				Position={UDim2.fromOffset(margin, top)}
				Size={new UDim2(1, -margin * 2, 1, -top - foot - room)}
				BackgroundTransparency={1}
			>
				{children}
			</frame>
			{said !== undefined && (
				<frame
					key="Said"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, margin, 1, -foot)}
					Size={new UDim2(1, -margin * 2, 0, small)}
					BackgroundTransparency={1}
				>
					<Said text={said} bad={warned !== undefined} />
				</frame>
			)}
			<Footer key="Footer" {...props} onBack={onBack} />
		</frame>
	);
}

/** One line over the buttons, on the side of the decision it is about. */
function Said({ text, bad }: { readonly text: string; readonly bad: boolean }) {
	const { small } = useSizes();
	return (
		<textlabel
			Size={new UDim2(1, 0, 0, small)}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={text}
			TextColor3={bad ? CORAL : FADED}
			TextSize={small}
			TextTruncate={Enum.TextTruncate.AtEnd}
			TextXAlignment={Enum.TextXAlignment.Right}
		/>
	);
}
