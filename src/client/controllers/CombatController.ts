/** Aiming, attacking, shoving and reloading. Only ever asks the server. */

import { bind } from "client/input";
import { Hud } from "client/ui/Hud";
import { commandSlots, FighterView, lookAlong, myRaid, myWhereabouts } from "client/world";
import { WEAPONS } from "shared/combat/weapons";
import { RemoteName, waitForRemote } from "shared/remotes";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");
const gameSettings = UserSettings().GetService("UserGameSettings");

const player = Players.LocalPlayer;
const NORMAL_VIEW = 70;
const AIM_VIEW = 52;
const NORMAL_ZOOM = 24;
const AIM_ZOOM = 9;
const SHOULDER = 2.2;
/** Thumbs are less precise than a mouse, so a near miss counts as pointing at a rival. */
const TOUCH_ASSIST_DEGREES = 7;
/** Firing from the hip on a phone has no dot to go by, so it is more forgiving. */
const TOUCH_HIP_DEGREES = 22;
const TOUCH_ASSIST_RANGE = 110;

export class CombatController {
	private aiming = false;
	private side = 1;
	private fighters: ReadonlyArray<FighterView> = [];
	/** While a recruit is selected the attack button confirms the order instead. */
	public onConfirm: (() => void) | undefined;

	constructor(private readonly hud: Hud) {
		const attack = waitForRemote(RemoteName.Attack);
		const shove = waitForRemote(RemoteName.Shove);
		const reload = waitForRemote(RemoteName.Reload);
		const loadout = waitForRemote(RemoteName.Loadout);

		bind({ name: "Attack", key: Enum.KeyCode.MouseLeftButton, button: hud.fire }, () => {
			if (this.onConfirm !== undefined) this.onConfirm();
			else if (this.me()?.holding === "") attack.FireServer(this.aimPoint());
		});
		bind({ name: "Shove", key: Enum.KeyCode.F, button: hud.shove }, () => shove.FireServer());
		bind({ name: "Reload", key: Enum.KeyCode.R, button: hud.reload }, () => reload.FireServer());
		bind({ name: "Shoulder", key: Enum.KeyCode.Q, button: hud.shoulder }, () => {
			this.side = -this.side;
		});
		bind(
			{ name: "Aim", key: Enum.KeyCode.MouseRightButton },
			() => this.setAim(true),
			() => this.setAim(false),
		);
		// Holding a thumb on Aim would leave none for the camera, so on a phone it toggles.
		hud.aim.Activated.Connect(() => this.setAim(!this.aiming));
		hud.weapon.Activated.Connect(() => loadout.FireServer(0));
		hud.portraits.forEach((portrait, index) =>
			portrait.weapon.Activated.Connect(() => loadout.FireServer(commandSlots()[index])),
		);
		RunService.RenderStepped.Connect((dt) => this.moveCamera(dt));
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters = fighters;
		const me = this.me();
		if (me === undefined) return;
		if (this.aiming && (me.holding !== "" || me.down)) this.setAim(false);
		const weapon = WEAPONS[me.weapon];
		this.hud.setBoss(me.health, me.weapon, me.ammo, me.reloading, me.holding !== "");
		const raid = myRaid();
		if (raid !== undefined) this.hud.setSetting(raid.peaceful ? "quiet job" : "fight");
		else this.hud.setSetting(myWhereabouts() === "strip" ? "strip" : "home");
		const ordering = this.onConfirm !== undefined;
		this.hud.setAttackLabel(ordering ? "Confirm order" : weapon.type === "gun" ? "Fire" : "Strike", ordering);
		const watching = weapon.type === "gun" && this.aiming;
		this.hud.setAim(this.aiming, watching && this.isBlocked(me), ordering);
	}

	/** Where a click or the centre dot is pointing. */
	public pointer(): Vector2 {
		if (this.aiming || this.hud.isTouch()) return Workspace.CurrentCamera!.ViewportSize.div(2);
		const mouse = UserInputService.GetMouseLocation();
		return new Vector2(mouse.X, mouse.Y);
	}

	private me(): FighterView | undefined {
		return this.fighters.find((each) => each.mine && each.slot === 0);
	}

	private ownModels(): Array<Instance> {
		const out = new Array<Instance>();
		for (const each of this.fighters) if (each.mine && each.model !== undefined) out.push(each.model);
		return out;
	}

	private aimPoint(): Vector3 {
		const point = lookAlong(this.pointer(), this.ownModels()).position;
		return this.hud.isTouch() ? this.assist(point) : point;
	}

	private assist(point: Vector3): Vector3 {
		const me = this.me();
		if (me?.root === undefined) return point;
		const from = me.root.Position;
		const wanted = point.sub(from).Unit;
		let best = point;
		let bestDot = math.cos(math.rad(this.aiming ? TOUCH_ASSIST_DEGREES : TOUCH_HIP_DEGREES));
		for (const each of this.fighters) {
			if (each.mine || each.down || each.root === undefined || each.encounter !== me.encounter) continue;
			const gap = each.root.Position.sub(from);
			if (gap.Magnitude > TOUCH_ASSIST_RANGE) continue;
			const dot = gap.Unit.Dot(wanted);
			if (dot > bestDot) {
				best = each.root.Position;
				bestDot = dot;
			}
		}
		return best;
	}

	/** The camera can see past a corner that the gun cannot. */
	private isBlocked(me: FighterView): boolean {
		if (me.root === undefined) return false;
		const chest = me.root.Position.add(new Vector3(0, 1.2, 0));
		const target = this.aimPoint();
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = this.ownModels();
		const hit = Workspace.Raycast(chest, target.sub(chest), params);
		return hit !== undefined && hit.Position.sub(target).Magnitude > 3;
	}

	private setAim(on: boolean): void {
		const me = this.me();
		const allowed = on && me?.holding === "" && !me.down && myRaid() !== undefined;
		this.aiming = allowed;
		gameSettings.RotationType = allowed ? Enum.RotationType.CameraRelative : Enum.RotationType.MovementRelative;
		player.CameraMaxZoomDistance = allowed ? AIM_ZOOM : NORMAL_ZOOM;
	}

	private moveCamera(dt: number): void {
		const camera = Workspace.CurrentCamera;
		const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
		if (camera === undefined || humanoid === undefined) return;
		const blend = 1 - math.exp(-14 * dt);
		const view = this.aiming ? AIM_VIEW : NORMAL_VIEW;
		camera.FieldOfView += (view - camera.FieldOfView) * blend;
		const offset = this.aiming ? new Vector3(SHOULDER * this.side, 0.6, 0) : Vector3.zero;
		humanoid.CameraOffset = humanoid.CameraOffset.Lerp(offset, blend);
	}
}
