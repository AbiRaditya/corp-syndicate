/** The camera in the hall: how long there is to get in front of it, and then the light. */

import { isCalm } from "client/combat/comfort";
import { openScreen } from "client/ui/curtain";
import { CREAM, HEADING } from "client/ui/family/theme";
import { edged, words } from "client/ui/plates";

const Debris = game.GetService("Debris");
const Players = game.GetService("Players");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");
/** Whoever stands farther away has nothing to do with it. */
const NEAR = 45;
const SMOKE = "rbxasset://textures/particles/smoke_main.dds";

export class Flash {
	private readonly sign = new Instance("BillboardGui");
	private readonly number = words(this.sign, "Number", 54, HEADING, CREAM);
	private readonly gui = new Instance("ScreenGui");
	private readonly white = new Instance("Frame");

	constructor() {
		const { gui, number, sign, white } = this;
		sign.Name = "CameraCount";
		sign.Size = UDim2.fromOffset(120, 70);
		sign.StudsOffsetWorldSpace = new Vector3(0, 2.6, 0);
		sign.LightInfluence = 0;
		sign.AlwaysOnTop = true;
		sign.Enabled = false;
		sign.ResetOnSpawn = false;
		number.Size = UDim2.fromScale(1, 1);
		number.TextXAlignment = Enum.TextXAlignment.Center;
		edged(number, 1.6);
		gui.Name = "CameraFlash";
		gui.ResetOnSpawn = false;
		gui.IgnoreGuiInset = true;
		gui.Enabled = false;
		white.Size = UDim2.fromScale(1, 1);
		white.BackgroundColor3 = Color3.fromRGB(255, 250, 238);
		white.BorderSizePixel = 0;
		white.Parent = gui;
		const screens = Players.LocalPlayer.WaitForChild("PlayerGui");
		sign.Parent = screens;
		gui.Parent = screens;
	}

	private far(at: Vector3): number {
		return (Players.LocalPlayer.Character?.PrimaryPart?.Position ?? Vector3.zero).sub(at).Magnitude;
	}

	private spot(at: Vector3, seconds: number): Attachment {
		const spot = new Instance("Attachment");
		spot.Position = at;
		spot.Parent = Workspace.Terrain;
		Debris.AddItem(spot, seconds);
		return spot;
	}

	public count(left: number, at: Vector3): void {
		if (this.far(at) > NEAR) return;
		const { number, sign } = this;
		sign.Adornee = this.spot(at, 1.05);
		sign.Enabled = true;
		number.Text = `${left}`;
		number.TextSize = 66;
		TweenService.Create(number, new TweenInfo(0.35, Enum.EasingStyle.Quad), { TextSize: 46 }).Play();
	}

	public go(at: Vector3): void {
		this.sign.Enabled = false;
		if (this.far(at) > NEAR) return;
		const spot = this.spot(at, 3);
		const puff = new Instance("ParticleEmitter");
		puff.Enabled = false;
		puff.Texture = SMOKE;
		puff.Color = new ColorSequence(Color3.fromRGB(226, 222, 214));
		puff.Size = new NumberSequence(0.6, 3.4);
		puff.Transparency = new NumberSequence(0.35, 1);
		puff.Lifetime = new NumberRange(1.2, 2.2);
		puff.Speed = new NumberRange(1.5, 3.5);
		puff.SpreadAngle = new Vector2(30, 30);
		puff.Parent = spot;
		puff.Emit(9);
		// No blinding for whoever asked for calm.
		const calm = isCalm();
		const light = new Instance("PointLight");
		light.Color = Color3.fromRGB(255, 246, 226);
		light.Range = 40;
		light.Brightness = calm ? 2 : 9;
		light.Parent = spot;
		TweenService.Create(light, new TweenInfo(0.5), { Brightness: 0 }).Play();
		if (calm) return;
		this.white.BackgroundTransparency = 0.25;
		openScreen(this.gui, true);
		const fades = TweenService.Create(this.white, new TweenInfo(0.55), { BackgroundTransparency: 1 });
		fades.Completed.Connect(() => openScreen(this.gui, false));
		fades.Play();
	}
}
