/** Plays what a place sounds like, for as long as it stands and this player is anywhere near it. */

import { CROWD_ATTRIBUTE, CROWD_TAG } from "shared/places/crowds";
import { High } from "shared/places/place";
import { Bed, Happening, Soundscape, SOUNDSCAPES } from "shared/places/sounds";
import { Rect } from "shared/world/districtLayout";

const CollectionService = game.GetService("CollectionService");
const Debris = game.GetService("Debris");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

/** How fast a bed swells when somebody steps through a door. */
const SWELLS = 2.2;
/** Beyond this the place might as well not be there. */
const HEARD = 420;
const FADE = new TweenInfo(0.8);

function isIn({ x0, x1, z0, z1 }: Rect, x: number, z: number): boolean {
	return x > x0 && x < x1 && z > z0 && z < z1;
}

class Playing {
	private readonly folder = new Instance("Folder");
	private readonly beds = new Array<{ readonly bed: Bed; readonly sound: Sound }>();
	private readonly due = new Map<Happening, number>();

	constructor(
		place: Instance,
		private readonly origin: Vector3,
		private readonly scape: Soundscape,
	) {
		this.folder.Name = "Soundscape";
		this.folder.Parent = Workspace;
		for (const bed of scape.beds) {
			const sound = this.make(bed.id, 0, bed.speed, this.folder);
			sound.Looped = true;
			sound.Play();
			this.beds.push({ bed, sound });
		}
		for (const { id, at, volume, speed, reach } of scape.spots) {
			const sound = this.make(id, volume, speed, this.holder(at));
			sound.RollOffMaxDistance = reach;
			sound.Looped = true;
			sound.Play();
		}
		for (const each of scape.happenings) this.plan(each);
		for (const { attribute, ids, volume, speed, cut, at } of scape.calls) {
			place.GetAttributeChangedSignal(attribute).Connect(() => {
				if (place.GetAttribute(attribute) === undefined) return;
				this.once(ids, volume, speed, cut, at !== undefined ? this.holder(at) : this.folder, 120);
			});
		}
	}

	private plan(each: Happening): void {
		const [least, most] = each.every;
		this.due.set(each, os.clock() + least + math.random() * (most - least));
	}

	private holder(at: High): BasePart {
		const part = new Instance("Part");
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.Transparency = 1;
		part.Size = Vector3.one;
		part.Position = this.origin.add(new Vector3(at.x, at.y ?? 0, at.z));
		part.Parent = this.folder;
		return part;
	}

	private make(id: number, volume: number, speed = 1, parent: Instance): Sound {
		const sound = new Instance("Sound");
		sound.SoundId = `rbxassetid://${id}`;
		sound.Volume = volume;
		sound.PlaybackSpeed = speed;
		sound.RollOffMode = Enum.RollOffMode.InverseTapered;
		sound.RollOffMinDistance = 12;
		sound.Parent = parent;
		return sound;
	}

	private once(
		ids: ReadonlyArray<number>,
		volume: number,
		speed: number | undefined,
		cut: number,
		parent: Instance,
		reach: number,
	): void {
		const sound = this.make(ids[math.random(0, ids.size() - 1)], volume, speed, parent);
		sound.RollOffMaxDistance = reach;
		sound.Play();
		task.delay(cut, () => TweenService.Create(sound, FADE, { Volume: 0 }).Play());
		Debris.AddItem(parent === this.folder ? sound : parent, cut + 1);
	}

	public step(ear: Vector3, dt: number): void {
		const { X: x, Z: z } = ear.sub(this.origin);
		const share = math.min(1, dt * SWELLS);
		for (const { bed, sound } of this.beds) {
			const here = bed.inside === undefined || isIn(bed.inside, x, z);
			const { volume, outside = 0 } = bed;
			const wanted = volume * (here ? 1 : outside);
			sound.Volume += (wanted - sound.Volume) * share;
		}
		for (const each of this.scape.happenings) {
			if (os.clock() < (this.due.get(each) ?? 0)) continue;
			this.plan(each);
			this.once(each.ids, each.volume, each.speed, each.cut ?? 3, this.holder(each.at), each.reach);
		}
	}

	public isNear(ear: Vector3): boolean {
		return ear.sub(this.origin).Magnitude < HEARD;
	}

	public stop(): void {
		this.folder.Destroy();
	}
}

export function startSoundscapes(): void {
	const playing = new Map<Instance, Playing>();
	RunService.Heartbeat.Connect((dt) => {
		const ear = (Players.LocalPlayer.Character?.PrimaryPart ?? Workspace.CurrentCamera)?.GetPivot().Position;
		if (ear === undefined) return;
		for (const [place, each] of playing) {
			if (place.IsDescendantOf(Workspace) && each.isNear(ear)) continue;
			each.stop();
			playing.delete(place);
		}
		for (const place of CollectionService.GetTagged(CROWD_TAG)) {
			const origin = place.GetAttribute("Origin");
			const scape = SOUNDSCAPES[place.GetAttribute(CROWD_ATTRIBUTE) as string] as Soundscape | undefined;
			if (playing.has(place) || scape === undefined || !typeIs(origin, "Vector3")) continue;
			if (ear.sub(origin).Magnitude < HEARD) playing.set(place, new Playing(place, origin, scape));
		}
		for (const [, each] of playing) each.step(ear, dt);
	});
}
