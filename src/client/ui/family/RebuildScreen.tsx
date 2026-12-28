/** Planning the defense: the map on one side, every choice on the other. */

import React, { useMemo, useState } from "@rbxts/react";
import { AreaMap } from "client/ui/family/AreaMap";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { ArmsCard } from "client/ui/family/GearParts";
import { GuardOrders } from "client/ui/family/GuardOrders";
import { Button, Card, Columns, Placed, Scroll, Text } from "client/ui/family/kit";
import { FADED, GOLD, useSizes, WARNING } from "client/ui/family/theme";
import { MAP_SHAPE, pieceLock, planStatus, samePlan, toggleBarrier } from "shared/defense/editor";
import { MOST_BARRIERS, planProblem } from "shared/defense/layout";
import { DefensePlan, ORIGINAL_PLAN } from "shared/defense/plan";
import { plural } from "shared/family/familyText";

/** Practice takes this screen away, and so does closing the back room. Unsaved changes wait here meanwhile. */
let working: DefensePlan | undefined;

/** The most of the width the map takes. */
const MAP_SHARE = 0.48;
/** The scroll bar and its margins. */
const SCROLL_ROOM = 14;

const STATUS = {
	live: { text: "This plan defends your block now.", color: FADED },
	draft: { text: "Saved as a draft. Your old plan still defends.", color: GOLD },
	unsaved: { text: "Not saved yet. Your published plan still defends.", color: GOLD },
};

interface SectionProps extends Placed {
	readonly title: string;
	readonly text: string;
	readonly children: React.Element | false;
}

function Section({ title, text, order, children }: SectionProps) {
	return (
		<Card order={order} gap={6}>
			<Text text={title} />
			<Text size="small" light={true} color={FADED} text={text} />
			{children}
		</Card>
	);
}

interface EditProps {
	readonly plan: DefensePlan;
	readonly onChange: (plan: DefensePlan) => void;
	readonly width: number;
}

function Choices({ plan, onChange, width, onBack }: EditProps & { readonly onBack: () => void }) {
	const { state } = useDesk().view;
	const { compact, pad } = useSizes();
	const inner = width - pad * 2;
	const barrierLock = pieceLock(state, "barriers");
	const up = plan.barriers.size();
	return (
		<Scroll>
			<Button key="Back" text="Back to the district" width={compact ? 170 : 220} onPress={onBack} />
			<Text key="Key" size="small" light={true} text="Gold marks what you placed. The numbers are your guards." />
			<Section
				title="Road barriers"
				text={
					up >= MOST_BARRIERS
						? "Both are up. Tap one on the map to take it down."
						: `Tap a gold outline on the map to put one up. You have ${plural(MOST_BARRIERS - up, "barrier")} left.`
				}
			>
				{barrierLock !== undefined && <Text size="small" color={WARNING} text={barrierLock} />}
			</Section>
			<Section title="Freight fence" text="It closes off the yard, except for a gate at one end.">
				<Choice
					width={inner}
					count={3}
					lock={pieceLock(state, "fence")}
					options={[
						{ id: "open", title: "No fence" },
						{ id: "lane", title: "Gate by the lane" },
						{ id: "street", title: "Gate by the street" },
					]}
					picked={[plan.gate]}
					onPick={(gate) => onChange({ ...plan, gate })}
				/>
			</Section>
			<Section title="Crates" text="Which side of the warehouse they're on. A lamp gives the side away.">
				<Choice
					width={inner}
					count={2}
					lock={pieceLock(state, "bay")}
					options={[
						{ id: "near", title: "Left bay" },
						{ id: "far", title: "Right bay" },
					]}
					picked={[plan.bay]}
					onPick={(bay) => onChange({ ...plan, bay })}
				/>
			</Section>
			<Section title="Perch" text="A high spot for one guard. Give them the perch as their post.">
				<Choice
					width={inner}
					count={2}
					lock={pieceLock(state, "perch")}
					options={[
						{ id: "road", title: "Above the road" },
						{ id: "roof", title: "Warehouse roof" },
					]}
					picked={[plan.perch]}
					onPick={(perch) => onChange({ ...plan, perch })}
				/>
			</Section>
			<Section title="Alarm bell" text="Rings when a rival passes, and patrols come to look.">
				<Choice
					width={inner}
					count={3}
					options={[
						{ id: "none", title: "No bell" },
						{ id: "front entrance", title: "Front entrance" },
						{ id: "garage shutter", title: "Garage shutter" },
					]}
					picked={[plan.alarm ?? "none"]}
					onPick={(alarm) => onChange({ ...plan, alarm: alarm === "none" ? undefined : alarm })}
				/>
			</Section>
			<GuardOrders key="First" plan={plan} index={0} width={width} onChange={onChange} />
			<GuardOrders key="Second" plan={plan} index={1} width={width} onChange={onChange} />
			<ArmsCard key="Arms" side="home" width={width} />
		</Scroll>
	);
}

/** Always in view: what state the plan is in, what is wrong with it, and what to do with it. */
function Actions({ plan, onChange, width }: EditProps) {
	const { view, send } = useDesk();
	const { state } = view;
	// Walking every route takes a few milliseconds, so only when the plan changes.
	const problem = useMemo(() => planProblem(plan), [plan]);
	const status = planStatus(state, plan);
	return (
		<>
			<Text
				size="small"
				color={problem !== undefined ? WARNING : STATUS[status].color}
				text={problem ?? STATUS[status].text}
			/>
			<Columns width={width} count={4} gap={6} order={1}>
				<Button
					text="Practice"
					disabled={problem !== undefined}
					onPress={() => send({ kind: "practice", plan })}
				/>
				<Button
					text="Publish"
					kind="primary"
					disabled={problem !== undefined || status === "live"}
					onPress={() => send({ kind: "plan", plan, publish: true })}
				/>
				<Button
					text="Save draft"
					disabled={status !== "unsaved"}
					onPress={() => send({ kind: "plan", plan, publish: false })}
				/>
				<Button
					text="Original"
					disabled={samePlan(plan, ORIGINAL_PLAN)}
					onPress={() => onChange(ORIGINAL_PLAN)}
				/>
			</Columns>
		</>
	);
}

export function RebuildScreen({ onBack }: { readonly onBack: () => void }) {
	const { state } = useDesk().view;
	const { gap } = useSizes();
	const [plan, setPlan] = useState(working ?? state.draft ?? state.defense);
	const [room, setRoom] = useState(new Vector2(0, 0));
	const [actionsHeight, setActionsHeight] = useState(0);
	const change = (to: DefensePlan) => {
		working = to;
		setPlan(to);
	};
	const mapWidth = math.floor(math.min(room.Y * MAP_SHAPE, room.X * MAP_SHARE));
	const side = room.X - mapWidth - gap;
	return (
		<frame
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			Change={{ AbsoluteSize: (frame) => setRoom(frame.AbsoluteSize) }}
		>
			{room.X > 0 && (
				<AreaMap
					key="Map"
					plan={plan}
					state={state}
					width={mapWidth}
					height={math.floor(mapWidth / MAP_SHAPE)}
					onBarrier={(site) => change(toggleBarrier(plan, site))}
				/>
			)}
			{room.X > 0 && (
				<frame
					key="Choices"
					Position={UDim2.fromOffset(mapWidth + gap, 0)}
					Size={new UDim2(0, side, 1, -actionsHeight - gap)}
					BackgroundTransparency={1}
				>
					<Choices plan={plan} onChange={change} width={side - SCROLL_ROOM} onBack={onBack} />
				</frame>
			)}
			{room.X > 0 && (
				<frame
					key="Actions"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, mapWidth + gap, 1, 0)}
					Size={UDim2.fromOffset(side, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					Change={{ AbsoluteSize: (frame) => setActionsHeight(math.ceil(frame.AbsoluteSize.Y)) }}
				>
					<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, 6)} />
					<Actions plan={plan} onChange={change} width={side} />
				</frame>
			)}
		</frame>
	);
}
