/** How the Boss is, on a dial, and beside it what is in hand and how much is in it. */

import { BRASS, DIM, GAUGE, HEADING, IGNITION, IVORY, MINT, NIGHT } from "client/ui/family/theme";
import { Dial, housing } from "client/ui/field/Dial";
import { LOW } from "client/ui/field/Meter";
import { isTouch, Stage } from "client/ui/field/Stage";
import { capitals } from "client/ui/letters";
import { IconName } from "client/ui/pictures";
import { capsule, CAPSULE, icon, outline, round, showIcon, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { isGun, WeaponId, WEAPONS } from "shared/combat/weapons";

/** Anything else was picked up from the floor, and is a thing like a crate. */
const SIGNS: Partial<Record<WeaponId, IconName>> = {
	fists: "fists",
	knuckles: "knuckles",
	crowbar: "crowbar",
	bat: "bat",
	pistol: "pistol",
	revolver: "revolver",
	shotgun: "shotgun",
	sawnoff: "shotgun",
};
const MOST_PIPS = 3;
const LARGE = { dial: 148, thick: 15, wide: 172, tall: 122, number: 44, weapon: 138, low: 82 };
const PHONE = { dial: 66, thick: 7, wide: 82, tall: 56, number: 23, weapon: 104, low: 46 };

/** How far the plate goes under the dial, so the two are one instrument. */
export const BESIDE_DIAL = 18;
const EDGE = { large: 24, small: 8 };
const TOP = { small: 58, tablet: 252 };

/** Where health is, always: bottom left for a mouse, and above the walking thumb for anyone else. */
export function healthPlace({ small }: Stage): { readonly anchor: Vector2; readonly at: UDim2 } {
	if (small) return { anchor: Vector2.zero, at: UDim2.fromOffset(EDGE.small, TOP.small) };
	if (isTouch()) return { anchor: Vector2.zero, at: UDim2.fromOffset(EDGE.large, TOP.tablet) };
	return { anchor: new Vector2(0, 1), at: new UDim2(0, EDGE.large, 1, -EDGE.large) };
}

/** The plate beside the dial, for whoever wants to show something else on it. */
export function besideHealth(stage: Stage): { readonly at: UDim2; readonly size: UDim2 } {
	const { low, tall, weapon, wide } = stage.small ? PHONE : LARGE;
	const { anchor, at } = healthPlace(stage);
	const down = anchor.Y === 1 ? -low : tall - low;
	return {
		at: at.add(UDim2.fromOffset(wide - BESIDE_DIAL, down)),
		size: UDim2.fromOffset(weapon + BESIDE_DIAL, low),
	};
}

/** The dial in its housing, in one of two sizes. */
class Case {
	public readonly frame: Frame;
	private readonly dial: Dial;
	private readonly number: TextLabel;

	constructor(parent: Instance, { dial, number, tall, thick, wide }: typeof LARGE) {
		this.frame = housing(parent, "Health", wide, tall);
		this.frame.ZIndex = 2;
		const edge = (wide - dial) / 2;
		this.dial = new Dial(this.frame, dial, thick, LOW);
		this.dial.frame.Position = UDim2.fromOffset(edge, edge);
		this.number = words(this.frame, "Number", number, GAUGE);
		this.number.TextXAlignment = Enum.TextXAlignment.Center;
		this.number.Size = new UDim2(1, 0, 0, number);
		this.number.Position = UDim2.fromOffset(0, edge + dial / 2 - math.floor(number * 0.78));
		this.number.ZIndex = 5;
	}

	public show(health: number, share: number): void {
		this.number.Text = `${health}`;
		this.number.TextColor3 = share <= LOW ? IGNITION.Lerp(IVORY, 0.35) : IVORY;
		this.dial.show(share, share <= LOW ? IGNITION : MINT);
	}

	public step(dt: number): void {
		this.dial.step(dt);
	}
}

export class Vitals {
	public readonly frame = new Instance("Frame");
	/** Tap it to hold something else. */
	public readonly weapon = new Instance("TextButton");
	private readonly cases: { readonly large: Case; readonly phone: Case };
	private readonly plate: Frame;
	private readonly sign: Frame;
	private readonly holds: TextLabel;
	private readonly pips = new Array<Frame>();
	private readonly vest: TextLabel;
	/** At home and well, only what is in hand is worth a look. */
	private measured = true;

	constructor(private readonly stage: Stage) {
		const { frame, weapon } = this;
		frame.Name = "Boss";
		frame.BackgroundTransparency = 1;
		frame.Parent = stage.frame;
		this.plate = capsule(frame, "Holds", false, 16);
		this.cases = { large: new Case(frame, LARGE), phone: new Case(frame, PHONE) };
		this.sign = icon(this.plate, "fists", 34);
		this.holds = words(this.plate, "Left", 24, GAUGE);
		this.holds.TextXAlignment = Enum.TextXAlignment.Center;
		for (let index = 0; index < MOST_PIPS; index++) {
			const pip = new Instance("Frame");
			pip.Name = `Pip${index + 1}`;
			pip.BorderSizePixel = 0;
			round(pip, CAPSULE);
			outline(pip, NIGHT, 1.5);
			pip.Parent = frame;
			this.pips.push(pip);
		}
		this.vest = words(frame, "Vest", 14, GAUGE, DIM);
		this.vest.TextXAlignment = Enum.TextXAlignment.Center;
		this.vest.ZIndex = 6;
		weapon.Name = "Weapon";
		weapon.Text = "";
		weapon.BackgroundTransparency = 1;
		weapon.ZIndex = 7;
		weapon.Parent = frame;
	}

	/** In a car the plate shows how fast it goes, and nobody holds anything. */
	public setDriving(on: boolean): void {
		for (const part of [this.plate, this.weapon]) part.Visible = !on;
	}

	public show(me: FighterView, fighting: boolean, calm: boolean): void {
		const { ammo, armor, blocks, health, maxBlocks, maxHealth, phase, reserve, weapon } = me;
		const share = health / maxHealth;
		this.case().show(health, share);
		const counts = !calm || share < 1;
		if (counts !== this.measured) {
			this.measured = counts;
			this.layout();
		}
		const gun = isGun(weapon);
		showIcon(this.sign, SIGNS[weapon] ?? "crate");
		this.holds.Text = me.reloading ? "LOADING" : gun ? `${ammo}/${reserve}` : capitals(WEAPONS[weapon].label);
		this.holds.TextColor3 = gun && ammo === 0 ? IGNITION : IVORY;
		this.holds.FontFace = gun ? GAUGE : HEADING;
		this.vest.Text = armor > 0 ? `VEST ${armor}` : "HP";
		this.vest.Visible = counts && (armor > 0 || !this.stage.small);
		// How much more the guard can take, once that is the question.
		const guards = fighting && !gun && (phase === "guard" || phase === "broken" || blocks < maxBlocks);
		this.pips.forEach((pip, index) => {
			pip.Visible = guards && index < maxBlocks;
			const whole = index < blocks && phase !== "broken";
			pip.BackgroundColor3 = whole ? (phase === "guard" ? BRASS : IVORY) : NIGHT;
		});
	}

	public step(dt: number): void {
		if (this.frame.Visible && this.measured) this.case().step(dt);
	}

	private case(): Case {
		return this.stage.small ? this.cases.phone : this.cases.large;
	}

	public size(): Vector2 {
		const { low, tall, weapon, wide } = this.stage.small ? PHONE : LARGE;
		return this.measured ? new Vector2(wide + weapon, tall) : new Vector2(weapon + 12, low);
	}

	public layout(): void {
		const { small } = this.stage;
		const size = small ? PHONE : LARGE;
		const { measured: shown } = this;
		const { X, Y } = this.size();
		this.frame.Size = UDim2.fromOffset(X, Y);
		const { large, phone } = this.cases;
		large.frame.Visible = shown && !small;
		phone.frame.Visible = shown && small;
		const tuck = shown ? BESIDE_DIAL : 0;
		this.plate.Position = new UDim2(0, shown ? size.wide - tuck : 0, 1, -size.low);
		this.plate.Size = UDim2.fromOffset(size.weapon + tuck, size.low);
		const art = small ? 22 : 42;
		this.sign.Size = UDim2.fromOffset(art, art);
		this.sign.SetAttribute("Sign", undefined);
		this.sign.Position = new UDim2(0.5, tuck / 2 - art / 2, 0, small ? 3 : 5);
		this.holds.TextSize = small ? 14 : 20;
		this.holds.Position = new UDim2(0, tuck, 1, small ? -21 : -33);
		this.holds.Size = new UDim2(1, -tuck, 0, small ? 18 : 26);
		this.vest.TextSize = small ? 12 : 15;
		this.vest.Position = new UDim2(0, 0, 1, small ? -12 : -25);
		this.vest.Size = UDim2.fromOffset(size.wide, small ? 12 : 18);
		const pip = small ? 18 : 26;
		this.pips.forEach((each, index) => {
			each.Size = UDim2.fromOffset(pip, small ? 6 : 8);
			each.Position = new UDim2(0, size.wide + 6 + index * (pip + 6), 1, -size.low - (small ? 12 : 16));
		});
		this.weapon.Position = this.plate.Position;
		this.weapon.Size = UDim2.fromOffset(size.weapon + tuck, math.max(size.low, 44));
		this.weapon.Active = isTouch() || !small;
	}
}
