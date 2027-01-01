/** Steam and the swinging hook, as every player sees them. The server only says when. */

import { playAt } from "client/combat/sounds";

const CollectionService = game.GetService("CollectionService");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const STEAM = "Steam";
const HOOK = "SwingingHook";
const BLOWS = 1.3;
const SPRITE = "rbxasset://textures/particles/smoke_main.dds";
const IRON = Color3.fromRGB(44, 42, 46);
/** How high the rail is, and how far the hook hangs back when it is fast. */
const RAIL = 18;
const SWAY = 16;
/** The model of the hook hangs this far below its trolley, low enough to meet somebody. */
const LOWERED = 4.6;
const ALONG = CFrame.Angles(0, -math.pi / 2, 0);

function emitter(parent: Attachment, rate: number, speed: number, size: number, seconds: number): ParticleEmitter {
	const made = new Instance("ParticleEmitter");
	made.Texture = SPRITE;
	made.Color = new ColorSequence(Color3.fromRGB(226, 222, 214));
	made.LightEmission = 0.1;
	made.LightInfluence = 0.8;
	made.Rate = rate;
	made.Speed = new NumberRange(speed * 0.8, speed);
	made.Lifetime = new NumberRange(seconds * 0.7, seconds);
	made.Size = new NumberSequence([new NumberSequenceKeypoint(0, size * 0.25), new NumberSequenceKeypoint(1, size)]);
	made.Transparency = new NumberSequence([
		new NumberSequenceKeypoint(0, 0.35),
		new NumberSequenceKeypoint(0.6, 0.6),
		new NumberSequenceKeypoint(1, 1),
	]);
	made.SpreadAngle = new Vector2(7, 7);
	made.EmissionDirection = Enum.NormalId.Front;
	made.Drag = 1.2;
	made.Enabled = false;
	made.Parent = parent;
	return made;
}

function addVent(vent: Instance): void {
	if (!vent.IsA("BasePart")) return;
	const nozzle = new Instance("Attachment");
	nozzle.Position = new Vector3(0, 2.6, 0);
	nozzle.Parent = vent;
	const reach = (vent.GetAttribute("Reach") as number | undefined) ?? 18;
	const hiss = emitter(nozzle, 14, 7, 1.6, 0.6);
	const blast = emitter(nozzle, 90, reach * 1.9, 7, 0.85);
	vent.GetAttributeChangedSignal("BlowsAt").Connect(() => {
		const blowsAt = vent.GetAttribute("BlowsAt");
		if (!typeIs(blowsAt, "number")) return;
		hiss.Enabled = true;
		task.delay(math.max(0, blowsAt - Workspace.GetServerTimeNow()), () => {
			hiss.Enabled = false;
			blast.Enabled = true;
			playAt("steam", vent.Position);
			task.delay(BLOWS - 0.4, () => (blast.Enabled = false));
		});
	});
}

interface Hanging {
	readonly anchor: BasePart;
	readonly chain: Part;
	readonly hook: Part;
	/** Finished models, when there are any. */
	readonly trolley?: Model;
	readonly load?: Model;
	lean: number;
}

function iron(size: Vector3, parent: Instance): Part {
	const part = new Instance("Part");
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.Material = Enum.Material.Metal;
	part.Color = IRON;
	part.Size = size;
	part.Parent = parent;
	return part;
}

function place({ anchor, chain, hook, trolley, load }: Hanging, lean: number): void {
	const [from, to] = [anchor.Position, anchor.GetAttribute("To") as Vector3];
	const way = to.sub(from);
	const back = anchor.GetAttribute("Back") === true;
	const leaves = anchor.GetAttribute("LeavesAt") as number | undefined;
	const gone =
		leaves === undefined
			? -1
			: (Workspace.GetServerTimeNow() - leaves) * ((anchor.GetAttribute("Speed") as number) ?? 50);
	const share = math.clamp(gone / way.Magnitude, 0, 1);
	// Until it was sent once, it waits at the start.
	const along = leaves === undefined ? 0 : back ? 1 - share : share;
	const top = from.add(way.mul(along)).add(new Vector3(0, RAIL, 0));
	const frame = CFrame.lookAt(top, top.add(way.Unit)).mul(CFrame.Angles(math.rad(lean * (back ? 1 : -1)), 0, 0));
	if (trolley !== undefined && load !== undefined) {
		trolley.PivotTo(CFrame.lookAt(top, top.add(way.Unit)).mul(ALONG));
		load.PivotTo(frame.mul(new CFrame(0, -LOWERED, 0)).mul(ALONG));
		chain.CFrame = frame.mul(new CFrame(0, -LOWERED / 2, 0));
		return;
	}
	const long = RAIL - 3;
	chain.CFrame = frame.mul(new CFrame(0, -long / 2, 0));
	hook.CFrame = frame.mul(new CFrame(0, -long - 1, 0));
}

export function startHazards(): void {
	const hooks = new Map<Instance, Hanging>();
	const addHook = (anchor: Instance) => {
		if (!anchor.IsA("BasePart")) return;
		anchor.GetAttributeChangedSignal("LeavesAt").Connect(() => playAt("chain", anchor.Position));
		const trolley = anchor.FindFirstChild("Trolley") as Model | undefined;
		const load = anchor.FindFirstChild("Load") as Model | undefined;
		const dressed = trolley !== undefined && load !== undefined;
		const hook = iron(new Vector3(2.4, 3.4, 1.6), anchor);
		hook.Transparency = dressed ? 1 : 0;
		const chain = iron(new Vector3(0.5, dressed ? LOWERED : RAIL - 3, 0.5), anchor);
		hooks.set(anchor, { anchor, chain, hook, trolley, load, lean: 0 });
	};
	CollectionService.GetInstanceAddedSignal(STEAM).Connect(addVent);
	CollectionService.GetInstanceAddedSignal(HOOK).Connect(addHook);
	CollectionService.GetInstanceRemovedSignal(HOOK).Connect((anchor) => hooks.delete(anchor));
	for (const each of CollectionService.GetTagged(STEAM)) addVent(each);
	for (const each of CollectionService.GetTagged(HOOK)) addHook(each);
	RunService.PreRender.Connect((dt) => {
		const now = Workspace.GetServerTimeNow();
		for (const [, each] of hooks) {
			const leaves = each.anchor.GetAttribute("LeavesAt") as number | undefined;
			const since = leaves === undefined ? math.huge : now - leaves;
			// It draws back while it warns, hangs behind on the way, and swings out at the end.
			const wanted =
				since < 0
					? -SWAY * 0.6
					: since < 2
						? SWAY
						: since < 6
							? math.sin(since * 3.4) * SWAY * ((6 - since) / 4)
							: 0;
			each.lean += (wanted - each.lean) * math.min(1, dt * 7);
			place(each, each.lean);
		}
	});
}
