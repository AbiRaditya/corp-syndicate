/** Stations in a row, one tap apart. The one you are at is lit. What does not fit goes under More, never off the edge. */

import React from "@rbxts/react";
import { Divider, Rim } from "client/ui/family/enamel";
import { Button, inOrder, Placed } from "client/ui/family/kit";
import { BRASS, HEADING, IGNITION, IVORY, PETROL, useSizes } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { unfold } from "client/ui/motion";
import { playTune } from "client/ui/tunes";

export interface View {
	readonly id: string;
	readonly title: string;
	/** Something there wants attention. */
	readonly mark?: boolean;
}

/** How wide a sign letter is on average, as a share of its height. */
const LETTER = 0.72;

interface TabProps extends Placed {
	readonly view: View;
	readonly on: boolean;
	readonly size: number;
	/** Room on both sides of the word. */
	readonly side: number;
	readonly tall: number;
	/** A rim of its own, for a row that lies in nothing. */
	readonly rimmed?: boolean;
	/** As wide as this, instead of its word. */
	readonly width?: UDim;
	readonly onPress: () => void;
}

/** A word to go by. */
export function Tab({ view, on, size, side, tall, rimmed = false, width, onPress, order }: TabProps) {
	const { tap } = useSizes();
	const lit = React.useRef<Frame>();
	React.useEffect(() => {
		if (on && lit.current !== undefined) unfold(lit.current);
	}, [on]);
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(width ?? new UDim(0, 0), new UDim(0, tap))}
			AutomaticSize={width === undefined ? Enum.AutomaticSize.X : Enum.AutomaticSize.None}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			FontFace={HEADING}
			Text={capitals(view.title)}
			TextTransparency={1}
			TextSize={size}
			Event={{
				Activated: () => {
					if (on) return;
					playTune("click");
					onPress();
				},
			}}
		>
			<uipadding PaddingLeft={new UDim(0, side)} PaddingRight={new UDim(0, side)} />
			<uisizeconstraint MinSize={new Vector2(tap, tap)} />
			{/* Exactly as wide as the word, or the button would grow with every layout. */}
			<frame key="Word width" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
				{(on || rimmed) && (
					<frame
						key="Lit"
						ref={lit}
						AnchorPoint={new Vector2(0.5, 0.5)}
						Position={UDim2.fromScale(0.5, 0.5)}
						Size={new UDim2(1, side * 2 - 4, 0, tall)}
						BackgroundColor3={on ? IGNITION : PETROL}
						BorderSizePixel={0}
					>
						<Rim color={on ? BRASS : IVORY} thick={on ? 2 : 1.5} />
					</frame>
				)}
				<textlabel
					key="Word"
					Position={UDim2.fromOffset(-side, math.floor(size * 0.16))}
					Size={new UDim2(1, side * 2, 1, -math.floor(size * 0.16))}
					BackgroundTransparency={1}
					FontFace={HEADING}
					Text={capitals(view.title)}
					TextColor3={view.mark === true && !on ? BRASS : IVORY}
					TextSize={size}
					ZIndex={2}
				/>
				{/* A lamp beside whatever wants the Boss. */}
				{view.mark === true && !on && (
					<frame
						key="Lamp"
						AnchorPoint={new Vector2(0.5, 0.5)}
						Position={new UDim2(1, side * 0.45, 0.5, -math.floor(size * 0.5))}
						Size={UDim2.fromOffset(8, 8)}
						BackgroundColor3={IGNITION}
						BorderSizePixel={0}
						ZIndex={2}
					>
						<Rim color={BRASS} thick={1} />
					</frame>
				)}
			</frame>
		</textbutton>
	);
}

interface TabsProps {
	readonly views: ReadonlyArray<View>;
	readonly view?: string;
	readonly onView?: (id: string) => void;
	/** How much room there is for all of them. */
	readonly room: number;
}

/** About as wide as the word will be. */
function widthOf({ title }: View, size: number, side: number): number {
	return title.size() * size * LETTER + side * 2;
}

/** The pages of one subject, in a capsule of their own. */
export function Tabs({ views, view, onView, room }: TabsProps) {
	const { compact, body, tap, gap } = useSizes();
	const [more, setMore] = React.useState(false);
	const size = compact ? body - 2 : body;
	const side = compact ? 9 : 16;
	const ends = compact ? 8 : 12;
	const wide = (list: ReadonlyArray<View>) =>
		list.reduce((sum, each) => sum + widthOf(each, size, side) + 1, ends * 2);
	const MORE: View = { id: "more", title: "More" };
	let shown = views;
	let rest: ReadonlyArray<View> = [];
	if (wide(views) > room) {
		// Where you are always stays in sight.
		const first = [...views.filter((each) => each.id === view), ...views.filter((each) => each.id !== view)];
		let count = first.size() - 1;
		while (count > 1 && wide([...first.filter((_, index) => index < count), MORE]) > room) count--;
		const fits = first.filter((_, index) => index < count);
		shown = views.filter((each) => fits.includes(each));
		rest = views.filter((each) => !fits.includes(each));
	}
	const go = (id: string) => {
		setMore(false);
		onView?.(id);
	};
	const tall = compact ? 32 : 38;
	return (
		<frame Size={UDim2.fromOffset(0, tap)} AutomaticSize={Enum.AutomaticSize.X} BackgroundTransparency={1}>
			<frame
				key="Row"
				Size={UDim2.fromOffset(0, tap - 2)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundColor3={PETROL}
				BorderSizePixel={0}
			>
				<Rim color={BRASS} />
				<uipadding PaddingLeft={new UDim(0, ends)} PaddingRight={new UDim(0, ends)} />
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
				/>
				{inOrder([
					...shown.map((each, index) => [
						index > 0 && <Divider key={`Before${each.id}`} />,
						<Tab
							key={each.id}
							view={each}
							on={each.id === view}
							size={size}
							side={side}
							tall={tall}
							onPress={() => go(each.id)}
						/>,
					]),
					rest.size() > 0 && <Divider key="BeforeMore" />,
					rest.size() > 0 && (
						<Tab
							key="More"
							view={{ ...MORE, mark: rest.some((each) => each.mark === true) }}
							on={false}
							size={size}
							side={side}
							tall={tall}
							onPress={() => setMore(!more)}
						/>
					),
				])}
			</frame>
			{more && rest.size() > 0 && (
				<frame
					key="Drawer"
					AnchorPoint={new Vector2(1, 1)}
					Position={new UDim2(1, 0, 0, -gap)}
					Size={UDim2.fromOffset(190, rest.size() * (tap + 6) + 22)}
					BackgroundColor3={PETROL}
					BorderSizePixel={0}
					Active={true}
					ZIndex={20}
				>
					<Rim radius={18} double={true} />
					<frame
						key="List"
						Position={UDim2.fromOffset(14, 14)}
						Size={new UDim2(1, -28, 1, -28)}
						BackgroundTransparency={1}
						ZIndex={21}
					>
						<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, 6)} />
						{rest.map((each, index) => (
							<Button key={each.id} order={index} text={each.title} onPress={() => go(each.id)} />
						))}
					</frame>
				</frame>
			)}
		</frame>
	);
}
