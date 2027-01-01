/** Pick a recruit, choose from the wheel, and point at something only when it is not clear what is meant. */

import { bind } from "client/input";
import { CombatController } from "client/controllers/CombatController";
import { CommandWheel } from "client/ui/CommandWheel";
import { Decision } from "client/ui/Decision";
import { BRASS, IVORY, MINT, PETROL, STRONG } from "client/ui/family/theme";
import { Hud } from "client/ui/Hud";
import { capitals } from "client/ui/letters";
import { CAPSULE, outline, round } from "client/ui/plates";
import {
	alliesOf,
	commandSlots,
	FighterView,
	flat,
	isGuarding,
	lookAlong,
	myRaid,
	raidLoot,
	watchMood,
} from "client/world";
import { Point } from "shared/carry/carryRules";
import {
	canStage,
	Choices,
	Command,
	COMMAND_NAMES,
	CommandRequest,
	needsHands,
	PlanState,
	signalFor,
	targetOf,
	Watched,
	watchedAt,
	WHEEL,
	whyNot,
} from "shared/crew/commands";
import { RemoteName, waitForRemote } from "shared/remotes";

const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");
const COLORS = [IVORY, MINT];
/** A key held longer than this chooses when it is let go. A tap leaves the wheel open. */
const HELD_SECONDS = 0.22;
const SAME_CLICK_SECONDS = 0.15;

const MEANS: Record<Command, string> = {
	hold: "Stays there and fights within reach, until you say otherwise",
	cover: "Stays close and stops whoever comes for them",
	collect: "Both hands occupied",
	rescue: "Goes there at once and brings them to safety",
	regroup: "Everyone comes back. What they carry stays with them",
};
const MEANS_SLEEP = "Goes round behind him, quietly, and sings him to sleep";
const PICK: Record<Command, string> = {
	hold: "where to hold",
	cover: "who to cover",
	collect: "what to collect",
	rescue: "who to rescue",
	regroup: "",
};

function createMarker(color: Color3): Part {
	const marker = new Instance("Part");
	marker.Name = "OrderMarker";
	marker.Shape = Enum.PartType.Cylinder;
	marker.Size = new Vector3(0.2, 4, 4);
	marker.Color = color;
	marker.Material = Enum.Material.Neon;
	marker.Transparency = 0.35;
	marker.Anchored = true;
	marker.CanCollide = false;
	marker.CanQuery = false;
	marker.CanTouch = false;
	marker.CastShadow = false;
	return marker;
}

/** What the lit part of the wheel is about, written where it is. */
function createTag(marker: Part): TextLabel {
	const gui = new Instance("BillboardGui");
	gui.Name = "Tag";
	gui.Size = UDim2.fromOffset(190, 30);
	gui.StudsOffsetWorldSpace = new Vector3(0, 4.4, 0);
	gui.AlwaysOnTop = true;
	gui.LightInfluence = 0;
	gui.Parent = marker;
	const label = new Instance("TextLabel");
	label.Name = "Name";
	label.AutomaticSize = Enum.AutomaticSize.X;
	label.AnchorPoint = new Vector2(0.5, 0);
	label.Position = UDim2.fromScale(0.5, 0);
	label.Size = new UDim2(0, 0, 1, 0);
	label.BackgroundColor3 = PETROL;
	label.BorderSizePixel = 0;
	label.TextColor3 = IVORY;
	label.FontFace = STRONG;
	label.TextSize = 16;
	round(label, CAPSULE);
	outline(label, BRASS, 2);
	const room = new Instance("UIPadding");
	room.PaddingLeft = new UDim(0, 10);
	room.PaddingRight = new UDim(0, 10);
	room.Parent = label;
	label.Parent = gui;
	return label;
}

function placeMarker(marker: Part, x: number, y: number, z: number): void {
	marker.CFrame = new CFrame(x, y, z).mul(CFrame.Angles(0, 0, math.rad(90)));
	marker.Parent = Workspace;
}

/** A place, and how high it is: some have a second floor. */
interface Raised extends Point {
	readonly y: number;
}

function raised({ X, Y, Z }: Vector3): Raised {
	return { x: X, y: Y, z: Z };
}

function statusOf(recruit: FighterView): string {
	if (recruit.sittingOut) return "Out of the fight";
	if (!recruit.down) return recruit.status;
	return recruit.rescueIn !== undefined ? `Down · ${recruit.rescueIn} s` : "Down";
}

export class OrderController {
	private selected = 0;
	/** Chosen from the wheel, and still waiting for the Boss to point at something. */
	private asking: Command | undefined;
	/** Wait for the signal. Every new wheel starts with going now. */
	private signal = false;
	private openedAt = 0;
	/** Where a mouse was pointing when the wheel opened. */
	private aimed: Raised | undefined;
	private fighters: ReadonlyArray<FighterView> = [];
	private readonly orderRemote = waitForRemote(RemoteName.Order);
	private readonly regroupRemote = waitForRemote(RemoteName.Regroup);
	private readonly signalRemote = waitForRemote(RemoteName.Signal);
	private readonly markers = COLORS.map(createMarker);
	private readonly preview = createMarker(BRASS);
	private readonly tag = createTag(this.preview);
	private readonly wheel = new CommandWheel();
	private readonly decision = new Decision();

	constructor(
		private readonly hud: Hud,
		private readonly combat: CombatController,
	) {
		[Enum.KeyCode.One, Enum.KeyCode.Two].forEach((key, index) => {
			bind(
				{ name: `Crew${index + 1}`, key, button: hud.portraits[index].button },
				() => this.select(index + 1),
				() => this.letGo(index + 1),
			);
		});
		bind({ name: "Regroup", key: Enum.KeyCode.G, button: hud.regroup }, () => {
			this.close();
			this.regroupRemote.FireServer(0);
		});
		bind({ name: "CancelOrder", button: hud.cancel }, () => this.close());
		bind({ name: "Go", key: Enum.KeyCode.C, button: hud.go }, () => {
			const plans = this.plans();
			const state = signalFor(plans.map((plan) => plan.state));
			if (state !== "none") this.signalRemote.FireServer(state === "some", plans.size());
		});
		this.wheel.onPick = (command) => this.choose(command);
		this.wheel.onCancel = () => this.close();
		this.wheel.onMode = (signal) => (this.signal = signal);
		// On a phone, tapping the street itself is quicker than aiming the centre dot.
		UserInputService.TouchTapInWorld.Connect((position, handled) => {
			if (!handled && this.asking !== undefined) this.pointAt(position);
		});
		RunService.RenderStepped.Connect(() => {
			if (this.wheel.isOpen()) this.showWheel();
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters = fighters;
		for (const slot of [1, 2]) {
			const recruit = this.recruit(slot);
			this.hud.setCrew(
				slot,
				recruit && {
					name: recruit.name,
					health: recruit.health,
					weapon: recruit.weapon,
					status: statusOf(recruit),
					problem: recruit.problem,
					selected: this.selected === slot,
					out: recruit.down || recruit.sittingOut,
				},
			);
			const marker = this.markers[slot - 1];
			const order = recruit?.order;
			if (order === undefined || recruit!.down || recruit!.sittingOut) marker.Parent = undefined;
			else placeMarker(marker, order.x, 0.2, order.z);
		}
		if (this.selected !== 0 && !this.canOrder(this.selected)) this.close();
		if (this.asking !== undefined) this.showAsking(this.asking);
		this.showPlans();
	}

	// ── The wheel ──────────────────────────────────────────────────────────

	private select(slot: number): void {
		const again = this.selected === slot && (this.wheel.isOpen() || this.asking !== undefined);
		if (this.selected !== 0) this.close();
		if (again) return;
		const recruit = this.recruit(slot);
		if (recruit?.down === true && !recruit.sittingOut) {
			// Somebody who is down needs help, not orders. The other one goes.
			const other = slot === 1 ? 2 : 1;
			if (!this.canOrder(other)) return;
			this.selected = other;
			this.finish({ kind: "rescue", ally: recruit.id });
			return;
		}
		if (!this.canOrder(slot)) return;
		this.selected = slot;
		this.signal = false;
		this.openedAt = os.clock();
		this.aimed = this.hud.isTouch() ? undefined : raised(this.target(this.combat.pointer()));
		this.wheel.open();
		this.hud.setWheel(true);
		// Whatever the hand does now belongs to the wheel, and not to the bat.
		this.combat.onConfirm = () => {
			if (!this.hud.isTouch() && !this.wheel.isOverModes()) this.wheel.release();
		};
		this.combat.onCancel = () => this.close();
	}

	/** Holding the key, pointing, and letting go is the quick way. */
	private letGo(slot: number): void {
		if (this.selected !== slot || !this.wheel.isOpen() || this.hud.isTouch()) return;
		if (os.clock() - this.openedAt >= HELD_SECONDS) this.wheel.release();
	}

	private close(): void {
		this.selected = 0;
		this.asking = undefined;
		this.wheel.close();
		this.decision.close();
		this.hud.setWheel(false);
		this.combat.onConfirm = undefined;
		this.combat.onCancel = undefined;
		this.preview.Parent = undefined;
		this.hud.setHint(undefined);
	}

	private choose(command: Command): void {
		const choices = this.choices();
		if (choices === undefined || whyNot(command, choices) !== undefined) return;
		const target = targetOf(command, choices, this.aim());
		if (target !== "ask") {
			this.finish(target);
			return;
		}
		this.wheel.close();
		this.hud.setWheel(false);
		this.asking = command;
		const since = os.clock();
		this.combat.onConfirm = () => {
			// The click that chose the order does not also point at something.
			if (os.clock() - since > SAME_CLICK_SECONDS) this.pointAt(this.combat.pointer());
		};
		this.combat.onCancel = () => this.close();
	}

	private pointAt(screen: Vector2): void {
		const choices = this.choices();
		if (this.asking === undefined || choices === undefined) return;
		const target = targetOf(this.asking, choices, raised(this.target(screen)));
		// Beside it: they get another try.
		if (target !== "ask") this.finish(target);
	}

	/** Everything is clear, except whether a case may be put down for it. */
	private finish(request: CommandRequest): void {
		const { selected, signal } = this;
		const recruit = this.recruit(selected);
		if (request.kind === "regroup") {
			// That part of the wheel says ALL, and means it.
			this.regroupRemote.FireServer(0);
			this.close();
			return;
		}
		const send = (drop: boolean) => {
			this.orderRemote.FireServer(selected, { ...request, signal: signal && canStage(request.kind), drop });
			this.close();
		};
		const hands = this.choices()?.hands ?? "nothing";
		if (recruit === undefined || !needsHands(request.kind, hands)) {
			send(false);
			return;
		}
		this.wheel.close();
		this.hud.setWheel(false);
		this.asking = undefined;
		// Until this is answered, nothing the hand does is an attack.
		this.combat.onConfirm = () => {};
		const about = this.nameOf(request);
		this.decision.ask(
			{
				question: "Set it down?",
				detail: `${recruit.name} has both hands full. ${COMMAND_NAMES[request.kind]} ${about} means leaving it here.`,
				yes: "Set it down",
				no: "Keep it",
			},
			(yes) => {
				if (yes) send(true);
				else this.close();
			},
		);
	}

	private showWheel(): void {
		const recruit = this.recruit(this.selected);
		const choices = this.choices();
		if (recruit === undefined || choices === undefined) return;
		const problems: Partial<Record<Command, string>> = {};
		for (const command of WHEEL) problems[command] = whyNot(command, choices);
		const lit = this.wheel.current();
		let [title, line] = ["Choose an order", "Let go in the middle to leave them to it"];
		this.preview.Parent = undefined;
		if (lit !== undefined) {
			const target = targetOf(lit, choices, this.aim());
			const problem = problems[lit];
			title = COMMAND_NAMES[lit];
			const sleepy = target !== "ask" && target.at !== undefined ? this.sleepyAt(target.at) : undefined;
			const means = sleepy !== undefined ? MEANS_SLEEP : this.meaning(lit, recruit, choices);
			line = problem ?? (target === "ask" ? `Next, point at ${PICK[lit]}` : means);
			if (problem === undefined && target !== "ask") {
				const name = this.nameOf(target);
				if (name !== "") title = `${title} · ${name}`;
				this.showTarget(target, name);
			}
		}
		const canWait = lit === undefined || canStage(lit);
		this.wheel.show({ name: recruit.name, problems, title, line, signal: this.signal && canWait, canWait });
	}

	private meaning(command: Command, recruit: FighterView, { hands }: Choices): string {
		if (needsHands(command, hands)) return "Hands full. You will be asked before it is set down";
		if (command === "collect" && recruit.pickup !== undefined)
			return "%.2f s to pick up. %s".format(recruit.pickup, MEANS.collect);
		return MEANS[command];
	}

	private showTarget(request: CommandRequest, name: string): void {
		const at = this.positionOf(request);
		if (at === undefined) return;
		const floor = math.max(0, request.at?.Y ?? 0);
		this.tag.Text = capitals(name);
		this.tag.Visible = name !== "";
		placeMarker(this.preview, at.x, floor + 0.25, at.z);
	}

	private showAsking(command: Command): void {
		const recruit = this.recruit(this.selected);
		const choices = this.choices();
		if (recruit === undefined || choices === undefined) return;
		const target = targetOf(command, choices, raised(this.target(this.combat.pointer())));
		const name = target !== "ask" ? this.nameOf(target) : "";
		this.preview.Parent = undefined;
		if (target !== "ask") this.showTarget(target, name);
		const what = target !== "ask" ? `${COMMAND_NAMES[command]} ${name}` : `point at ${PICK[command]}`;
		this.hud.setHint(`${recruit.name}: ${what}`);
	}

	// ── On signal ──────────────────────────────────────────────────────────

	private plans(): Array<{ readonly name: string; readonly state: PlanState }> {
		const out = new Array<{ readonly name: string; readonly state: PlanState }>();
		for (const slot of [1, 2]) {
			const recruit = this.recruit(slot);
			if (recruit?.plan === undefined || recruit.down) continue;
			out.push({ name: recruit.name, state: recruit.planState ?? "staging" });
		}
		return out;
	}

	/** Go says who it is for. It never quietly sends one half of a pair. */
	private showPlans(): void {
		const plans = this.plans();
		if (plans.size() === 0) {
			this.hud.setGo(undefined, false);
			return;
		}
		const ready = plans.filter((plan) => plan.state === "ready").map((plan) => plan.name);
		const state = signalFor(plans.map((plan) => plan.state));
		const names = ready.join(" + ");
		const text = state === "all" ? `Go · ${names}` : state === "some" ? `Go · ${names} only` : "Getting ready";
		this.hud.setGo(text, state === "all");
	}

	// ── What there is ──────────────────────────────────────────────────────

	private recruit(slot: number): FighterView | undefined {
		const wanted = slot === 0 ? 0 : commandSlots()[slot - 1];
		return this.fighters.find((each) => each.mine && each.slot === wanted);
	}

	private canOrder(slot: number): boolean {
		const recruit = this.recruit(slot);
		return recruit !== undefined && !recruit.down && !recruit.sittingOut;
	}

	private choices(): Choices | undefined {
		const recruit = this.recruit(this.selected);
		if (recruit === undefined) return undefined;
		// Defenders cannot carry their own loot off, so pointing at it means nothing to them.
		const raid = myRaid();
		const open = raid !== undefined && !isGuarding(raid.role) && raid.phase === "raid";
		const onJob = raid?.role === "job" || raid?.role === "takeover";
		const me = this.recruit(0);
		return {
			recruitId: recruit.id,
			hands: recruit.holding === "" ? "nothing" : recruit.holding === "person" ? "person" : "loot",
			loot: open ? raidLoot() : [],
			// On a job only somebody else can get the Boss back up.
			allies: alliesOf(this.fighters).map((ally) =>
				onJob && ally.id === me?.id ? { ...ally, down: me.down } : ally,
			),
			quiet: watchMood() === "quiet" ? this.onWatch() : undefined,
		};
	}

	/** Everybody who suspects nothing, and could do with some sleep. */
	private onWatch(): Array<Watched> {
		const out = new Array<Watched>();
		for (const { alert, name, root } of this.fighters) {
			if (alert !== "calm" || root === undefined) continue;
			out.push({ name, position: flat(root.Position), y: root.Position.Y - 3 });
		}
		return out;
	}

	/** A mouse has already pointed. A thumb cannot do two things, so there the middle of the screen counts. */
	private aim(): Raised | undefined {
		return this.aimed ?? raised(this.target(this.combat.pointer()));
	}

	private nameOf({ kind, ally, at, loot }: CommandRequest): string {
		const sleepy = kind === "hold" && at !== undefined ? this.sleepyAt(at) : undefined;
		if (sleepy !== undefined) return `${sleepy.name} to sleep`;
		if (kind === "collect") return raidLoot().find((each) => each.id === loot)?.title ?? "it";
		if (kind === "cover" || kind === "rescue") {
			const who = this.fighters.find((each) => each.id === ally);
			return who === undefined ? "them" : who.slot === 0 && who.mine ? "you" : who.name;
		}
		return "";
	}

	private sleepyAt(at: Vector3): Watched | undefined {
		const choices = this.choices();
		return choices !== undefined ? watchedAt(choices, flat(at)) : undefined;
	}

	private positionOf({ at, ally, loot }: CommandRequest): Point | undefined {
		if (at !== undefined) return flat(at);
		if (loot !== undefined) return raidLoot().find((each) => each.id === loot)?.position;
		const root = this.fighters.find((each) => each.id === ally)?.root;
		return root !== undefined ? flat(root.Position) : undefined;
	}

	private target(screen: Vector2): Vector3 {
		const me = this.recruit(0);
		const seen = lookAlong(screen, me?.model !== undefined ? [me.model] : []);
		// Pointing at a person means the person, not the spot on their jacket.
		for (const each of this.fighters) {
			if (each.model !== undefined && each.root !== undefined && seen.part?.IsDescendantOf(each.model)) {
				return each.root.Position;
			}
		}
		return seen.position;
	}
}
