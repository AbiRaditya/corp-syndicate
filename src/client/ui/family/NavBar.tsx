/** The brass-lined bar over every room, on anything larger than a phone. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { inOrder } from "client/ui/family/kit";
import { CloseButton } from "client/ui/family/Page";
import { BRASS, CREAM, FADED, FIGURES, HEADING, INK, NAV, SPOKEN, useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { AREAS, areasHeld } from "shared/family/familyRules";

const ROOMS: ReadonlyArray<{ readonly id: TabId; readonly title: string; readonly inside: ReadonlyArray<TabId> }> = [
	{ id: "home", title: "Home", inside: ["settings"] },
	{ id: "family", title: "Family", inside: ["hire", "business", "clinic", "history", "memorial", "person"] },
	{ id: "jobs", title: "Jobs", inside: ["crew"] },
	{ id: "district", title: "District", inside: ["plan", "defense", "gear"] },
	{ id: "raid", title: "Raids", inside: [] },
	{ id: "strip", title: "The Strip", inside: ["style", "house", "club", "offers"] },
];

function Stat({ title, value, order }: { readonly title: string; readonly value: string; readonly order?: number }) {
	return (
		<frame
			LayoutOrder={order}
			Size={UDim2.fromOffset(0, NAV)}
			AutomaticSize={Enum.AutomaticSize.X}
			BackgroundTransparency={1}
		>
			<textlabel
				key="Title"
				Position={UDim2.fromOffset(0, 11)}
				Size={UDim2.fromOffset(0, 14)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
				FontFace={FIGURES}
				Text={title}
				TextColor3={FADED}
				TextSize={14}
			/>
			<textlabel
				key="Value"
				Position={UDim2.fromOffset(0, 26)}
				Size={UDim2.fromOffset(0, 25)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={value}
				TextColor3={CREAM}
				TextSize={25}
			/>
		</frame>
	);
}

/** The game's name, as it would be painted over a door. */
function Signboard({ left }: { readonly left: number }) {
	return (
		<frame Position={UDim2.fromOffset(left, 0)} Size={UDim2.fromOffset(84, NAV)} BackgroundTransparency={1}>
			<textlabel
				key="Mafia"
				Position={UDim2.fromOffset(4, 6)}
				Size={new UDim2(1, 0, 0, 26)}
				Rotation={-4}
				BackgroundTransparency={1}
				FontFace={SPOKEN}
				Text="Mafia"
				TextColor3={BRASS}
				TextSize={26}
			/>
			<textlabel
				key="Districts"
				Position={UDim2.fromOffset(0, 30)}
				Size={new UDim2(1, 0, 0, 22)}
				Rotation={-4}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text="DISTRICTS"
				TextColor3={CREAM}
				TextSize={22}
			/>
		</frame>
	);
}

export function NavBar() {
	const { view, place, start, close } = useDesk();
	const { margin, menu, screen } = useSizes();
	const { state, spendable } = view;
	const left = math.max(margin, menu + 10);
	const wide = screen.X >= 1180;
	const rooms = left + (wide ? 104 : 0);
	return (
		<frame Size={new UDim2(1, 0, 0, NAV)} BackgroundColor3={INK} BackgroundTransparency={0.12} BorderSizePixel={0}>
			<frame
				key="Rail"
				AnchorPoint={new Vector2(0.5, 1)}
				Position={UDim2.fromScale(0.5, 1)}
				Size={new UDim2(2, 0, 0, 1)}
				BackgroundColor3={BRASS}
				BackgroundTransparency={0.5}
				BorderSizePixel={0}
			/>
			{wide && <Signboard key="Sign" left={left} />}
			<frame
				key="Rooms"
				Position={UDim2.fromOffset(rooms, 0)}
				Size={UDim2.fromScale(0, 1)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
			>
				<uilistlayout FillDirection={Enum.FillDirection.Horizontal} SortOrder={Enum.SortOrder.LayoutOrder} />
				{inOrder(
					ROOMS.map(({ id, title, inside }) => {
						const here = place.tab === id || inside.includes(place.tab);
						return (
							<textbutton
								key={title}
								Size={UDim2.fromOffset(0, NAV)}
								AutomaticSize={Enum.AutomaticSize.X}
								BackgroundTransparency={1}
								FontFace={HEADING}
								Text={capitals(title)}
								TextColor3={here ? BRASS : CREAM}
								TextSize={25}
								Event={{ Activated: () => start(id) }}
							>
								<uipadding PaddingLeft={new UDim(0, 13)} PaddingRight={new UDim(0, 13)} />
								{here && (
									<frame
										key="Here"
										AnchorPoint={new Vector2(0, 1)}
										Position={UDim2.fromScale(0, 1)}
										Size={new UDim2(1, 0, 0, 3)}
										BackgroundColor3={BRASS}
										BorderSizePixel={0}
									/>
								)}
							</textbutton>
						);
					}),
				)}
			</frame>
			<frame
				key="Stats"
				AnchorPoint={new Vector2(1, 0)}
				Position={new UDim2(1, -margin - 62, 0, 0)}
				Size={UDim2.fromScale(0, 1)}
				AutomaticSize={Enum.AutomaticSize.X}
				BackgroundTransparency={1}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, 22)}
				/>
				<Stat key="Cash" order={1} title="Family cash" value={money(spendable.cash)} />
				<Stat key="Parts" order={2} title="Parts" value={crateCount(spendable.crates)} />
				<Stat key="District" order={3} title="District" value={`${areasHeld(state)} / ${AREAS.size()}`} />
			</frame>
			<frame
				key="Leave"
				Position={new UDim2(1, -margin - 60, 0, 8)}
				Size={UDim2.fromOffset(60, 46)}
				BackgroundTransparency={1}
			>
				<CloseButton onPress={close} />
			</frame>
		</frame>
	);
}
