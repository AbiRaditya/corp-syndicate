/**
 * The rescue drill: carry somebody who only plays wounded to the car, and make
 * room for them. It costs nothing, and nobody is ever at risk.
 */

import { ChapterScene } from "server/campaign/chapterScene";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { REVIVE_COST, REVIVE_SECONDS } from "shared/family/familyRules";
import { Spot, VAN_DROP } from "shared/world/districtLayout";

const PUPIL = "Volunteer";
const PUPIL_AT: Spot = { x: -4, z: -104 };
const CASE = Color3.fromRGB(74, 104, 72);

export class DrillScene extends ChapterScene {
	public readonly start: Spot = { x: 2, z: -82 };
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly id = `drill:${this.scene.family.id}`;
	private loaded: Part | undefined;
	private ready = false;

	public build(): Instance {
		const level = this.buildStreets([]);
		this.loaded = box(
			"LoadedCase",
			new Vector3(3, 2.2, 2.2),
			this.scene.place(VAN_DROP, 3),
			{ color: CASE },
			level,
		);
		return level;
	}

	public begin(): void {
		const { scene } = this;
		const at = { ...scene.world(PUPIL_AT), floor: 0 };
		scene.on.stages.hire(
			scene.stage,
			{
				id: this.id,
				name: PUPIL,
				team: scene.family.team,
				home: scene.family.home,
				owner: 0,
				slot: 1,
				weapon: "fists",
				jacket: Color3.fromRGB(120, 130, 150),
				at,
				post: at,
				savable: true,
			},
			{ rescueAt: scene.world(VAN_DROP), defending: false, ready: () => this.layDown() },
		);
		const hours = REVIVE_SECONDS / 3600;
		scene.say("Doc", `This one's only acting. For real, you'd have ${hours} hours and $${REVIVE_COST} to undo it.`);
	}

	private layDown(): void {
		const body = this.scene.on.fighters.get(this.id);
		if (body === undefined) return;
		body.fighter.health = 0;
		body.fighter.downSince = os.clock();
		this.scene.on.fighters.refresh(this.id);
		this.scene.on.carry.addPerson(body);
		this.ready = true;
	}

	/** One seat, and a case is lying on it. As on a real job, whoever is hurt always gets it. */
	public hasRoom(person: boolean): boolean {
		if (person && this.loaded !== undefined) {
			this.makeRoom();
			this.scene.tell("Took a case out to make room");
		}
		return true;
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || this.loaded === undefined || !this.near(here, VAN_DROP, 7)) return undefined;
		return { key: "unload", label: "Take the case out", seconds: 1, done: () => this.makeRoom() };
	}

	private makeRoom(): void {
		this.loaded?.Destroy();
		this.loaded = undefined;
		this.scene.say("Doc", "A case can wait. A friend can't. Now there's a seat.");
	}

	public rescued(fighterId: string): void {
		if (fighterId !== this.id) return;
		this.scene.family.state.rescueLesson = true;
		this.scene.say("Doc", "That's how it's done. Empty hands, straight to the car, and never leave anyone.");
		this.finish();
	}

	public goal(): Goal | undefined {
		const item = this.scene.on.carry.personItem(this.id);
		if (item?.carrier !== undefined || !this.ready) return { at: VAN_DROP, label: "Car" };
		return { at: PUPIL_AT, label: PUPIL };
	}

	public task(): string {
		if (this.isDone()) return "You know how to bring people home";
		return this.loaded !== undefined
			? "Carry the volunteer over. A case makes room"
			: "Carry the volunteer to the car";
	}
}
