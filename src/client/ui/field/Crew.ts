/** The two who came along: a round window, a name, what they hold and do, and how they are. Tap one to give an order. */

import { ALERT, BRASS, DIM, HEADING, IVORY, STRONG } from "client/ui/family/theme";
import { Meter } from "client/ui/field/Meter";
import { isTouch, Stage } from "client/ui/field/Stage";
import { focus, Pictured, pose } from "client/ui/likeness";
import { capitals, signWidth } from "client/ui/letters";
import { move, strike } from "client/ui/motion";
import { capsule, fins, keyCap, window, words } from "client/ui/plates";
import { WeaponId, WEAPONS } from "shared/combat/weapons";
import { MAX_HEALTH } from "shared/config/balance";
import { PARTS } from "shared/family/wardrobe/outfit";

export interface CrewCard {
	readonly name: string;
	readonly health: number;
	readonly weapon: WeaponId;
	readonly status: string;
	readonly problem: string;
	readonly selected: boolean;
	readonly out: boolean;
}

/** Whose face goes with a name. */
export interface Known {
	readonly name: string;
	readonly person: Pictured;
}

/** The capsule, its window, the letters and the room between two of them. */
const LARGE = { wide: 356, tall: 60, window: 72, name: 23, line: 18, gap: 10 };
const PHONE = { wide: 156, tall: 54, window: 54, name: 17, line: 14, gap: 6 };
const GREY = Color3.fromRGB(120, 130, 130);
const WHITE = new Color3(1, 1, 1);

class Card {
	/** All of it can be tapped. */
	public readonly button = new Instance("TextButton");
	/** Changes what they carry. Only where there is time for it. */
	public readonly weapon = new Instance("TextButton");
	private readonly body: Frame;
	private readonly name: TextLabel;
	private readonly line: TextLabel;
	private readonly health: Meter;
	private readonly key: TextLabel;
	private readonly wing: Frame;
	private readonly print: { frame: ViewportFrame; edge: UIStroke };
	private look = "";
	private figure: Model | undefined;
	private picked = false;
	private brief = false;
	private usual = LARGE.name;
	public status = "";

	constructor(
		parent: Instance,
		private readonly slot: number,
	) {
		const { button, weapon } = this;
		button.Name = `Crew${slot}`;
		button.Text = "";
		button.BackgroundTransparency = 1;
		button.Visible = false;
		button.Parent = parent;
		this.body = capsule(button, "Body");
		this.wing = fins(this.body, "right", 30);
		this.name = words(this.body, "Name", LARGE.name, HEADING);
		this.name.TextTruncate = Enum.TextTruncate.AtEnd;
		this.line = words(this.body, "Status", LARGE.line, STRONG);
		this.line.TextTruncate = Enum.TextTruncate.AtEnd;
		this.health = new Meter(this.body, "Health", IVORY);
		this.key = keyCap(this.body, `${slot}`, 15);
		this.print = window(button, "Window", LARGE.window);
		this.print.frame.ZIndex = 2;
		weapon.Name = "Weapon";
		weapon.Text = "";
		weapon.BackgroundTransparency = 1;
		weapon.ZIndex = 3;
		weapon.Parent = button;
	}

	public show(card: CrewCard | undefined, known: Known | undefined, fighting: boolean): void {
		const { button, health, line, name, print, weapon } = this;
		button.Visible = card !== undefined;
		if (card === undefined) return;
		const problem = card.problem !== "";
		// The first words say what they do. The rest is for the order wheel.
		const [does] = card.out ? [card.status] : card.status.split(" · ");
		const holds = WEAPONS[card.weapon].label;
		const told = card.selected ? "Your word?" : problem ? card.problem : card.out ? does : "";
		this.status = does;
		if (name.Text !== capitals(card.name)) {
			name.Text = capitals(card.name);
			this.fit();
		}
		const busy = does !== "" && does !== "With you";
		// A phone has room for one of them, and what they do matters more.
		line.Text =
			told !== "" ? told : busy ? (this.brief ? does.gsub("the Boss$", "Boss")[0] : `${holds} · ${does}`) : holds;
		line.TextColor3 = problem || card.out ? ALERT : card.selected ? BRASS : IVORY;
		weapon.Visible = !fighting && told === "";
		health.frame.Visible = fighting || card.health < MAX_HEALTH;
		health.show(card.health / MAX_HEALTH);
		print.frame.ImageColor3 = card.out ? GREY : WHITE;
		print.edge.Color = card.selected ? IVORY : card.out ? DIM : BRASS;
		if (card.selected !== this.picked) {
			this.picked = card.selected;
			move(print.edge, "switch", { Thickness: card.selected ? 5 : 3 });
			if (card.selected) strike(print.frame, 1.12);
		}
		this.draw(known);
	}

	/** Their likeness, built again only when they have something else on. */
	private draw(known: Known | undefined): void {
		if (known === undefined) return;
		const { face, marks, outfit } = known.person;
		const look = `${known.name} ${face} ${marks} ${PARTS.map((part) => outfit[part]).join(" ")}`;
		if (look === this.look) return;
		this.look = look;
		this.figure?.Destroy();
		this.figure = pose(this.print.frame, known.person);
		focus(this.print.frame, false, 0, 1.12);
	}

	/** A whole name in smaller letters says more than half of one in large letters. */
	private fit(): void {
		const { name, usual } = this;
		const fits = (name.Size.X.Offset / signWidth(name.Text, 100)) * 100;
		name.TextSize = math.clamp(math.floor(fits), 12, usual);
	}

	public layout(small: boolean, touch: boolean): void {
		const { body, button, health, key, line, name, print, weapon } = this;
		const size = small ? PHONE : LARGE;
		this.brief = small;
		const at = this.slot - 1;
		const apart = small ? 0 : size.window + size.gap;
		button.Size = UDim2.fromOffset(size.wide, size.window);
		// Side by side on a phone, where height is scarce, and one over the other anywhere else.
		button.Position = UDim2.fromOffset(small ? at * (size.wide + size.gap) : 0, at * apart);
		body.Position = UDim2.fromOffset(size.window / 2, (size.window - size.tall) / 2);
		body.Size = UDim2.fromOffset(size.wide - size.window / 2, size.tall);
		print.frame.Size = UDim2.fromOffset(size.window, size.window);
		const left = size.window / 2 + (small ? 6 : 10);
		const room = size.wide - size.window / 2 - left - (small ? 12 : 18);
		const keyed = !touch;
		key.Visible = keyed;
		key.TextSize = 14;
		key.Size = UDim2.fromOffset(0, 20);
		key.Position = UDim2.fromOffset(left, 8);
		const beside = keyed ? 28 : 0;
		const meter = small ? 0 : 92;
		name.Position = UDim2.fromOffset(left + beside, small ? 5 : 9);
		name.Size = UDim2.fromOffset(room - beside - (meter > 0 ? meter + 6 : 0), size.name);
		this.usual = size.name;
		this.fit();
		line.TextSize = size.line;
		line.Position = UDim2.fromOffset(left, small ? 21 : 33);
		line.Size = UDim2.fromOffset(room, size.line + 3);
		health.frame.Position = small
			? UDim2.fromOffset(left, size.tall - 14)
			: UDim2.fromOffset(left + room - meter, 13);
		health.frame.Size = UDim2.fromOffset(small ? room : meter, small ? 9 : 13);
		this.wing.Visible = !small;
		weapon.Position = UDim2.fromOffset(size.window, 0);
		weapon.Size = UDim2.fromOffset(size.wide - size.window, math.max(44, size.window));
	}
}

export class Crew {
	public readonly frame = new Instance("Frame");
	public readonly cards: ReadonlyArray<Card> = [new Card(this.frame, 1), new Card(this.frame, 2)];
	private faces: ReadonlyArray<Known> = [];

	constructor(private readonly stage: Stage) {
		this.frame.Name = "Crew";
		this.frame.BackgroundTransparency = 1;
		this.frame.Parent = stage.frame;
	}

	public setFaces(faces: ReadonlyArray<Known>): void {
		this.faces = faces;
	}

	public show(slot: number, card: CrewCard | undefined, fighting: boolean): void {
		this.cards[slot - 1].show(
			card,
			this.faces.find((each) => each.name === card?.name),
			fighting,
		);
	}

	/** Somebody is out there doing something else than walking along. */
	public anyBusy(): boolean {
		return this.cards.some(({ button, status }) => button.Visible && status !== "" && status !== "With you");
	}

	/** How tall both are, and how wide. */
	public size(): Vector2 {
		const { small } = this.stage;
		const { wide, window: round, gap } = small ? PHONE : LARGE;
		return small ? new Vector2(wide * 2 + gap, round) : new Vector2(wide, round * 2 + gap);
	}

	public layout(): void {
		const { small } = this.stage;
		const { X, Y } = this.size();
		this.frame.Size = UDim2.fromOffset(X, Y);
		for (const card of this.cards) card.layout(small, isTouch());
	}
}
