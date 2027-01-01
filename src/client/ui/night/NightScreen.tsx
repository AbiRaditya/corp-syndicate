/** Whatever a night shows while nobody is playing: the road, something found, or the one big question. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Crossroads } from "client/ui/night/Crossroads";
import { Drive } from "client/ui/night/Drive";
import { TrickChoice } from "client/ui/night/TrickChoice";

export function NightScreen() {
	const { view, night: ask } = useDesk();
	const { night } = view.state;
	if (night === undefined) return undefined;
	if (night.phase !== "choose") return <Drive key={`Drive${night.done.size()}`} night={night} />;
	if (night.found !== undefined)
		return <TrickChoice key={`Found${night.done.size()}`} night={night} found={night.found} onAsk={ask} />;
	return <Crossroads key={`Stop${night.done.size()}`} night={night} onAsk={ask} />;
}
