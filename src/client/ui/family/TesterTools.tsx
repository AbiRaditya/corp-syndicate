/** Shortcuts for the friends' test round. Gone as soon as TEST_ROUND is off. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Text } from "client/ui/family/kit";
import { FADED, useSizes } from "client/ui/family/theme";
import { Shortcut, SHORTCUTS } from "shared/family/testRound";

const HELPERS: ReadonlyArray<Shortcut> = ["waits", "cash", "district", "jobs", "pistol", "shotgun"];

export function TesterTools({ order }: Placed) {
	const { send, ask, view } = useDesk();
	const { width, pad } = useSizes();
	return (
		<Card order={order} gap={8}>
			<Text text="Tester shortcuts" />
			<Text
				size="small"
				color={FADED}
				text="Only during the test round. They skip parts of the game on purpose."
			/>
			<Columns width={width - pad * 2} count={2}>
				{HELPERS.map((what) => (
					<Button
						key={what}
						text={what === view.state.testGun ? `Hand back the ${what}` : SHORTCUTS[what]}
						onPress={() => send({ kind: "shortcut", what })}
					/>
				))}
			</Columns>
			<Button
				kind="outline"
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
		</Card>
	);
}
