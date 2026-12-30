/** Leans in across a table to look at somebody's hands, and gives the camera back afterwards. */

import { isDrawn } from "client/ui/curtain";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");
/** From them towards the Boss, a little to the side and just above the table. */
const NEAR = 6.4;
const ASIDE = 0.7;
const ABOVE = 1.3;
const HANDS_BELOW = 0.5;
const VIEW = 50;
const USUAL_VIEW = 70;
const LEANS_IN = 7;
const FLAT = new Vector3(1, 0, 1);

export class CloseUp {
	private at: { readonly eye: Vector3; readonly aim: Vector3 } | undefined;
	private endsAt = math.huge;

	/** What it is looking at, while it does. */
	public target(): Vector3 | undefined {
		return this.at?.aim;
	}

	/** `them` is where they stand, at the height of their chest. */
	public begin(them: Vector3): void {
		const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const way = root?.Position.sub(them).mul(FLAT) ?? Vector3.zero;
		if (way.Magnitude < 1) return;
		const back = way.Unit;
		const eye = them.add(back.mul(NEAR)).add(back.Cross(Vector3.yAxis).mul(ASIDE));
		this.at = { eye: eye.add(new Vector3(0, ABOVE, 0)), aim: them.sub(new Vector3(0, HANDS_BELOW, 0)) };
		this.endsAt = math.huge;
	}

	/** Not at once: there is still something to see. */
	public endIn(seconds: number): void {
		if (this.at !== undefined) this.endsAt = os.clock() + seconds;
	}

	/** Call it every frame. Returns where it is looking from, while it does. */
	public step(dt: number): Vector3 | undefined {
		const camera = Workspace.CurrentCamera;
		if (this.at === undefined || camera === undefined) return undefined;
		if (os.clock() >= this.endsAt) {
			this.at = undefined;
			camera.CameraType = Enum.CameraType.Custom;
			camera.FieldOfView = USUAL_VIEW;
			return undefined;
		}
		// A cinematic has the camera to itself.
		if (isDrawn()) return undefined;
		const { aim, eye } = this.at;
		const share = 1 - math.exp(-LEANS_IN * dt);
		camera.CameraType = Enum.CameraType.Scriptable;
		camera.CFrame = camera.CFrame.Lerp(CFrame.lookAt(eye, aim), share);
		camera.FieldOfView += (VIEW - camera.FieldOfView) * share;
		return camera.CFrame.Position;
	}
}
