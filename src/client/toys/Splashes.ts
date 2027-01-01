/** Wet feet. Running through the puddle splashes a little, and coming down in it with both feet splashes a lot. */

import { playClip } from "client/toys/clips";
import { FighterView } from "client/world";
import { LANDS_HARD, SPLASH_EVERY } from "shared/family/home/hydrant";
import { PUDDLE_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const Workspace = game.GetService("Workspace");
const DROP = "rbxasset://textures/particles/smoke_main.dds";
const WATER = Color3.fromRGB(214, 232, 242);
const FEET = 2.9;
/** Higher over the water than this, they are in the air. */
const OFF_GROUND = 3.7;
const FLAT = new Vector3(1, 0, 1);

interface Wader {
	at: Vector3;
	gone: number;
	falls: number;
}

export class Splashes {
	private readonly holder = new Instance("Attachment");
	private readonly drops = this.emitter(new NumberRange(7, 13), 0.3, 0.55, 55);
	private readonly crown = this.emitter(new NumberRange(13, 21), 0.45, 0.85, 34);
	private readonly waders = new Map<string, Wader>();

	constructor() {
		this.holder.Name = "Splash";
		this.holder.Parent = Workspace.Terrain;
	}

	private emitter(speed: NumberRange, size: number, seconds: number, spread: number): ParticleEmitter {
		const made = new Instance("ParticleEmitter");
		made.Enabled = false;
		made.Texture = DROP;
		made.Color = new ColorSequence(WATER);
		made.LightEmission = 0.35;
		made.Size = new NumberSequence(size, size * 0.5);
		made.Transparency = new NumberSequence(0.15, 0.9);
		made.Lifetime = new NumberRange(seconds * 0.6, seconds);
		made.Speed = speed;
		made.SpreadAngle = new Vector2(spread, spread);
		made.Acceleration = new Vector3(0, -55, 0);
		made.Parent = this.holder;
		return made;
	}

	private splash(at: Vector3, big: boolean): void {
		this.holder.WorldPosition = at;
		if (big) this.crown.Emit(34);
		else this.drops.Emit(9);
		playClip(big ? "plunge" : "splash", at, 0.92 + math.random() * 0.2);
	}

	/** Twenty times a second, with everybody there is. Costs nothing while every hydrant is shut. */
	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const puddle = CollectionService.GetTagged(PUDDLE_TAG).find((each) => each.GetAttribute("Wet") === true);
		if (puddle === undefined || !puddle.IsA("BasePart")) {
			this.waders.clear();
			return;
		}
		const { Position: middle, Size } = puddle;
		for (const { id, root } of fighters) {
			if (root === undefined) continue;
			const { Position: at } = root;
			const inside = at.sub(middle).mul(FLAT).Magnitude < Size.Y / 2 && math.abs(at.Y - middle.Y) < 12;
			if (!inside) {
				this.waders.delete(id);
				continue;
			}
			const feet = new Vector3(at.X, middle.Y + 0.1, at.Z);
			const wader = this.waders.get(id) ?? { at, gone: SPLASH_EVERY, falls: 0 };
			this.waders.set(id, wader);
			const falling = root.AssemblyLinearVelocity.Y;
			if (at.Y - middle.Y > OFF_GROUND || falling < LANDS_HARD) {
				wader.falls = math.min(wader.falls, falling);
				wader.at = at;
				continue;
			}
			if (wader.falls < LANDS_HARD && at.Y - middle.Y < FEET + 0.6) {
				this.splash(feet, true);
				wader.falls = 0;
				wader.gone = 0;
			}
			wader.gone += at.sub(wader.at).mul(FLAT).Magnitude;
			wader.at = at;
			if (wader.gone < SPLASH_EVERY) continue;
			wader.gone = 0;
			this.splash(feet, false);
		}
	}
}
