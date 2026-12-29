/** Where one home guard stands or walks, and whether they leave to help. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Card, Heading, Kicker, Note, Placed, Text } from "client/ui/family/kit";
import { freshOrder, GuardIndex, postLock, walkTo, withGuard } from "shared/defense/editor";
import { CORNER_LIST, DefensePlan, POST_LIST } from "shared/defense/plan";
import { assignedTo } from "shared/family/familyRules";

interface GuardOrdersProps extends Placed {
	readonly plan: DefensePlan;
	readonly index: GuardIndex;
	readonly onChange: (plan: DefensePlan) => void;
}

/** "pool hall till" to "Pool hall till" */
function sentence(text: string): string {
	return text.sub(1, 1).upper() + text.sub(2);
}

export function GuardOrders({ plan, index, onChange, order: place }: GuardOrdersProps) {
	const { state } = useDesk().view;
	const recruit = assignedTo(state, "guard")[index];
	const { order, rescues } = plan.guards[index];
	return (
		<Card order={place} shade="panel" gap={6}>
			<Heading text={`${index + 1} · ${recruit !== undefined ? recruit.name : "Nobody yet"}`} />
			{recruit === undefined && (
				<Text
					size="small"
					tone="bad"
					text="This spot is empty. Open People on the district board and send somebody to Guard."
				/>
			)}
			<Choice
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
					count={2}
					options={POST_LIST.map((id) => ({ id, title: sentence(id), lock: postLock(state, id) }))}
					picked={[order.post]}
					onPick={(post) => onChange(withGuard(plan, index, { order: { kind: "hold", post } }))}
				/>
			) : (
				<Choice
					count={2}
					options={CORNER_LIST.map((id) => ({ id, title: sentence(id) }))}
					picked={[order.from, order.to]}
					onPick={(corner) => onChange(withGuard(plan, index, { order: walkTo(order, corner) }))}
				/>
			)}
			{order.kind === "patrol" && (
				<Note text="They walk between the two brass corners. Tap another to swap out the older one." />
			)}
			<Kicker text="When a teammate goes down" />
			<Choice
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
