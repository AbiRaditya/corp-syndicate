/** Draws the people who belong to a place, near this player only. They follow the clock, so nobody has to send anything. */

import { Figure } from "client/places/figure";
import { Crowd, Whereabouts, whereIs } from "shared/places/crowd";
import { CROWD_ATTRIBUTE, CROWD_TAG, CROWDS, FRIENDS_ATTRIBUTE } from "shared/places/crowds";
import { plainOf, workerOf } from "shared/places/workers";

const ContentProvider = game.GetService("ContentProvider");
const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Nobody is drawn farther away than this, and up close they move with every frame. */
const SEEN = 150;
const NEAR = 55;
const SELDOM = 3;
/** As near as this they say hello to somebody they owe a bowl of soup. */
const GREETS = 16;
/** So many bodies may be put together in one frame. */
const PER_FRAME = 1;

interface Member {
	readonly look: number;
	readonly where: (seconds: number) => Whereabouts | undefined;
	readonly chore: Parameters<Figure["put"]>[1];
	readonly seated: boolean;
	figure: Figure | undefined;
}

class Gathering {
	private readonly folder = new Instance("Folder");
	private readonly members = new Array<Member>();
	private frame = 0;

	constructor(
		private readonly place: Instance,
		crowd: Crowd,
		private readonly origin: Vector3,
	) {
		this.folder.Name = "Crowd";
		this.folder.Parent = Workspace;
		for (const walker of crowd.walkers) {
			this.members.push({
				look: walker.look,
				where: (seconds) => whereIs(walker, seconds),
				chore: walker.carries === true ? "carry" : "walk",
				seated: false,
				figure: undefined,
			});
		}
		for (const { look, at, turn, chore, seated = false } of crowd.workers) {
			const here = { at: new Vector3(at.x, at.y ?? 0, at.z), turn, gone: 0 };
			this.members.push({ look, where: () => here, chore, seated, figure: undefined });
		}
	}

	public step(eye: Vector3, seconds: number, parts: Array<BasePart>, frames: Array<CFrame>): void {
		this.frame += 1;
		let made = 0;
		const friends = this.place.GetAttribute(FRIENDS_ATTRIBUTE) === true;
		const me = Players.LocalPlayer.Character?.PrimaryPart?.Position;
		this.members.forEach((member, index) => {
			const where = member.where(seconds);
			const at = where !== undefined ? where.at.add(this.origin) : undefined;
			const far = at !== undefined ? at.sub(eye).Magnitude : math.huge;
			if (where === undefined || at === undefined || far > SEEN) {
				member.figure?.hide(true);
				return;
			}
			if (member.figure === undefined) {
				if (made >= PER_FRAME) return;
				made += 1;
				member.figure = new Figure(workerOf(member.look), plainOf(member.look), this.folder);
			} else if (far > NEAR && (this.frame + index) % SELDOM !== 0) return;
			member.figure.hide(false);
			const { look, seated } = member;
			// Somebody on their way keeps their legs moving.
			const walks = member.chore === "walk" || member.chore === "carry";
			const greets =
				friends &&
				!walks &&
				me !== undefined &&
				at.sub(me).Magnitude < GREETS &&
				(look + math.floor(seconds / 5)) % 3 === 0;
			const chore = greets ? "wave" : member.chore;
			member.figure.put({ ...where, at }, chore, seated, seconds + look * 1.7, parts, frames);
		});
	}

	public leave(): void {
		this.folder.Destroy();
	}
}

export function startCrowds(): void {
	const gatherings = new Map<Instance, Gathering>();
	const come = (place: Instance) => {
		// A few seconds of arrival are enough to fetch what is behind the next door.
		task.spawn(() => ContentProvider.PreloadAsync(place.GetDescendants().filter((each) => each.IsA("MeshPart"))));
		const crowd = CROWDS[place.GetAttribute(CROWD_ATTRIBUTE) as string] as Crowd | undefined;
		const origin = place.GetAttribute("Origin");
		if (crowd !== undefined && typeIs(origin, "Vector3"))
			gatherings.set(place, new Gathering(place, crowd, origin));
	};
	const go = (place: Instance) => {
		gatherings.get(place)?.leave();
		gatherings.delete(place);
	};
	CollectionService.GetInstanceAddedSignal(CROWD_TAG).Connect(come);
	CollectionService.GetInstanceRemovedSignal(CROWD_TAG).Connect(go);
	for (const place of CollectionService.GetTagged(CROWD_TAG)) come(place);
	RunService.PreRender.Connect(() => {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || gatherings.isEmpty()) return;
		const [parts, frames] = [new Array<BasePart>(), new Array<CFrame>()];
		for (const [, each] of gatherings)
			each.step(camera.CFrame.Position, Workspace.GetServerTimeNow(), parts, frames);
		if (!parts.isEmpty()) Workspace.BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged);
	});
}
