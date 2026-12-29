/** Shortcuts for the friends' test round. Gone as soon as TEST_ROUND is off. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Kicker, Note, Placed } from "client/ui/family/kit";
import { useSizes } from "client/ui/family/theme";
import { Shortcut, SHORTCUTS } from "shared/family/testRound";

const HELPERS: ReadonlyArray<Shortcut> = ["waits", "cash", "district", "jobs", "guns"];

export function TesterTools({ order }: Placed) {
	const { send, ask } = useDesk();
	const { compact } = useSizes();
	return (
		<Card order={order} gap={8}>
			<Kicker text="Tester shortcuts" />
			<Note text="Only during the test round. They skip parts of the game on purpose." />
			<Columns count={compact ? 1 : 2}>
				{HELPERS.map((what) => (
					<Button
						key={what}
						text={SHORTCUTS[what]}
						sends={true}
						onPress={() => send({ kind: "shortcut", what })}
					/>
				))}
				<Button
					key="Restart"
					text={SHORTCUTS.restart}
					onPress={() =>
						ask({
							title: "Start over?",
							lines: ["Your whole family, its money and its district are replaced by a new one."],
							yes: "Start over",
							no: "Keep my family",
							request: { kind: "shortcut", what: "restart" },
						})
					}
				/>
			</Columns>
		</Card>
	);
}
