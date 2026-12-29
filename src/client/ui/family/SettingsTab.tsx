/** Comfort, the controls for whatever is in their hands now, and the testers' shortcuts. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Heading, Kicker, Note } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { TesterTools } from "client/ui/family/TesterTools";
import { useSizes } from "client/ui/family/theme";
import { TEST_ROUND } from "shared/family/testRound";

const UserInputService = game.GetService("UserInputService");

type Control = readonly [string, string];
const MOUSE: ReadonlyArray<Control> = [
	["Strike, or hold for a heavy one", "Left mouse"],
	["Guard, or aim with a gun", "Hold right mouse"],
	["Sidestep", "F"],
	["Run", "Shift"],
	["Pick a recruit, then click", "1 or 2"],
	["Cancel an order", "1 or 2 again"],
	["Regroup", "G"],
	["Draw or put away", "V"],
	["Swap shoulder", "Q"],
	["Reload", "R"],
	["Do what the button says", "E"],
	["Back room", "B"],
	["Gas and steering", "W, A and D"],
	["Brake, again to reverse", "S"],
	["Handbrake, to slide", "Space"],
];
const TOUCH: ReadonlyArray<Control> = [
	["Strike, or hold for a heavy one", "Strike"],
	["Guard, or aim with a gun", "Guard or Aim"],
	["Sidestep", "Step"],
	["Run", "Run"],
	["Give an order", "Tap a portrait, then the street"],
	["Cancel an order", "Tap the portrait again"],
	["Call everyone back", "Regroup"],
	["Do what the button says", "The brass button"],
	["Gas and steering", "Gas and the stick"],
	["Brake, again to reverse", "Brake"],
	["Handbrake, to slide", "Handbrake"],
];

export function SettingsTab() {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const calm = view.state.calm === true;
	const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	return (
		<Page
			kicker="Preferences / Saved with your family"
			title="Settings"
			right={
				<Button
					text={calm ? "Turn effects on" : "Turn effects off"}
					kind="main"
					sends={true}
					width="text"
					onPress={() => send({ kind: "calm", on: !calm })}
				/>
			}
		>
			<Split shares={[0.5, 0.5]}>
				<Side keep="settings">
					<Pick
						title="Fight effects"
						note={
							calm
								? "Flashes, shaking and vibration are off. Fights play the same."
								: "Flashes, shaking and vibration are on."
						}
						value={calm ? "Off" : "On"}
						picked={true}
						onPress={() => send({ kind: "calm", on: !calm })}
					/>
					<Pick
						title="Captions"
						note="What people say is always written on screen, with or without sound."
						value="On"
						valueTone="good"
						onPress={() => {}}
					/>
					{TEST_ROUND && <TesterTools />}
				</Side>
				<Side on="panel" keep="controls" gap={compact ? 5 : 8}>
					<Kicker text={touch ? "Touch" : "Mouse and keyboard"} />
					<Heading text="Controls" size="title" />
					{(touch ? TOUCH : MOUSE).map(([what, how]) => (
						<Row key={what} label={what} value={how} />
					))}
					<Note text="The list follows what you are playing with now." />
				</Side>
			</Split>
		</Page>
	);
}
