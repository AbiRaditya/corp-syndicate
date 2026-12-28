/** What every night in the tow yard shares: the place, and Rosa at the end of it. */

import { saloon, Shape } from "server/jobs/drive/car";
import { Course, DriveJob } from "server/jobs/drive/job";
import { Scene } from "server/jobs/scene";
import {
	AHEAD,
	CAR_AT,
	GIVE_UP,
	isOut,
	MEET,
	ROSA,
	START,
	YARD_BLOCKS,
	YARD_PAINTS,
	YARD_TRIM,
	YARD_UNSEEN,
} from "shared/jobs/towLayout";
import { Block } from "shared/world/districtLayout";
import { Piece } from "shared/world/dressingLayout";

export const ROSA_NAME = "Rosa";
export const SEDAN = Color3.fromRGB(196, 74, 58);

/** The yard, with what only stands there on this night. */
function yard(extra: ReadonlyArray<Block>, trim: ReadonlyArray<Piece>): Course {
	return {
		map: {
			name: "TowYard",
			blocks: [...YARD_BLOCKS, ...extra],
			paints: YARD_PAINTS,
			unseen: YARD_UNSEEN,
			pieces: [...YARD_TRIM, ...trim],
		},
		start: START,
		carAt: CAR_AT,
		ahead: AHEAD,
		meet: MEET,
		giveUp: GIVE_UP,
		host: {
			name: ROSA_NAME,
			at: ROSA,
			jacket: Color3.fromRGB(64, 96, 148),
			hat: Color3.fromRGB(206, 164, 78),
		},
	};
}

export abstract class TowJob extends DriveJob {
	public readonly leave = "Give Rosa her keys";
	protected readonly finalTask = "Pull up beside Rosa";

	constructor(
		scene: Scene,
		extra: ReadonlyArray<Block>,
		trim: ReadonlyArray<Piece> = [],
		shape: Shape = saloon(SEDAN),
	) {
		super(scene, yard(extra, trim), shape);
	}

	protected isClear(): boolean {
		return this.car.isDriven() && isOut(this.car.where());
	}
}
