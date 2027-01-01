/** The header over every page: the five stations, the switches, what is in the till, and the way back to the street. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { Divider, Fins, Icon, Rim } from "client/ui/family/enamel";
import { inOrder } from "client/ui/family/kit";
import { Tab } from "client/ui/family/Tabs";
import { BRASS, GAUGE, IGNITION, IVORY, NIGHT, PETROL, useSizes } from "client/ui/family/theme";
import { unfold } from "client/ui/motion";
import { IconName } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { money } from "client/world";
import { hasBeenOut } from "shared/ui/nightText";

const STATIONS: ReadonlyArray<{
	readonly id: TabId;
	readonly title: string;
	readonly inside: ReadonlyArray<TabId>;
	readonly old?: boolean;
}> = [
	{ id: "home", title: "Home", inside: [] },
	{ id: "family", title: "Family", inside: ["hire", "business", "clinic", "history", "memorial", "person"] },
	{ id: "night", title: "Tonight", inside: ["jobs"] },
	{ id: "district", title: "Block", inside: ["plan", "defense", "gear"] },
	{ id: "raid", title: "Raids", inside: [], old: true },
	{ id: "strip", title: "The Strip", inside: ["style", "house", "club", "offers"] },
];

interface SwitchProps {
	readonly name: IconName;
	readonly lit: boolean;
	/** A ring around it, for the way out. */
	readonly ringed?: boolean;
	readonly order?: number;
	readonly onPress: () => void;
}

export function Switch({ name, lit, ringed = false, onPress, order }: SwitchProps) {
	const { tap, compact } = useSizes();
	const size = compact ? 32 : 44;
	const middle = { anchor: new Vector2(0.5, 0.5), position: UDim2.fromScale(0.5, 0.5) };
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("click");
					onPress();
				},
			}}
		>
			<frame
				AnchorPoint={middle.anchor}
				Position={middle.position}
				Size={UDim2.fromOffset(size, size)}
				BackgroundColor3={lit ? IGNITION : NIGHT}
				BackgroundTransparency={lit || ringed ? 0 : 1}
				BorderSizePixel={0}
			>
				{(ringed || lit) && <Rim color={lit ? BRASS : IGNITION} thick={compact ? 2 : 3} />}
				<Icon
					name={name}
					size={math.floor(size * (ringed ? 0.46 : 0.62))}
					behind={lit ? IGNITION : ringed ? NIGHT : PETROL}
					{...middle}
				/>
			</frame>
		</textbutton>
	);
}

/** An amount in the header. It is only there to be read. */
function Count({ text, icon, order }: { readonly text: string; readonly icon?: IconName; readonly order?: number }) {
	const { compact, body } = useSizes();
	const size = compact ? body + 1 : body + 6;
	const sign = icon !== undefined ? size + (compact ? 11 : 16) : 0;
	return (
		<textlabel
			LayoutOrder={order}
			Size={new UDim2(0, 0, 1, 0)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
			FontFace={GAUGE}
			Text={text}
			TextColor3={IVORY}
			TextSize={size}
		>
			<uipadding
				PaddingLeft={new UDim(0, (compact ? 4 : 12) + sign + (sign > 0 ? 4 : 0))}
				PaddingRight={new UDim(0, compact ? 5 : 14)}
			/>
			{icon !== undefined && (
				<Icon
					name={icon}
					size={sign}
					color={BRASS}
					anchor={new Vector2(1, 0.5)}
					position={new UDim2(0, -5, 0.5, 0)}
				/>
			)}
		</textlabel>
	);
}

export function NavBar() {
	const { place, start, goTo, close, view } = useDesk();
	const { margin, menu, band, compact, body, screen } = useSizes();
	const out = hasBeenOut(view.state);
	const stations = STATIONS.filter(({ old = false }) => !(old && out));
	const crowded = stations.size() > 5;
	const bar = React.useRef<Frame>();
	React.useEffect(() => {
		if (bar.current !== undefined) unfold(bar.current);
		const ticks = [0, 0.08, 0.16].map((after) => task.delay(after, () => playTune("click")));
		return () => ticks.forEach((each) => coroutine.status(each) === "suspended" && task.cancel(each));
	}, []);
	const fin = compact ? 0 : 34;
	// Roblox's own buttons keep their corner.
	const left = math.max(margin, menu + 6) + fin;
	const wide = screen.X - left - margin - fin;
	const tall = compact ? 44 : 56;
	const { cash, crates } = view.spendable;
	return (
		<frame Size={new UDim2(1, 0, 0, band)} BackgroundTransparency={1}>
			{!compact &&
				(["left", "right"] as const).map((side) => (
					<frame
						key={`Fins ${side}`}
						AnchorPoint={new Vector2(side === "left" ? 1 : 0, 0.5)}
						Position={new UDim2(0, side === "left" ? left - 4 : left + wide + 4, 0.5, -3)}
						Size={UDim2.fromOffset(fin - 6, 14)}
						BackgroundTransparency={1}
					>
						<Fins side={side} long={fin - 6} />
					</frame>
				))}
			<frame
				key="Place"
				Position={new UDim2(0, left, 0.5, -tall / 2 - (compact ? 1 : 3))}
				Size={UDim2.fromOffset(wide, tall)}
				BackgroundTransparency={1}
			>
				<frame
					key="Bar"
					ref={bar}
					AnchorPoint={new Vector2(0.5, 0)}
					Position={UDim2.fromScale(0.5, 0)}
					Size={UDim2.fromScale(1, 1)}
					BackgroundColor3={PETROL}
					BorderSizePixel={0}
				>
					<Rim double={!compact} />
				</frame>
				<frame key="Stations" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={2}>
					<uipadding PaddingLeft={new UDim(0, compact ? 6 : 18)} />
					<uilistlayout
						FillDirection={Enum.FillDirection.Horizontal}
						SortOrder={Enum.SortOrder.LayoutOrder}
						VerticalAlignment={Enum.VerticalAlignment.Center}
					/>
					{inOrder(
						stations.map(({ id, title, inside }, index) => [
							index > 0 && !compact && <Divider key={`Before ${title}`} />,
							<Tab
								key={title}
								view={{ id, title }}
								size={(compact ? body - 3 : body + 1) - (crowded ? 3 : 0)}
								side={(compact ? 6 : 17) - (crowded ? (compact ? 1 : 5) : 0)}
								tall={compact ? 32 : 42}
								on={place.tab === id || inside.includes(place.tab)}
								onPress={() => start(id)}
							/>,
						]),
					)}
				</frame>
				<frame
					key="Till"
					AnchorPoint={new Vector2(1, 0)}
					Position={UDim2.fromScale(1, 0)}
					Size={UDim2.fromScale(0, 1)}
					AutomaticSize={Enum.AutomaticSize.X}
					BackgroundTransparency={1}
					ZIndex={2}
				>
					<uipadding PaddingRight={new UDim(0, compact ? 0 : 6)} />
					<uilistlayout
						FillDirection={Enum.FillDirection.Horizontal}
						SortOrder={Enum.SortOrder.LayoutOrder}
						VerticalAlignment={Enum.VerticalAlignment.Center}
					/>
					{inOrder([
						// A phone has no room for it up here. There it is on the first page.
						!compact && <Divider key="BeforeGear" />,
						!compact && (
							<Switch
								key="Settings"
								name="gear"
								lit={place.tab === "settings"}
								onPress={() => (place.tab === "settings" ? close() : goTo("settings"))}
							/>
						),
						<Divider key="BeforeCash" />,
						<Count key="Cash" text={money(cash)} />,
						<Divider key="BeforeCrates" />,
						<Count key="Crates" text={`${crates}`} icon="crate" />,
						<Divider key="BeforeLeave" />,
						<Switch key="Leave" name="cross" lit={false} ringed={true} onPress={close} />,
					])}
				</frame>
			</frame>
		</frame>
	);
}
