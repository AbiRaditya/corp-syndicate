/**
 * Moves every face on this screen. Others say what somebody feels; a face finds
 * out by itself what is said, and where to look. Nothing of it is ever sent
 * anywhere, so it costs no network and a slow connection never freezes a smile.
 */

import { ExpressionId } from "shared/face/expressions";
import { FaceMotion } from "shared/face/motion";
import { facsOf, OwnHead } from "shared/face/ownHead";
import { BoneName, bonesOf, FacePose, FaceShape, shapeOf } from "shared/face/pose";
import { Speech, speechFor } from "shared/face/talk";
import { RemoteName, waitForRemote } from "shared/remotes";
import { Rng } from "shared/rng";
import { FACE_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Nearer than this a face moves every frame, and farther than FARTHEST not at all. */
const NEAR = 24;
const FARTHEST = 75;
/** In between, one frame out of so many. */
const SELDOM = 3;
/** The words over a head are gone after this. See Speech.ts. */
const BUBBLE_SECONDS = 2.5;
/** Eyes turn this far and no farther. The neck does the rest. */
const MOST_ACROSS = math.rad(38);
const MOST_UP = math.rad(26);
/** This near the Boss, people look at them every now and then. */
const NOTICES = 13;
const SPEECH = "Speech";
const EYES_UP = new Vector3(0, 0.1, 0);

/** What a cinematic asks of somebody. It comes before everything else. */
export interface Direction {
	readonly feels?: ExpressionId;
	readonly looksAt?: Vector3;
	readonly speech?: Speech;
	/** Seconds since they began to speak. */
	readonly elapsed?: number;
}

interface Rig {
	readonly model: Instance;
	readonly head: BasePart;
	readonly shape: FaceShape;
	readonly motion: FaceMotion;
	readonly rng: Rng;
	/** One of our faces, or a player's own head that can move. */
	readonly bones: Map<BoneName, Bone>;
	readonly own: FaceControls | undefined;
	readonly ends: () => void;
	says: { readonly speech: Speech; readonly since: number } | undefined;
	/** Until when they look at the Boss, or do not. */
	turnsAt: number;
	notices: boolean;
}

export class FacePlayer {
	private readonly rigs = new Map<Instance, Rig>();
	/** What somebody feels, by their body. Calm when it is missing. */
	public readonly feels = new Map<Instance, ExpressionId>();
	/** What somebody has their eyes on, in the world. */
	public readonly eyes = new Map<Instance, Vector3>();
	public readonly staged = new Map<Instance, Direction>();
	private frame = 0;
	private seeds = 1;

	constructor() {
		CollectionService.GetInstanceAddedSignal(FACE_TAG).Connect((piece) => this.add(piece));
		CollectionService.GetInstanceRemovedSignal(FACE_TAG).Connect((piece) => this.remove(piece));
		for (const piece of CollectionService.GetTagged(FACE_TAG)) this.add(piece);
		const watch = (player: Player) => {
			player.CharacterAdded.Connect((character) => this.addOwnHead(character));
			if (player.Character !== undefined) this.addOwnHead(player.Character);
		};
		Players.PlayerAdded.Connect(watch);
		for (const player of Players.GetPlayers()) task.spawn(watch, player);
		waitForRemote(RemoteName.Caption).OnClientEvent.Connect((who, line) =>
			this.sayAs(who as string, line as string),
		);
		// Bones are free to move by now, and the picture has not been drawn yet.
		RunService.PreRender.Connect(() => this.step());
	}

	/** Move somebody's mouth to these words, until they could have been read. */
	public say(model: Instance, text: string, within?: number): void {
		const speech = speechFor(text, within);
		for (const [, rig] of this.rigs) if (rig.model === model) rig.says = { speech, since: os.clock() };
	}

	/** A caption only has a name. The nearest person who is called that says it. */
	private sayAs(who: string, text: string): void {
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		let nearest: Rig | undefined;
		let gap = FARTHEST;
		for (const [, rig] of this.rigs) {
			const away = rig.head.Position.sub(eye).Magnitude;
			if (rig.model.Name !== who || away >= gap) continue;
			nearest = rig;
			gap = away;
		}
		if (nearest !== undefined) this.say(nearest.model, text);
	}

	// ── Who has a face ─────────────────────────────────────────────────────

	private add(piece: Instance): void {
		// Likenesses in menus hold still.
		if (!piece.IsDescendantOf(Workspace)) return;
		const model = piece.FindFirstAncestorOfClass("Model");
		const head = model?.FindFirstChild("Head");
		if (model === undefined || head === undefined || !head.IsA("BasePart")) return;
		this.open(piece, model, head, piece.GetAttribute("Face") as string | undefined, undefined);
	}

	/** A player's own head moves too, if it is one that can. Getting dressed may bring another one. */
	private addOwnHead(character: Model): void {
		const found = (each: Instance) => {
			const head = each.Parent;
			if (!each.IsA("FaceControls") || head === undefined || !head.IsA("BasePart")) return;
			this.open(each, character, head, undefined, each);
			each.Destroying.Once(() => this.remove(each));
		};
		for (const each of character.GetDescendants()) found(each);
		character.DescendantAdded.Connect(found);
	}

	private open(
		key: Instance,
		model: Instance,
		head: BasePart,
		id: string | undefined,
		own: FaceControls | undefined,
	): void {
		this.remove(key);
		this.seeds += 1;
		const rng = new Rng(this.seeds * 7919 + math.floor(os.clock() * 10));
		const spoken = (gui: Instance) => {
			if (gui.Name !== SPEECH) return;
			// The words come in right after the sheet they are on.
			task.defer(() => {
				const label = gui.FindFirstChildOfClass("TextLabel");
				if (label !== undefined) this.say(model, label.Text, BUBBLE_SECONDS);
			});
		};
		const listening = head.ChildAdded.Connect(spoken);
		this.rigs.set(key, {
			model,
			head,
			shape: shapeOf(id),
			motion: new FaceMotion(rng, os.clock()),
			rng,
			bones: new Map(),
			own,
			ends: () => listening.Disconnect(),
			says: undefined,
			turnsAt: 0,
			notices: false,
		});
	}

	private remove(key: Instance): void {
		const rig = this.rigs.get(key);
		if (rig === undefined) return;
		rig.ends();
		this.rigs.delete(key);
		for (const [, other] of this.rigs) if (other.model === rig.model) return;
		this.feels.delete(rig.model);
		this.eyes.delete(rig.model);
	}

	// ── Every frame ────────────────────────────────────────────────────────

	private step(): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		const now = os.clock();
		const boss = Players.LocalPlayer.Character?.FindFirstChild("Head") as BasePart | undefined;
		this.frame += 1;
		let turn = 0;
		for (const [key, rig] of this.rigs) {
			turn += 1;
			const gap = rig.head.Position.sub(camera.CFrame.Position);
			if (gap.Magnitude > FARTHEST) continue;
			if (gap.Magnitude > NEAR && (this.frame + turn) % SELDOM !== 0) continue;
			// Behind the camera, or with their back to it.
			if (gap.Dot(camera.CFrame.LookVector) < -2 || gap.Dot(rig.head.CFrame.LookVector) > gap.Magnitude * 0.5)
				continue;
			if (rig.own === undefined && rig.bones.size() === 0 && !this.findBones(key, rig)) continue;
			this.draw(rig, this.poseFor(rig, now, boss));
		}
	}

	private findBones(piece: Instance, { bones }: Rig): boolean {
		for (const each of piece.GetDescendants()) if (each.IsA("Bone")) bones.set(each.Name as BoneName, each);
		return bones.size() > 0;
	}

	private poseFor(rig: Rig, now: number, boss: BasePart | undefined): FacePose {
		const { model, motion } = rig;
		const asked = this.staged.get(model);
		const feels = asked?.feels ?? this.feels.get(model) ?? "calm";
		if (rig.says !== undefined && now - rig.says.since > rig.says.speech.seconds) rig.says = undefined;
		const says =
			asked?.speech !== undefined
				? { speech: asked.speech, elapsed: asked.elapsed ?? 0 }
				: rig.says && { speech: rig.says.speech, elapsed: now - rig.says.since };
		const at =
			asked?.looksAt ?? this.eyes.get(model) ?? (asked === undefined ? this.noticed(rig, now, boss) : undefined);
		return motion.step(now, { feels, says, looks: at && this.towards(rig.head, at) });
	}

	/** Someone with nothing to look at looks up at the Boss now and then. */
	private noticed(rig: Rig, now: number, boss: BasePart | undefined): Vector3 | undefined {
		if (boss === undefined || boss.Parent === rig.model) return undefined;
		if (now >= rig.turnsAt) {
			rig.notices = !rig.notices;
			rig.turnsAt = now + 1.2 + rig.rng.nextNumber() * (rig.notices ? 2.2 : 4);
		}
		const gap = boss.Position.sub(rig.head.Position);
		const sees = gap.Magnitude < NOTICES && gap.Dot(rig.head.CFrame.LookVector) > gap.Magnitude * 0.5;
		return rig.notices && sees ? boss.Position.add(EYES_UP) : undefined;
	}

	private towards(head: BasePart, at: Vector3): readonly [number, number] {
		const { X, Y, Z } = head.CFrame.PointToObjectSpace(at);
		const across = math.atan2(-X, math.max(0.01, -Z));
		const up = math.atan2(Y, math.max(0.01, math.sqrt(X * X + Z * Z)));
		return [math.clamp(across / MOST_ACROSS, -1, 1), math.clamp(up / MOST_UP, -1, 1)];
	}

	private draw({ bones, own, shape }: Rig, pose: FacePose): void {
		if (own !== undefined) {
			const controls = own as unknown as Record<OwnHead, number>;
			for (const [name, value] of pairs(facsOf(pose))) controls[name] = value;
			return;
		}
		const moved = bonesOf(pose, shape);
		// A face looks to -Z, so its own left is -X.
		for (const [name, bone] of bones) {
			const to = moved[name] as (typeof moved)[BoneName] | undefined;
			if (to !== undefined) bone.Transform = new CFrame(-to[0], to[1], 0);
		}
	}
}
