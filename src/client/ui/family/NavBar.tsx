/** The painted band over every room: the six rooms by name, what is in the till, and the way out. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { inOrder } from "client/ui/family/kit";
import { Tab } from "client/ui/family/Page";
import { HEADING, BODY, ROOM, useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";

const ROOMS: ReadonlyArray<{ readonly id: TabId; readonly title: string; readonly inside: ReadonlyArray<TabId> }> = [
	{ id: "home", title: "Home", inside: ["settings"] },
	{ id: "family", title: "Family", inside: ["hire", "business", "clinic", "history", "memorial", "person"] },
	{ id: "jobs", title: "Jobs", inside: [] },
	{ id: "district", title: "District", inside: ["plan", "defense", "gear"] },
	{ id: "raid", title: "Raids", inside: [] },
	{ id: "strip", title: "The Strip", inside: ["style", "house", "club", "offers"] },
];

/** What is in the till. On a phone the crates stand under the cash. */
function Till({ width }: { readonly width: number }) {
	const { view } = useDesk();
	const { compact, band, body, small } = useSizes();
	const { cash, crates } = view.spendable;
	const line = (name: string, text: string, font: Font, size: number, color: Color3, at: UDim2, across: UDim2) => (
		<textlabel
			key={name}
			Position={at}
			Size={across}
			BackgroundTransparency={1}
			FontFace={font}
			Text={text}
			TextColor3={color}
			TextSize={size}
			TextXAlignment={Enum.TextXAlignment.Right}
		/>
	);
	const half = UDim2.fromScale(1, 0.5);
	return (
		<frame Size={UDim2.fromOffset(width, band)} BackgroundTransparency={1}>
			{compact
				? [
						line("Cash", money(cash), HEADING, body + 1, ROOM.accent, UDim2.fromOffset(0, 5), half),
						line("Parts", crateCount(crates), BODY, small - 1, ROOM.faded, UDim2.fromScale(0, 0.46), half),
					]
				: [
						line(
							"Cash",
							money(cash),
							HEADING,
							body + 5,
							ROOM.accent,
							UDim2.fromOffset(0, 4),
							UDim2.fromScale(1, 1),
						),
						line(
							"Parts",
							crateCount(crates),
							BODY,
							small,
							ROOM.faded,
							UDim2.fromScale(-0.55, 0),
							UDim2.fromScale(1, 1),
						),
					]}
		</frame>
	);
}

/** Straight back to the street, from anywhere. */
function Leave() {
	const { close } = useDesk();
	const { tap, band } = useSizes();
	const stroke = (turned: number) => (
		<frame
			key={`Stroke${turned}`}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(0.5, 0.5)}
			Size={UDim2.fromOffset(22, 3)}
			Rotation={turned}
			BackgroundColor3={ROOM.text}
			BorderSizePixel={0}
		/>
	);
	return (
		<textbutton
			AnchorPoint={new Vector2(1, 0.5)}
			Position={UDim2.fromScale(1, 0.5)}
			Size={UDim2.fromOffset(tap, math.min(tap, band))}
			BackgroundTransparency={1}
			Text=""
			Event={{ Activated: close }}
		>
			{stroke(45)}
			{stroke(-45)}
		</textbutton>
	);
}

export function NavBar() {
	const { place, start } = useDesk();
	const { margin, menu, band, compact, body, tap } = useSizes();
	const left = math.max(margin - (compact ? 10 : 13), menu + 2);
	const till = compact ? 78 : 200;
	const beside = tap + till + (compact ? 4 : 14);
	return (
		<frame
			Position={UDim2.fromOffset(left, 0)}
			Size={new UDim2(1, -left - margin + 10, 0, band)}
			BackgroundTransparency={1}
		>
			<scrollingframe
				key="Rooms"
				Size={new UDim2(1, -beside - 8, 1, 0)}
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
					VerticalAlignment={Enum.VerticalAlignment.Center}
				/>
				{inOrder(
					ROOMS.map(({ id, title, inside }) => (
						<Tab
							key={title}
							view={{ id, title }}
							size={compact ? body + 2 : body + 5}
							on={place.tab === id || inside.includes(place.tab)}
							onPress={() => start(id)}
						/>
					)),
				)}
			</scrollingframe>
			<frame
				key="Till"
				AnchorPoint={new Vector2(1, 0)}
				Position={new UDim2(1, -tap - (compact ? 2 : 14), 0, 0)}
				Size={UDim2.fromOffset(till, band)}
				BackgroundTransparency={1}
			>
				<Till width={till} />
			</frame>
			<Leave key="Leave" />
		</frame>
	);
}
