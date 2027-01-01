/**
 * What the pins on the city map stand for. The map itself knows nothing about a night: it gets a list of pins, and
 * any list will do, such as its stops or the families that can be raided.
 */

import { Landmark } from "shared/ui/city";

export interface Pin {
	readonly id: string;
	readonly place: Landmark;
	readonly title: string;
	/** What has to happen first. Missing for whatever can be done now. */
	readonly locked?: string;
}

/** One pin for every place: the picked one if it is there, or else the first that can be done now. */
export function pinsToShow(pins: ReadonlyArray<Pin>, picked: string | undefined): ReadonlyArray<Pin> {
	const shown = new Map<Landmark, Pin>();
	const weight = (pin: Pin) => (pin.id === picked ? 2 : pin.locked === undefined ? 1 : 0);
	const order = new Array<Landmark>();
	for (const pin of pins) {
		const there = shown.get(pin.place);
		if (there === undefined) order.push(pin.place);
		if (there === undefined || weight(pin) > weight(there)) shown.set(pin.place, pin);
	}
	return order.map((place) => shown.get(place)!);
}

/** A tap on a pin: the next one at the same place, if the picked one is there already. */
export function nextAt(pins: ReadonlyArray<Pin>, place: Landmark, picked: string | undefined): Pin | undefined {
	const here = pins.filter((each) => each.place === place);
	const at = here.findIndex((each) => each.id === picked);
	return here[(at + 1) % math.max(1, here.size())] as Pin | undefined;
}
