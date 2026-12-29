/** Planning the defense: the map on one side, one kind of choice at a time on the other. */

import React, { useMemo, useState } from "@rbxts/react";
import { AreaMap } from "client/ui/family/AreaMap";
import { Choice } from "client/ui/family/Choice";
import { useDesk, useKept } from "client/ui/family/desk";
import { ArmsCard } from "client/ui/family/GearParts";
import { GuardOrders } from "client/ui/family/GuardOrders";
import { Button, Card, Heading, Items, Kicker, Note, Placed, Text, Warning } from "client/ui/family/kit";
import { Page, View } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { MAP_SHAPE, pieceLock, planStatus, samePlan, toggleBarrier } from "shared/defense/editor";
import { MOST_BARRIERS, planProblem } from "shared/defense/layout";
import { DefensePlan, ORIGINAL_PLAN } from "shared/defense/plan";
import { plural } from "shared/family/familyText";
import { coverText } from "shared/family/moves";

/** Practice takes this screen away, and so does closing the back room. Unsaved changes wait here meanwhile. */
let working: DefensePlan | undefined;

const STATUS = {
	live: { tag: "Live plan", text: "This plan defends your block now.", tone: "good" },
	draft: { tag: "Draft only", text: "Saved as a draft. Your old plan still defends.", tone: "accent" },
	unsaved: {
		tag: "Not saved",
		text: "Your published plan still defends until you publish this one.",
		tone: "accent",
	},
} as const;

type Drawer = "barriers" | "gate" | "guards" | "alarm" | "arms";
const DRAWERS: ReadonlyArray<View & { readonly id: Drawer }> = [
	{ id: "barriers", title: "Barriers" },
	{ id: "gate", title: "Yard" },
	{ id: "guards", title: "Guards" },
	{ id: "alarm", title: "Alarm" },
	{ id: "arms", title: "Armed" },
];

interface SectionProps extends Placed {
	readonly title: string;
	readonly text: string;
	readonly children?: Items;
}

function Section({ title, text, order, children }: SectionProps) {
	return (
		<Card order={order} shade="panel" gap={6}>
			<Heading text={title} />
			<Note text={text} />
			{children}
		</Card>
	);
}

interface EditProps {
	readonly plan: DefensePlan;
	readonly onChange: (plan: DefensePlan) => void;
}

function choicesFor(
	drawer: Drawer,
	{ plan, onChange }: EditProps,
	lock: (piece: "barriers" | "fence" | "bay" | "perch") => string | undefined,
): Items {
	const up = plan.barriers.size();
	const locked = lock("barriers");
	if (drawer === "guards") {
		return [
			<GuardOrders key="First" plan={plan} index={0} onChange={onChange} />,
			<GuardOrders key="Second" plan={plan} index={1} onChange={onChange} />,
		];
	}
	if (drawer === "arms") return <ArmsCard key="Arms" side="home" />;
	if (drawer === "alarm") {
		return [
			<Section key="Alarm" title="Alarm bell" text="Rings when a rival passes, and patrols come to look.">
				<Choice
					count={1}
					options={[
						{ id: "none", title: "No bell" },
						{ id: "front entrance", title: "Front entrance" },
						{ id: "garage shutter", title: "Garage shutter" },
					]}
					picked={[plan.alarm ?? "none"]}
					onPick={(alarm) => onChange({ ...plan, alarm: alarm === "none" ? undefined : alarm })}
				/>
			</Section>,
			<Section key="Perch" title="Perch" text="A high spot for one guard. Give them the perch as their post.">
				<Choice
					count={2}
					lock={lock("perch")}
					options={[
						{ id: "road", title: "Above the road" },
						{ id: "roof", title: "Warehouse roof" },
					]}
					picked={[plan.perch]}
					onPick={(perch) => onChange({ ...plan, perch })}
				/>
			</Section>,
		];
	}
	if (drawer === "gate") {
		return [
			<Section key="Fence" title="Freight fence" text="It closes off the yard, except for a gate at one end.">
				<Choice
					count={1}
					lock={lock("fence")}
					options={[
						{ id: "open", title: "No fence" },
						{ id: "lane", title: "Gate by the lane" },
						{ id: "street", title: "Gate by the street" },
					]}
					picked={[plan.gate]}
					onPick={(gate) => onChange({ ...plan, gate })}
				/>
			</Section>,
			<Section
				key="Crates"
				title="Crates"
				text="Which side of the warehouse they're on. A lamp gives the side away."
			>
				<Choice
					count={2}
					lock={lock("bay")}
					options={[
						{ id: "near", title: "Left bay" },
						{ id: "far", title: "Right bay" },
					]}
					picked={[plan.bay]}
					onPick={(bay) => onChange({ ...plan, bay })}
				/>
			</Section>,
		];
	}
	return (
		<Section
			key="Barriers"
			title={`Road barriers · ${up} of ${MOST_BARRIERS}`}
			text={
				up >= MOST_BARRIERS
					? "Both are up. Tap one on the map to take it down."
					: `Tap a brass outline on the map to put one up. You have ${plural(MOST_BARRIERS - up, "barrier")} left.`
			}
		>
			{locked !== undefined && <Text size="small" tone="bad" text={locked} />}
			<Note text="They break up a long view. Whoever carries your cash can hide behind them too." />
		</Section>
	);
}

export function DefenseTab() {
	const { view, send } = useDesk();
	const { state } = view;
	const { compact, zoom } = useSizes();
	const [plan, setPlan] = useState(working ?? state.draft ?? state.defense);
	const [past, setPast] = useState<ReadonlyArray<DefensePlan>>([]);
	const [drawer, setDrawer] = useKept<Drawer>("defense drawer", "barriers");
	const [room, setRoom] = useState(new Vector2(0, 0));
	const put = (to: DefensePlan) => {
		working = to;
		setPlan(to);
	};
	const change = (to: DefensePlan) => {
		setPast([...past, plan]);
		put(to);
	};
	const undo = () => {
		const last = past[past.size() - 1];
		if (last === undefined) return;
		setPast(past.filter((_, index) => index < past.size() - 1));
		put(last);
	};
	// Walking every route takes a few milliseconds, so only when the plan changes.
	const problem = useMemo(() => planProblem(plan), [plan]);
	const status = STATUS[planStatus(state, plan)];
	const live = status === STATUS.live;
	const mapWidth = math.floor(math.min(room.X, room.Y * MAP_SHAPE));
	const tidy = (to: string) => setDrawer(to as Drawer);
	return (
		<Page
			kicker={`District / ${status.tag}`}
			title={compact ? "Defenses" : "Edit defenses"}
			views={DRAWERS}
			view={drawer}
			onView={tidy}
			why={problem !== undefined ? `${problem}. Undo the last change, or move it.` : undefined}
			note={status.text}
			left={[
				past.size() > 0 && <Button key="Undo" text="Undo" width="text" onPress={undo} />,
				!compact && !samePlan(plan, ORIGINAL_PLAN) && (
					<Button key="Original" text="Original" width="text" onPress={() => change(ORIGINAL_PLAN)} />
				),
			]}
			right={[
				planStatus(state, plan) === "unsaved" && !compact && (
					<Button
						key="Draft"
						text="Save draft"
						sends={true}
						width="text"
						onPress={() => send({ kind: "plan", plan, publish: false })}
					/>
				),
				<Button
					key="Practice"
					text={compact ? "Test" : "Test with copies"}
					sends={true}
					width="text"
					disabled={problem !== undefined}
					onPress={() => send({ kind: "practice", plan })}
				/>,
				<Button
					key="Publish"
					kind="main"
					sends={true}
					width="text"
					text={live ? "Live now" : "Publish"}
					disabled={problem !== undefined || live}
					onPress={() => send({ kind: "plan", plan, publish: true })}
				/>,
			]}
		>
			<Split shares={[0.5, 0.5]}>
				<frame
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					Change={{ AbsoluteSize: (frame) => setRoom(frame.AbsoluteSize.div(zoom)) }}
				>
					{room.X > 0 && (
						<frame
							AnchorPoint={new Vector2(0.5, 0)}
							Position={UDim2.fromScale(0.5, 0)}
							Size={UDim2.fromOffset(mapWidth, math.floor(mapWidth / MAP_SHAPE))}
							BackgroundTransparency={1}
						>
							<AreaMap
								plan={plan}
								state={state}
								width={mapWidth}
								height={math.floor(mapWidth / MAP_SHAPE)}
								onBarrier={(site) => change(toggleBarrier(plan, site))}
							/>
						</frame>
					)}
				</frame>
				<Side keep={`defense ${drawer}`}>
					{problem !== undefined && <Warning title="A way through is blocked" text={`${problem}.`} />}
					{choicesFor(drawer, { plan, onChange: change }, (piece) => pieceLock(state, piece))}
					<Card gap={6}>
						<Kicker text="Before anybody comes" />
						<Row
							label="Main road and service lane"
							value={problem === undefined ? "Both open" : "Check them"}
							tone={problem === undefined ? "good" : "bad"}
						/>
						<Row
							label="Way back with a load"
							value={problem === undefined ? "Clear" : "Check it"}
							tone={problem === undefined ? "good" : "bad"}
							bare={true}
						/>
						<Note text={`${coverText(state)} Guards get hurt at worst while you're away.`} />
					</Card>
				</Side>
			</Split>
		</Page>
	);
}
