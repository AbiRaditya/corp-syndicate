/** The relay: one family is locked in. Their case can get out through a hatch, and then somebody has to come for them. */

import { BasinJob, CASE_NAMES } from "server/jobs/coop/basin";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildSwitch } from "server/world/JobProps";
import {
	across,
	Dock,
	DOCKS,
	EXIT,
	HATCH_Z,
	relayFence,
	relayGate,
	relayLever,
	SIGN,
	slideSpot,
	WATER,
} from "shared/jobs/basinLayout";
import { planRelay, Relay } from "shared/jobs/pairRules";
import { Block, Spot } from "shared/world/districtLayout";

const REACH = 7;
const SLIDE_SPEED = 22;

export class RelayJob extends BasinJob {
	private readonly relay = new Relay(planRelay(this.scene.rng));
	private gate!: Part;

	protected extra(): ReadonlyArray<Block> {
		return relayFence(this.relay.stuck);
	}

	protected furnish(): void {
		const { scene, level, relay } = this;
		const { stuck } = relay;
		this.gate = this.stand(relayGate(stuck));
		const lever = relayLever(stuck);
		buildSwitch("GATE", scene.place({ x: lever.x + 5, z: lever.z }), level);
		// A trough over the water, high on the side it starts from.
		const size = new Vector3(WATER * 2 + 6, 0.5, 4.4);
		const tilt = SIGN[stuck] === 1 ? 5 : -5;
		const at = new CFrame(scene.place({ x: 0, z: HATCH_Z }, 2.2)).mul(CFrame.Angles(0, 0, math.rad(tilt)));
		box("Slide", size, at, { color: Color3.fromRGB(150, 156, 164), material: Enum.Material.Metal }, level);
		for (const z of [-2.4, 2.4]) {
			box(
				"SlideRail",
				new Vector3(WATER * 2 + 6, 1, 0.4),
				at.mul(new CFrame(0, 0.6, z)),
				{ color: Color3.fromRGB(244, 190, 40) },
				level,
			);
		}
		// The stuck family's case goes to the hatch. Everything else goes to the cars.
		this.putHome((id) => (id === stuck ? slideSpot(stuck) : EXIT));
	}

	public begin(): void {
		const { scene, relay } = this;
		scene.sayTo(
			relay.stuck,
			"The dock foreman",
			"Your gate's shut and the lever's on the outside. There's a hatch over the water, one way only.",
		);
		scene.sayTo(
			across(relay.stuck),
			"The dock foreman",
			"Your gate's open. Theirs isn't. Their case can come to you by the hatch, and after that they'll need a hand.",
		);
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { relay, scene } = this;
		if (this.isCarrying(boss) || relay.gateOpen || !scene.near(here, relayLever(relay.stuck), REACH))
			return undefined;
		return { key: "gate", label: "Open their gate", seconds: 0.8, done: () => this.open() };
	}

	private open(): void {
		if (this.relay.gateOpen) return;
		this.relay.gateOpen = true;
		this.gate.Destroy();
		this.scene.say("The gate", "Creeeak. Nobody goes home alone tonight.");
	}

	public delivered(itemId: number): void {
		const id = this.caseOf(itemId);
		if (id === undefined) return;
		const { relay, scene } = this;
		if (id === relay.stuck && !relay.passed && !relay.gateOpen) {
			if (!relay.pass()) return;
			this.takeAway(id);
			this.slide();
			return;
		}
		relay.state[id] = "secured";
		this.takeAway(id);
		scene.say(
			`The ${id === "west" ? "red" : "teal"} car`,
			relay.secured() === 2 ? "Thunk. That's both." : "Thunk. One in the trunk.",
		);
	}

	private slide(): void {
		const { relay, scene } = this;
		const { stuck } = relay;
		const to = across(stuck);
		const [a, b] = [slideSpot(stuck), slideSpot(to)];
		const cart = this.buildCart(a, stuck);
		scene.sayTo(to, scene.families[stuck].name, "Coming through the hatch! It's yours now, run!");
		scene.send(cart, [new Vector3(a.x, 2.6, a.z), new Vector3(b.x, 0, b.z)], SLIDE_SPEED, {
			arrived: () => {
				cart.Destroy();
				relay.land();
				this.put(stuck, { x: b.x + SIGN[to] * 4, z: b.z }, EXIT);
			},
		});
	}

	public step(): void {
		const { relay, scene } = this;
		const item = this.items.get(relay.stuck);
		// With the gate open there is no need for the hatch any more.
		if (relay.gateOpen && !relay.passed && item !== undefined) scene.on.carry.aim(item, scene.world(EXIT));
	}

	public isSecured(): boolean {
		return this.relay.secured() === 2;
	}

	public task(dock: Dock): string {
		return this.relay.task(dock);
	}

	public goal(dock: Dock): Goal | undefined {
		const { relay } = this;
		const { stuck } = relay;
		if (dock === stuck && !relay.gateOpen) {
			const mine = this.whereIs(stuck);
			if (!relay.passed && mine !== undefined) return { at: mine, label: "Your case" };
			const { x0, x1, z0 } = relayGate(stuck);
			return { at: { x: (x0 + x1) / 2, z: z0 }, label: "Your gate" };
		}
		for (const id of DOCKS) {
			const at = this.whereIs(id);
			if (at !== undefined && (id !== stuck || relay.passed))
				return { at, label: CASE_NAMES[id].gsub("^the ", "")[0] };
		}
		if (dock !== stuck && !relay.gateOpen) return { at: relayLever(stuck), label: "Their gate" };
		return this.exit();
	}
}
