/** Who comes along, and the starter beside them. The same bar under every map. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Button, Text } from "client/ui/family/kit";
import { FreeSeat, picture, Seat } from "client/ui/family/portrait";
import { BRASS, useSizes } from "client/ui/family/theme";
import { SPECIALTIES } from "shared/family/crewTraits";
import { isHealthy } from "shared/family/familyRules";
import { firstName, going } from "shared/family/familyText";
import { Assignment, Recruit } from "shared/family/familyTypes";

/** As many as fit in the car beside the Boss. */
const SEATS = 2;

export function crewBarHeight(compact: boolean): number {
	return compact ? 88 : 158;
}

/** What they would leave for it. */
const NOW: Partial<Record<Assignment, string>> = {
	guard: "On guard",
	"pool hall": "Pool hall",
	garage: "Garage",
	training: "Training",
	lead: "Project",
};

/** Everybody who could come, whoever does first. Tap to take them along, and again to leave them at home. */
function Seats() {
	const { view, send, waiting } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const crew = going(state);
	const home = state.recruits.filter((each) => isHealthy(each) && each.assignment !== "field");
	const size = compact ? 56 : 92;
	const wide = compact ? 132 : 192;
	const tap = (each: Recruit, along: boolean) => {
		if (along) send({ kind: "assign", id: each.id, to: "reserve" });
		// The car is full: whoever was asked last gives up the seat.
		else if (crew.size() >= SEATS) send({ kind: "bring", ids: [crew[0].id, each.id] });
		else send({ kind: "assign", id: each.id, to: "field" });
	};
	return (
		<scrollingframe
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			BorderSizePixel={0}
			ScrollBarThickness={3}
			ScrollBarImageColor3={BRASS}
			ScrollingDirection={Enum.ScrollingDirection.X}
			AutomaticCanvasSize={Enum.AutomaticSize.X}
			CanvasSize={UDim2.fromOffset(0, 0)}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				VerticalAlignment={Enum.VerticalAlignment.Center}
				SortOrder={Enum.SortOrder.LayoutOrder}
				Padding={new UDim(0, compact ? 4 : 10)}
			/>
			{[...crew, ...home].map((each, index) => {
				const along = index < crew.size();
				return (
					<Seat
						key={`Seat${each.id}`}
						order={along ? index : index + SEATS}
						beside={true}
						width={new UDim(0, wide)}
						name={firstName(each.name)}
						line={along ? SPECIALTIES[each.specialty].title : (NOW[each.assignment] ?? "Free")}
						look={each.look}
						person={picture(each)}
						size={along ? size : size - (compact ? 8 : 16)}
						picked={along}
						disabled={waiting}
						onPress={() => tap(each, along)}
					/>
				);
			})}
			{crew.size() + home.size() === 0 && (
				<FreeSeat size={size - 20} text="You can go alone" width={new UDim(0, wide)} onPress={() => {}} />
			)}
		</scrollingframe>
	);
}

interface CrewBarProps {
	/** Instead of the seats, where somebody else decides. */
	readonly aside?: string;
	/** On the starter. */
	readonly start: string;
	readonly disabled: boolean;
	readonly onStart: () => void;
}

export function CrewBar({ aside, start, disabled, onStart }: CrewBarProps) {
	const { compact } = useSizes();
	const crew = going(useDesk().view.state);
	const starter = compact ? 148 : 260;
	const badge = compact ? 112 : 196;
	const edge = compact ? 10 : 20;
	const letters = compact ? 12 : 19;
	if (aside !== undefined)
		return (
			<Panel>
				<frame
					Position={UDim2.fromOffset(edge * 2, edge)}
					Size={new UDim2(1, -edge * 4, 1, -edge * 2)}
					BackgroundTransparency={1}
				>
					<Text text={aside} />
				</frame>
			</Panel>
		);
	return (
		<Panel>
			<frame
				key="Badge"
				AnchorPoint={new Vector2(0, 0.5)}
				Position={new UDim2(0, edge - 2, 0.5, 0)}
				Size={UDim2.fromOffset(badge, plaqueHeight(letters))}
				BackgroundTransparency={1}
			>
				<Plaque text={`Crew ${crew.size()}/${SEATS}`} size={letters} fin={compact ? 10 : 24} />
			</frame>
			<frame
				key="Seats"
				Position={UDim2.fromOffset(edge + badge + (compact ? 4 : 12), compact ? 8 : 14)}
				Size={new UDim2(1, -edge * 2 - badge - starter - (compact ? 12 : 30), 1, compact ? -16 : -28)}
				BackgroundTransparency={1}
			>
				<Seats />
			</frame>
			<frame
				key="Starter"
				AnchorPoint={new Vector2(1, 0.5)}
				Position={new UDim2(1, -edge, 0.5, 0)}
				Size={UDim2.fromOffset(starter, compact ? 62 : 100)}
				BackgroundTransparency={1}
			>
				<Button
					kind="main"
					sends={true}
					tall={compact ? 62 : 96}
					text={start}
					disabled={disabled}
					onPress={onStart}
				/>
			</frame>
		</Panel>
	);
}
