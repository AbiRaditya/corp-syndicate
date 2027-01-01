/**
 * How every page is laid out on the wall: what it is about hangs in the middle,
 * and the boards below hold where else to go on the left and the one decision on the right.
 */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, inOrder, Items, Placed, Text, Underline } from "client/ui/family/kit";
import { BODY, COURSES, HEADING, ROOM, Tone, useSizes, useSurface } from "client/ui/family/theme";

export interface View {
	readonly id: string;
	readonly title: string;
	/** Something there wants attention. */
	readonly mark?: boolean;
}

interface PageProps {
	/** Left out when what hangs there says it already. */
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
	/** The rooms themselves have nothing behind them. */
	readonly noBack?: boolean;
	readonly children?: React.ReactNode;
}

interface TabProps extends Placed {
	readonly view: View;
	readonly on: boolean;
	readonly size: number;
	readonly onPress: () => void;
}

/** A word to go by. The one you are at has a pencil stroke under it. */
export function Tab({ view, on, size, onPress, order }: TabProps) {
	const { tap, compact } = useSizes();
	const surface = useSurface();
	const side = compact ? 10 : 13;
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromOffset(0, tap)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			FontFace={HEADING}
			Text={view.title}
			TextColor3={on ? surface.text : view.mark === true ? surface.accent : surface.faded}
			TextSize={size}
			Event={{ Activated: onPress }}
		>
			<uipadding
				PaddingLeft={new UDim(0, side)}
				PaddingRight={new UDim(0, side)}
				PaddingTop={new UDim(0, math.floor(size * 0.2))}
			/>
			<uisizeconstraint MinSize={new Vector2(tap, tap)} />
			{on && <Underline key="Here" />}
			{/* A pin beside whatever wants the Boss. */}
			{view.mark === true && (
				<frame
					key="Pin"
					AnchorPoint={new Vector2(0, 0.5)}
					Position={new UDim2(1, 2, 0.5, -6)}
					Size={UDim2.fromOffset(7, 7)}
					BackgroundColor3={surface.pencil}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0.5, 0)} />
				</frame>
			)}
		</textbutton>
	);
}

function Title({ title, kicker, tag }: PageProps) {
	const { margin, band, header, page, small, compact } = useSizes();
	const top = band + COURSES + (compact ? 4 : 12);
	return (
		<frame
			Position={UDim2.fromOffset(margin, top)}
			Size={new UDim2(1, -margin * 2, 0, header - 4)}
			BackgroundTransparency={1}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				SortOrder={Enum.SortOrder.LayoutOrder}
				VerticalAlignment={Enum.VerticalAlignment.Bottom}
				Padding={new UDim(0, compact ? 12 : 20)}
			/>
			{inOrder([
				<textlabel
					key="Title"
					Size={UDim2.fromOffset(0, page)}
					AutomaticSize={Enum.AutomaticSize.X}
					BackgroundTransparency={1}
					FontFace={HEADING}
					Text={title ?? ""}
					TextColor3={ROOM.text}
					TextSize={page}
				/>,
				kicker !== undefined && <Aside key="Kicker" text={kicker} tone="faded" height={small + 9} />,
				tag !== undefined && <Aside key="Tag" text={tag.text} tone={tag.tone ?? "good"} height={small + 9} />,
			])}
		</frame>
	);
}

/** Small print on the same line as the title, at its foot. */
function Aside(props: {
	readonly text: string;
	readonly tone: Tone;
	readonly height: number;
	readonly order?: number;
}) {
	return (
		<frame
			LayoutOrder={props.order}
			Size={UDim2.fromOffset(0, props.height)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
		>
			<Word text={props.text} tone={props.tone} />
		</frame>
	);
}

function Word({ text, tone }: { readonly text: string; readonly tone: Tone }) {
	const { small } = useSizes();
	return (
		<textlabel
			Size={UDim2.fromOffset(0, small)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			FontFace={BODY}
			Text={text}
			TextColor3={ROOM[tone]}
			TextSize={small}
		/>
	);
}

/** Where else to go on the left, to be swept sideways when there is a lot of it, and the decision on the right. */
function Boards({ left, right, onBack, noBack, views, view, onView }: PageProps & { readonly onBack: () => void }) {
	const { compact, tap, gap, foot, margin, zoom, body } = useSizes();
	const [rightWidth, setRightWidth] = React.useState(0);
	const size = compact ? body + 1 : body + 3;
	return (
		<frame
			AnchorPoint={new Vector2(0, 1)}
			Position={new UDim2(0, margin, 1, -math.floor((foot - tap) / 2) + (compact ? 1 : 0))}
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
				Size={new UDim2(1, -rightWidth - gap, 1, 0)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={0}
				ScrollingDirection={Enum.ScrollingDirection.X}
				AutomaticCanvasSize={Enum.AutomaticSize.X}
				CanvasSize={UDim2.fromOffset(0, 0)}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, compact ? 2 : 6)}
				/>
				{inOrder([
					noBack !== true && <Button key="Back" text="Back" width="text" onPress={onBack} />,
					...(views ?? []).map((each) => (
						<Tab
							key={each.id}
							view={each}
							size={size}
							on={each.id === view}
							onPress={() => onView?.(each.id)}
						/>
					)),
					...inOrder(left),
				])}
			</scrollingframe>
		</frame>
	);
}

export function Page(props: PageProps) {
	const { title, why, caution, note, children } = props;
	const { compact, margin, band, header, foot, small, gap } = useSizes();
	const { back } = useDesk();
	const warned = why ?? caution;
	const said = warned ?? note;
	const top = band + COURSES + (title !== undefined ? header : 0) + (compact ? 9 : 22);
	const below = foot + (said !== undefined ? small + 12 : compact ? 10 : 22);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{title !== undefined && <Title key="Title" {...props} />}
			<frame
				key="Body"
				Position={UDim2.fromOffset(margin, top)}
				Size={new UDim2(1, -margin * 2, 1, -top - below)}
				BackgroundTransparency={1}
			>
				{children}
			</frame>
			{said !== undefined && (
				<frame
					key="Said"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, margin, 1, -foot - math.floor(gap / 2))}
					Size={new UDim2(1, -margin * 2, 0, small + 2)}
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
			<Boards key="Boards" {...props} onBack={props.onBack ?? back} />
		</frame>
	);
}
