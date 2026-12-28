/** Where one home guard stands or walks, and whether they leave to help. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Card, Placed, Text } from "client/ui/family/kit";
import { FADED, useSizes, WARNING } from "client/ui/family/theme";
import { freshOrder, GuardIndex, postLock, walkTo, withGuard } from "shared/defense/editor";
import { CORNER_LIST, DefensePlan, POST_LIST } from "shared/defense/plan";
import { assignedTo } from "shared/family/familyRules";

interface GuardOrdersProps extends Placed {
	readonly plan: DefensePlan;
	readonly index: GuardIndex;
	readonly width: number;
	readonly onChange: (plan: DefensePlan) => void;
}

/** "pool hall till" to "Pool hall till" */
function sentence(text: string): string {
	return text.sub(1, 1).upper() + text.sub(2);
}

export function GuardOrders({ plan, index, width, onChange, order: place }: GuardOrdersProps) {
	const { state } = useDesk().view;
	const { pad } = useSizes();
	const inner = width - pad * 2;
	const recruit = assignedTo(state, "guard")[index];
	const { order, rescues } = plan.guards[index];
	return (
		<Card order={place} gap={6}>
			<Text text={`${index + 1} · ${recruit !== undefined ? recruit.name : "Nobody yet"}`} />
			{recruit === undefined && (
				<Text
					size="small"
					color={WARNING}
					text="This spot is empty. Open someone's page in Family and move them to Guard."
				/>
			)}
			<Choice
				width={inner}
				count={2}
				options={[
					{ id: "hold", title: "Hold a post" },
					{ id: "patrol", title: "Patrol" },
				]}
				picked={[order.kind]}
				onPick={(kind) => onChange(withGuard(plan, index, { order: freshOrder(state, plan, index, kind) }))}
			/>
			{order.kind === "hold" ? (
				<Choice
					width={inner}
					count={3}
					options={POST_LIST.map((id) => ({ id, title: sentence(id), lock: postLock(state, id) }))}
					picked={[order.post]}
					onPick={(post) => onChange(withGuard(plan, index, { order: { kind: "hold", post } }))}
				/>
			) : (
				<Choice
					width={inner}
					count={3}
					options={CORNER_LIST.map((id) => ({ id, title: sentence(id) }))}
					picked={[order.from, order.to]}
					onPick={(corner) => onChange(withGuard(plan, index, { order: walkTo(order, corner) }))}
				/>
			)}
			{order.kind === "patrol" && (
				<Text
					size="small"
					light={true}
					color={FADED}
					text="They walk between the two gold corners. Tap another to swap out the older one."
				/>
			)}
			<Text size="small" text="When a teammate goes down" />
			<Choice
				width={inner}
				count={2}
				options={[
					{ id: "help", title: "Go and help" },
					{ id: "stay", title: "Stay put" },
				]}
				picked={[rescues ? "help" : "stay"]}
				onPick={(id) => onChange(withGuard(plan, index, { rescues: id === "help" }))}
			/>
		</Card>
	);
}
