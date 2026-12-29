/** Somebody has fallen. One clock, one price, and nothing for sale. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Heading, Kicker, Note, Rule, Stack, Text, Warning } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { picture, Polaroid } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { localDeadline, useNow } from "client/ui/family/time";
import { money } from "client/world";
import { deadlineOf, dollars, revive, REVIVE_COST, REVIVE_SECONDS } from "shared/family/familyRules";
import { countdown, firstName, reviveSecondsLeft, whyNot } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { atRisk } from "shared/family/gear";

export function Vigil({ recruit }: { readonly recruit: Recruit }) {
	const { view, send, start } = useDesk();
	const { compact } = useSizes();
	const now = useNow(true);
	const { cash } = view.spendable;
	const left = reviveSecondsLeft(recruit, now) ?? 0;
	const over = left <= 0;
	const name = firstName(recruit.name);
	const short = REVIVE_COST - cash;
	const why = over
		? "Time has run out"
		: whyNot(view.state, view.spendable, (copy, pay) => revive(copy, recruit.id, pay, now));
	const losses = atRisk(recruit);
	return (
		<Page
			kicker="Family graveyard / Chair held"
			title={recruit.name}
			why={
				why !== undefined && short > 0 && !over
					? `You need ${money(short)} more. A Payroll Run is free to start.`
					: why
			}
			right={[
				short > 0 && !over && <Button key="Job" text="Find a job" width="text" onPress={() => start("jobs")} />,
				<Button
					key="Revive"
					kind="main"
					sends={true}
					width="text"
					text={`Revive · ${money(REVIVE_COST)}`}
					disabled={why !== undefined}
					onPress={() => send({ kind: "revive", id: recruit.id })}
				/>,
			]}
		>
			<Split shares={compact ? [0.3, 0.7] : [0.38, 0.62]}>
				<Side>
					<Polaroid look={recruit.look} person={picture(recruit)} grey={true} height={compact ? 210 : 420} />
				</Side>
				<Side on="panel" gap={compact ? 5 : 10}>
					<Kicker text={`Time left / ${REVIVE_SECONDS / 3600} hour window`} />
					<Heading text={over ? "Time has run out" : countdown(left)} size={compact ? "title" : "page"} />
					<Note
						text={`Until ${localDeadline(deadlineOf(recruit) ?? now, now)}, your time. The clock keeps running while you're offline.`}
					/>
					<Rule />
					<Stack gap={3}>
						<Heading text={`Bring ${name} home`} />
						<Text
							size="small"
							text={`${name} keeps every skill, all their gear and what you invested. They rest for two operations, then return to reserve.`}
						/>
					</Stack>
					<Row
						label="Family cash after"
						value={cash >= REVIVE_COST ? money(cash - REVIVE_COST) : `${money(short)} short`}
						tone={cash >= REVIVE_COST ? "text" : "bad"}
					/>
					<Warning
						title="When the clock runs out"
						text={`${name} is gone for good${losses.size() > 0 ? `, and with them: ${losses.map(({ text, cost }) => `${text.lower()} (${dollars(cost)})`).join(", ")}` : ""}.`}
					/>
				</Side>
			</Split>
		</Page>
	);
}
