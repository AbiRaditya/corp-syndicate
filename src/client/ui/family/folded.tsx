/** Long lists start short, so whatever comes after them is still easy to reach. */

import React, { useState } from "@rbxts/react";
import { Button } from "client/ui/family/kit";

/** The part of the list to show now, and the button that shows the rest while there is more. */
export function useFolded<T extends defined>(
	list: ReadonlyArray<T>,
	most: number,
): readonly [ReadonlyArray<T>, React.Element | false] {
	const [all, setAll] = useState(false);
	if (all || list.size() <= most) return [list, false];
	const button = <Button key="ShowAll" text={`Show all ${list.size()}`} onPress={() => setAll(true)} />;
	return [list.filter((_, index) => index < most), button];
}
