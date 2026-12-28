/**
 * Someone who plays a part but never fights: sits, stands, gestures and walks.
 * The body takes a moment to load. Until then an unseen block does the walking,
 * so the story never waits for it.
 */

import { Scene } from "server/jobs/scene";
import { between, BodyPose, SEATED, stride, UPRIGHT } from "server/jobs/tuesday/poses";
import { createCrewModel, plainStranger } from "server/world/CrewModels";
import { box } from "server/world/JobProps";
import { strike } from "server/world/StripDisplay";
import { clearTrack } from "shared/jobs/moving";
import { Pocket } from "shared/jobs/sting";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
export const POCKET_COLORS: Record<Pocket, Color3> = {
	orange: Color3.fromRGB(244, 126, 24),
	blue: Color3.fromRGB(40, 104, 236),
};
/** Which side of his chest, from his own point of view: left is negative. */
const POCKET_SIDE: Record<Pocket, number> = { orange: -0.56, blue: 0.56 };
const POCKET_WIDTH = 0.8;
/** Shows on every side of the hand that covers it. */
const TOUCHED_WIDTH = 1.8;
const BAND = Color3.fromRGB(40, 38, 42);

const NAME_DISTANCE = 45;
const MOVE_SECONDS = 0.3;
/** The seat keeps their feet off the floor, so the table doesn't hide them. */
const SEAT_LIFT = 0.7;
const RUNNING = 8;
const USUAL_HEIGHT = 3;

export interface Look {
	readonly name: string;
	readonly jacket: Color3;
	readonly hat: Color3;
	/** One of each color on the chest. */
	readonly pockets: boolean;
}

/** Something worn, and where it sits on the part it belongs to. */
interface Worn {
	readonly part: Part;
	readonly on: BasePart;
	readonly offset: CFrame;
}

export class Actor {
	private model: Model | undefined;
	private root: BasePart | undefined;
	private readonly unseen: Part;
	private mover: PVInstance;
	private readonly worn = new Array<Worn>();
	private readonly pockets = new Map<Pocket, Part>();
	/** Height of the middle of the body above the feet, standing and sitting. */
	private tall = USUAL_HEIGHT;
	private low = USUAL_HEIGHT;

	private from: BodyPose = UPRIGHT;
	private pose: BodyPose = UPRIGHT;
	private wasSeated = 0;
	private seated = 0;
	private changedAt = 0;
	private settled = false;
	private walkingAt: number | undefined;
	private running = false;
	private gone = false;

	constructor(
		private readonly scene: Scene,
		private readonly look: Look,
		private readonly level: Instance,
		private spot: Spot,
		private facing: Spot,
	) {
		this.unseen = box("Unseen", new Vector3(1, 1, 1), scene.place(spot, USUAL_HEIGHT), { color: BAND }, level);
		this.unseen.Transparency = 1;
		this.mover = this.unseen;
		task.spawn(() => this.load());
	}

	/** Yields while the body loads. */
	private load(): void {
		const model = createCrewModel(this.look.name, this.look.jacket, plainStranger(this.look.name));
		const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (this.gone || this.level.Parent === undefined || root === undefined) {
			model.Destroy();
			return;
		}
		const parts = model.GetDescendants().filter((each): each is BasePart => each.IsA("BasePart"));
		for (const part of parts) {
			part.Anchored = true;
			part.CanCollide = false;
			part.CanTouch = false;
			part.CanQuery = false;
		}
		// Nothing pulls them down, so measure how far their feet are below the middle.
		const heightIn = (pose: BodyPose) => {
			root.CFrame = new CFrame();
			strike(model, pose);
			let lowest = 0;
			for (const part of parts) lowest = math.min(lowest, part.Position.Y - part.Size.Y / 2);
			return -lowest;
		};
		this.tall = heightIn(UPRIGHT);
		this.low = heightIn(SEATED) + SEAT_LIFT;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (humanoid !== undefined) {
			humanoid.EvaluateStateMachine = false;
			humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
			humanoid.NameDisplayDistance = NAME_DISTANCE;
		}
		model.PrimaryPart = root;
		this.dress(model);
		this.model = model;
		this.root = root;
		this.settled = false;
		this.draw(1);
		model.Parent = this.level;
	}

	private dress(model: Model): void {
		const wear = (name: string, size: Vector3, on: string, offset: CFrame, color: Color3) => {
			const holder = model.FindFirstChild(on) as BasePart | undefined;
			const part = box(name, size, new CFrame(), { color }, model);
			if (holder !== undefined) this.worn.push({ part, on: holder, offset });
			return part;
		};
		const { hat, pockets } = this.look;
		wear("HatBrim", new Vector3(1.9, 0.16, 1.9), "Head", new CFrame(0, 0.5, 0), hat);
		wear("HatBand", new Vector3(1.26, 0.2, 1.26), "Head", new CFrame(0, 0.66, 0), BAND);
		wear("HatCrown", new Vector3(1.2, 0.6, 1.2), "Head", new CFrame(0, 0.9, 0), hat);
		if (!pockets) return;
		for (const pocket of ["orange", "blue"] as const) {
			let offset = new CFrame(POCKET_SIDE[pocket], 0.12, -0.53);
			// A cylinder lies along its x, so turn its round side to the front.
			if (pocket === "orange") offset = offset.mul(CFrame.Angles(0, math.rad(90), 0));
			const part = wear("Pocket", Vector3.one, "UpperTorso", offset, POCKET_COLORS[pocket]);
			if (pocket === "orange") part.Shape = Enum.PartType.Cylinder;
			this.pockets.set(pocket, part);
		}
		this.touch(undefined);
	}

	/** Light up the pocket his hand is on. */
	public touch(touched: Pocket | undefined): void {
		for (const [pocket, part] of this.pockets) {
			const width = pocket === touched ? TOUCHED_WIDTH : POCKET_WIDTH;
			// The small one stands out further, so the big one never covers it.
			const depth = pocket === touched ? 0.12 : 0.24;
			part.Size = pocket === "orange" ? new Vector3(depth, width, width) : new Vector3(width, width, depth);
			part.Material = pocket === touched ? M.Neon : M.SmoothPlastic;
		}
	}

	/** Take a pose, over a moment, wherever they are. */
	public act(pose: BodyPose, seated = false): void {
		const share = this.share();
		this.from = between(this.from, this.pose, share);
		this.wasSeated = this.height(share);
		this.pose = pose;
		this.seated = seated ? 1 : 0;
		this.changedAt = this.scene.now();
		this.settled = false;
	}

	public face(facing: Spot): void {
		this.facing = facing;
		this.settled = false;
	}

	public where(): Spot {
		return (this.walkingAt !== undefined ? this.scene.whereIs(this.mover) : undefined) ?? this.spot;
	}

	public isWalking(): boolean {
		return this.walkingAt !== undefined;
	}

	/** Points are where the feet go. A new walk replaces the one before. */
	public walk(points: ReadonlyArray<Vector3>, speed: number, arrived?: () => void): void {
		const mover = this.model ?? this.unseen;
		this.mover = mover;
		this.act(UPRIGHT);
		this.walkingAt = this.scene.now();
		this.running = speed >= RUNNING;
		const last = points[points.size() - 1];
		const lift = new Vector3(0, this.tall, 0);
		this.scene.send(
			mover,
			points.map((point) => point.add(lift)),
			speed,
			{
				arrived: () => {
					// Otherwise every screen would go on holding them here.
					clearTrack(mover);
					this.walkingAt = undefined;
					this.spot = { x: last.X, z: last.Z };
					this.settled = false;
					arrived?.();
				},
			},
		);
	}

	public vanish(): void {
		this.gone = true;
		this.model?.Destroy();
		this.model = undefined;
	}

	/** After things have moved. */
	public step(): void {
		const { model, walkingAt } = this;
		if (model === undefined) return;
		if (walkingAt !== undefined && this.mover === model) {
			strike(model, stride(this.scene.now() - walkingAt, this.running));
			this.putOn();
		} else if (!this.settled) {
			const share = this.share();
			this.draw(share);
			this.settled = share >= 1;
		}
	}

	private share(): number {
		return math.clamp((this.scene.now() - this.changedAt) / MOVE_SECONDS, 0, 1);
	}

	/** 1 when seated, 0 on their feet, and everything between while getting up. */
	private height(share: number): number {
		return this.wasSeated + (this.seated - this.wasSeated) * share;
	}

	private draw(share: number): void {
		const { model, root } = this;
		if (model === undefined || root === undefined) return;
		const at = this.scene.place(this.spot, this.tall + (this.low - this.tall) * this.height(share));
		root.CFrame = CFrame.lookAt(at, at.add(new Vector3(this.facing.x, 0, this.facing.z)));
		strike(model, between(this.from, this.pose, share));
		this.putOn();
	}

	private putOn(): void {
		for (const { part, on, offset } of this.worn) part.CFrame = on.CFrame.mul(offset);
	}
}
