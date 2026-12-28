/** Keeps the camera behind the car, and whatever hangs on its hook behind that. The wheel itself is the ordinary stick or the ordinary keys. */

import { TOWED_BY, TOWED_TAG } from "shared/jobs/towing";
import { follow, hookOf } from "shared/jobs/towRules";
import { headingOf } from "shared/sim/carMotion";
import { DRIVE_SPEED, DRIVE_TOP, startDriving } from "shared/sim/driving";
import { Spot } from "shared/world/districtLayout";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

/** How far back, how high, and how eagerly it swings round. */
const BACK = 21;
const LOOKS_DOWN = math.rad(17);
const SWINGS = 2.6;
/** After looking round by hand it stays there for a while. */
const HANDS_OFF = 1.6;

const hanging = new Map<PVInstance, Spot>();

/** Swing towed cars round behind whoever pulls them. */
function drawTowed(): void {
	for (const [car] of hanging) if (car.Parent === undefined) hanging.delete(car);
	for (const car of CollectionService.GetTagged(TOWED_TAG)) {
		if (!car.IsA("PVInstance")) continue;
		const id = car.GetAttribute(TOWED_BY) as number | undefined;
		const root = Players.GetPlayers()
			.find((each) => each.UserId === id)
			?.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined) continue;
		const now = car.GetPivot().Position;
		const { LookVector, Position } = root.CFrame;
		const hook = hookOf({ x: Position.X, z: Position.Z }, { x: LookVector.X, z: LookVector.Z });
		const at = follow(hanging.get(car) ?? { x: now.X, z: now.Z }, hook);
		hanging.set(car, at);
		const place = new Vector3(at.x, now.Y, at.z);
		car.PivotTo(CFrame.lookAt(place, new Vector3(hook.x, now.Y, hook.z)));
	}
}

export function startDriveCamera(): void {
	startDriving();
	RunService.RenderStepped.Connect(drawTowed);
	const player = Players.LocalPlayer;
	let near: number | undefined;
	let lookedAt = 0;
	UserInputService.InputChanged.Connect((input, taken) => {
		const looking = UserInputService.MouseBehavior !== Enum.MouseBehavior.Default;
		if (input.UserInputType === Enum.UserInputType.MouseMovement && looking) lookedAt = os.clock();
		if (input.UserInputType === Enum.UserInputType.Touch && !taken) lookedAt = os.clock();
	});
	RunService.BindToRenderStep("DriveCamera", Enum.RenderPriority.Camera.Value - 1, (dt) => {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const driving = root?.GetAttribute(DRIVE_TOP) !== undefined;
		if (!driving || root === undefined) {
			if (near !== undefined) player.CameraMinZoomDistance = near;
			near = undefined;
			return;
		}
		if (near === undefined) {
			near = player.CameraMinZoomDistance;
			player.CameraMinZoomDistance = BACK;
		}
		const speed = (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || speed < 3 || os.clock() - lookedAt < HANDS_OFF) return;
		const [, yaw] = root.CFrame.ToOrientation();
		const flat = headingOf(yaw).mul(math.cos(LOOKS_DOWN));
		const wanted = flat.sub(new Vector3(0, math.sin(LOOKS_DOWN), 0));
		const look = camera.CFrame.LookVector.Lerp(wanted, 1 - math.exp(-SWINGS * dt));
		if (look.Magnitude < 0.1) return;
		camera.CFrame = CFrame.lookAt(camera.CFrame.Position, camera.CFrame.Position.add(look));
	});
}
