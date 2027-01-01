/**
 * Where the finished buildings, walls, streets and the city behind them stand,
 * in the district's own studs. Each of these models was drawn in place, so its
 * bounds are where it goes. The tools that made them hold every one against
 * the solid walls: nothing stands out far enough to look like cover.
 */

import { Span } from "shared/world/dressingLayout";
import { ModelId } from "shared/world/models";

export interface Standing {
	readonly model: ModelId;
	readonly x: Span;
	readonly z: Span;
	readonly y: Span;
}

const at = (model: ModelId, x: Span, z: Span, y: Span): Standing => ({ model, x, z, y });

/** Everything inside the walls of a district. */
export const BUILDINGS: ReadonlyArray<Standing> = [
	at("place/clinic", [-70.5, -28.84], [-51.69, -12.84], [0, 20]),
	at("place/garage front", [-76, -24], [-76.08, -75.1], [0, 19.3]),
	at("place/garage rear", [-76, -24], [-127.9, -126.92], [0, 19.3]),
	at("place/garage side", [-24.08, -22.5], [-127, -76], [0, 19.3]),
	at("place/gym", [28.84, 78.5], [-56.69, -12.27], [0, 20]),
	at("place/hall back", [29.2, 86.8], [-138.64, -136.9], [0, 19.2]),
	at("place/hall counter", [35.7, 54.3], [-135, -131.85], [0, 6.3]),
	at("place/hall east", [85.92, 86.74], [-137, -76], [0, 19.2]),
	at("place/hall front", [26.81, 30.08], [-137.36, -75.64], [0, 19.2]),
	at("place/hall room", [32, 84], [-135, -78], [0, 17.9]),
	at("place/hall side", [28.74, 87.2], [-76.1, -74.27], [0, 19.2]),
	at("place/hall sign", [26.2, 29.55], [-123.4, -88.6], [14.5, 20.5]),
	at("place/warehouse", [-60, 60], [-195.08, -191.87], [0, 25.3]),
	at("street/road", [-98, 20], [-195, -2], [0.12, 0.23]),
	at("street/walk", [-98, 134], [-195, -2], [0, 0.38]),
	at("wall/east", [132.45, 135.55], [-240, 0], [0, 14.75]),
	at("wall/front left", [-98, -70], [-16.55, -13.45], [0, 14.75]),
	at("wall/front right", [78, 133], [-16.55, -13.45], [0, 14.75]),
	at("wall/garden", [86, 133], [-137.55, -134.45], [0, 12.75]),
	at("wall/gate", [-98, 133], [-3.3, 0.5], [0, 18.6]),
	at("wall/lane yard", [-98, -50], [-152.55, -149.45], [0, 12.75]),
	at("wall/lane", [-26.55, -23.45], [-150, -127], [0, 12.75]),
	at("wall/west", [-100.55, -97.45], [-240, 0], [0, 14.75]),
	at("wall/yard east", [85.45, 88.55], [-195, -137], [0, 12.75]),
	at("wall/yard left", [-98, -60], [-197.55, -194.45], [0, 14.75]),
	at("wall/yard right", [60, 86], [-197.55, -194.45], [0, 14.75]),
];

/** Goes round the pool hall's first roof, until there is a floor on top. */
export const ROOF_EDGE: ReadonlyArray<Standing> = [
	at("place/hall roof", [28.55, 86.74], [-137.74, -75.26], [19, 25.7]),
];

/** Behind the walls, where nobody gets. */
export const TOWN: ReadonlyArray<Standing> = [
	at("town/east", [142.95, 188], [-234.9, -5.1], [-2, 66.08]),
	at("town/north", [-98.9, 126.9], [-302, -246.95], [-2, 76.08]),
	at("town/skyline", [-357.64, 367.81], [-505.71, 257.26], [-2, 166]),
	at("town/south", [-103.9, 114.9], [8.95, 54], [-2, 60.08]),
	at("town/west", [-154, -110.5], [-237.9, 1.9], [-2, 70]),
	at("town/wires", [-107.5, 142], [-176.86, -7.8], [-2, 33]),
];
