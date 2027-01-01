/** A few photographs from the family wall, beside what can be done next. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Hung, picture } from "client/ui/family/portrait";
import { useSizes } from "client/ui/family/theme";
import { firstName } from "shared/family/familyText";

/** Few enough to stay light, and large enough to know who is who. */
const HUNG = 6;

export function Wall() {
	const { view, goTo } = useDesk();
	const { gap } = useSizes();
	const people = view.state.recruits.filter((_, index) => index < HUNG);
	const across = people.size() <= 4 ? 2 : 3;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{people.map((each, index) => (
				<frame
					key={`Hung${each.id}`}
					Position={UDim2.fromScale((index % across) / across, math.floor(index / across) / 2)}
					Size={new UDim2(1 / across, -gap, 0.5, -gap)}
					BackgroundTransparency={1}
				>
					<Hung
						name={firstName(each.name)}
						look={each.look}
						person={picture(each)}
						grey={each.fellAt !== undefined}
						onPress={() => goTo("person", each.id)}
					/>
				</frame>
			))}
		</frame>
	);
}
