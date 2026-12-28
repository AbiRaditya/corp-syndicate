/**
 * Raised guns and swings, drawn on each player's own screen by steering the
 * right hand. Purely visual: hits are timed and measured by the server.
 */

import { FighterView } from "client/world";
import { WEAPONS } from "shared/combat/weapons";
import { RemoteName, waitForRemote } from "shared/remotes";

const RunService = game.GetService("RunService");
const SWING_SECONDS = 0.4;

/** Hand position in front of the body, and how far the forearm is raised in degrees. */
function hand(x: number, y: number, z: number, raise: number): CFrame {
	return new CFrame(x, y, z).mul(CFrame.Angles(math.rad(raise), 0, 0));
}

const GUN = hand(1.1, 0.7, -2.2, 90);
const READY = hand(1.4, 0, -1.4, 55);
const RAISED = hand(1.5, 2.2, -0.4, 160);
const STRUCK = hand(0.2, 0, -2.1, 60);

interface Arm {
	readonly model: Model;
	readonly control: IKControl;
	readonly target: Attachment;
	rest: CFrame | undefined;
	swungAt: number;
}

export class PoseController {
	private readonly arms = new Map<string, Arm>();

	constructor() {
		waitForRemote(RemoteName.Effect).OnClientEvent.Connect((...details: Array<unknown>) => {
			const arm = details[0] === "swing" ? this.arms.get(details[3] as string) : undefined;
			if (arm !== undefined) arm.swungAt = os.clock();
		});
		RunService.RenderStepped.Connect(() => this.pose());
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const present = new Set<string>();
		for (const fighter of fighters) {
			const arm = this.armOf(fighter);
			if (arm === undefined) continue;
			present.add(fighter.id);
			if (!fighter.drawn || fighter.weapon === "fists") arm.rest = undefined;
			else arm.rest = WEAPONS[fighter.weapon].type === "gun" ? GUN : READY;
		}
		for (const [id] of this.arms) if (!present.has(id)) this.arms.delete(id);
	}

	private armOf(fighter: FighterView): Arm | undefined {
		const known = this.arms.get(fighter.id);
		if (known !== undefined && known.model === fighter.model && known.control.Parent !== undefined) return known;
		const model = fighter.model;
		const upper = model?.FindFirstChild("RightUpperArm") as BasePart | undefined;
		const lower = model?.FindFirstChild("RightHand") as BasePart | undefined;
		const humanoid = model?.FindFirstChildOfClass("Humanoid");
		if (model === undefined || fighter.root === undefined) return undefined;
		if (upper === undefined || lower === undefined || humanoid === undefined) return undefined;
		const target = new Instance("Attachment");
		target.Name = "HandTarget";
		target.CFrame = GUN;
		target.Parent = fighter.root;
		const control = new Instance("IKControl");
		control.Name = "ArmPose";
		control.Type = Enum.IKControlType.Transform;
		control.ChainRoot = upper;
		control.EndEffector = lower;
		control.Target = target;
		control.SmoothTime = 0.04;
		control.Weight = 0;
		// It would hold the hand up while the rest of the body falls.
		control.Enabled = !humanoid.PlatformStand;
		humanoid.GetPropertyChangedSignal("PlatformStand").Connect(() => (control.Enabled = !humanoid.PlatformStand));
		control.Parent = humanoid;
		const arm: Arm = { model, control, target, rest: undefined, swungAt: 0 };
		this.arms.set(fighter.id, arm);
		return arm;
	}

	private pose(): void {
		const now = os.clock();
		for (const [, arm] of this.arms) {
			const progress = (now - arm.swungAt) / SWING_SECONDS;
			if (progress < 1) {
				arm.control.Weight = 1;
				arm.target.CFrame = RAISED.Lerp(STRUCK, math.clamp((progress - 0.4) / 0.4, 0, 1));
			} else {
				arm.control.Weight = arm.rest !== undefined ? 1 : 0;
				if (arm.rest !== undefined) arm.target.CFrame = arm.rest;
			}
		}
	}
}
