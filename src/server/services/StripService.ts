/**
 * What each family shows on the Strip while it is on this server: the car in
 * its bay, the recruit beside it and the Boss's suit. Only for show. It reads
 * the family and never changes it.
 */

import { ChallengeService } from "server/services/ChallengeService";
import { Family, FamilyService } from "server/services/FamilyService";
import { paintCar } from "server/world/Dressing";
import { parkCar, standBeside, toColor } from "server/world/StripDisplay";
import { VisitService } from "server/services/VisitService";
import { recordLine, rivalryWith } from "shared/family/community/ties";
import { familyCard } from "shared/family/card";
import { CardView } from "shared/family/messages";
import { PARTS } from "shared/family/wardrobe/outfit";
import { featured, PRIMER, STANDING, worn } from "shared/family/style";
import { RemoteName } from "shared/remotes";

const Workspace = game.GetService("Workspace");
/** From any side of the car, without having to squeeze between two of them. */
const TAP_REACH = 40;
/** Clothes that would hide a suit and leave only a pair of odd-coloured hands. */
const COVERS: ReadonlyArray<Enum.AccessoryType> = [
	Enum.AccessoryType.Shirt,
	Enum.AccessoryType.TShirt,
	Enum.AccessoryType.Jacket,
	Enum.AccessoryType.Sweater,
];

interface Display {
	readonly model: Model;
	readonly car: Model;
	/** The recruit standing there, or on the way, and how. Empty for nobody. */
	friendKey: string;
	friend: Model | undefined;
	suit: string | undefined;
	readonly dressing: RBXScriptConnection;
}

export class StripService {
	private readonly displays = new Map<number, Display>();
	private readonly folder = new Instance("Folder");

	constructor(
		private readonly families: FamilyService,
		private readonly challenges: ChallengeService,
		private readonly visits: VisitService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		/** Whether this player may ask for another card so soon. */
		private readonly allow: (userId: number) => boolean,
	) {
		this.folder.Name = "Parked";
		this.folder.Parent = Workspace;
	}

	/** Call whenever a family may have changed. Only touches what is different. */
	public refresh(family: Family): void {
		if (family.gone) return;
		const { state } = family;
		const paint = toColor(worn(state, "paint")?.color ?? PRIMER);
		const display = this.displays.get(family.id) ?? this.open(family, paint);
		paintCar(display.car, paint);
		if (display.suit !== state.style.suit) {
			display.suit = state.style.suit;
			this.dressBoss(family);
		}
		this.showFriend(family, display);
	}

	public remove(family: Family): void {
		const display = this.displays.get(family.id);
		if (display === undefined) return;
		this.displays.delete(family.id);
		display.dressing.Disconnect();
		display.model.Destroy();
	}

	/** Show this Boss a family's card, if both are still here. */
	public showCard(viewer: Family, owner: Family): void {
		if (viewer.gone || owner.gone || viewer.activity !== undefined) return;
		const mine = viewer === owner;
		const { social } = owner.state;
		const rivalry = rivalryWith(viewer.state, owner.id);
		const view: CardView = {
			card: familyCard(owner.id, owner.name, owner.state),
			mine,
			muted: mine && this.challenges.isMuted(owner),
			problem: mine ? undefined : this.challenges.problem(viewer, owner, "practice"),
			doors: mine ? { closed: social.closed === true, garden: social.garden === true } : undefined,
			jobProblem: mine ? undefined : this.challenges.problem(viewer, owner, "two cars"),
			allianceProblem: mine ? "That's you" : this.challenges.problem(viewer, owner, "alliance"),
			visitProblem: this.visits.problem(viewer, owner),
			rivalry: rivalry !== undefined ? recordLine(rivalry) : undefined,
		};
		this.remotes.get(RemoteName.Card)!.FireClient(viewer.player, view);
	}

	private open(family: Family, paint: Color3): Display {
		const model = new Instance("Model");
		model.Name = `Parked${family.home + 1}`;
		const car = parkCar(family.home, paint);
		car.Parent = model;
		const tap = new Instance("ClickDetector");
		tap.MaxActivationDistance = TAP_REACH;
		tap.MouseClick.Connect((player) => {
			const viewer = this.families.get(player.UserId);
			if (viewer !== undefined && this.allow(player.UserId)) this.showCard(viewer, family);
		});
		tap.Parent = model;
		model.Parent = this.folder;
		const display: Display = {
			model,
			car,
			friendKey: "",
			friend: undefined,
			suit: undefined,
			// Every new body starts in the player's own colours.
			dressing: family.player.CharacterAppearanceLoaded.Connect(() => this.dressBoss(family)),
		};
		this.displays.set(family.id, display);
		return display;
	}

	private showFriend(family: Family, display: Display): void {
		const recruit = featured(family.state);
		const pose = worn(family.state, "pose");
		const key =
			recruit !== undefined
				? `${recruit.id}:${recruit.name}:${pose?.id}:${PARTS.map((part) => recruit.wardrobe.strip[part]).join(",")}`
				: "";
		if (display.friendKey === key) return;
		display.friendKey = key;
		display.friend?.Destroy();
		display.friend = undefined;
		if (recruit === undefined) return;
		const dress = { outfit: recruit.wardrobe.strip, complexion: recruit.complexion, story: recruit.story };
		task.spawn(() => {
			const [ok, result] = pcall(() =>
				standBeside(family.home, recruit.name.split(" ")[0], dress, pose?.pose ?? STANDING),
			);
			const wanted = this.displays.get(family.id) === display && display.friendKey === key;
			if (!ok) {
				warn(`[Strip] could not show ${recruit.name}: ${result}`);
				// Try again the next time anything changes.
				if (wanted) display.friendKey = "";
				return;
			}
			const model = result as Model;
			if (!wanted) {
				model.Destroy();
				return;
			}
			display.friend = model;
			model.Parent = display.model;
		});
	}

	/** Colour the torso and arms. Whatever the player wears over them stays as it is. */
	private dressBoss(family: Family): void {
		const color = worn(family.state, "suit")?.color;
		const character = family.player.Character;
		if (color === undefined || character === undefined) return;
		const covered = character
			.GetChildren()
			.some((each) => each.IsA("Accessory") && COVERS.includes(each.AccessoryType));
		const body = character.FindFirstChildOfClass("BodyColors");
		if (covered || body === undefined) return;
		const jacket = toColor(color);
		body.TorsoColor3 = jacket;
		body.LeftArmColor3 = jacket;
		body.RightArmColor3 = jacket;
	}
}
