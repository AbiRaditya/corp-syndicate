/** Server entry point: build Ironvale, then wire players to the services. */

import { CarryService } from "server/services/CarryService";
import { ChallengeService } from "server/services/ChallengeService";
import { CombatService } from "server/services/CombatService";
import { CampaignService } from "server/services/CampaignService";
import { bossId, CrewService } from "server/services/CrewService";
import { DistrictService } from "server/services/DistrictService";
import { DoorService } from "server/services/DoorService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { HandsService } from "server/services/HandsService";
import { noteProgress } from "server/services/InsightService";
import { JobService } from "server/services/JobService";
import { RaidService } from "server/services/RaidService";
import { RemoteGuard } from "server/services/RemoteGuard";
import { openSave } from "server/services/SaveService";
import { StageService } from "server/services/StageService";
import { StripService } from "server/services/StripService";
import { BOSS_GROUP, putInGroup, setupCollisionGroups } from "server/world/CrewModels";
import { buildWorld } from "server/world/WorldBuilder";
import { planProblem } from "shared/defense/layout";
import { parsePlan } from "shared/defense/plan";
import { giveControls, startSidestep } from "shared/sim/sidestep";
import { createRemotes, RaidRequest, RemoteName } from "shared/remotes";
import { AREA_INFO, Target } from "shared/world/campaign";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const STEP_SECONDS = 0.15;
/** Farther than any weapon reaches; anything past this is not a real aim point. */
const MAX_COORDINATE = 5000;

setupCollisionGroups();
const districts = new DistrictService();
const remotes = createRemotes();
buildWorld();
const fighters = new FighterService();
const carry = new CarryService(fighters);
const combat = new CombatService(fighters, carry, remotes.get(RemoteName.Fight)!);
const hands = new HandsService(fighters);
hands.offer((body) => carry.choreFor(body));
combat.onInterrupted = (id) => hands.interrupt(id);
const crew = new CrewService(fighters, carry, combat, hands);
const families = new FamilyService(fighters, crew, districts, remotes);
const stages = new StageService(fighters, carry, crew, families);
const raids = new RaidService(fighters, carry, crew, families, stages, remotes, hands, combat);
const jobs = new JobService({ fighters, carry, crew, families, stages, remotes }, hands);
const campaign = new CampaignService(fighters, carry, crew, families, stages, remotes, hands);
const guard = new RemoteGuard();
const challenges = new ChallengeService(families, raids, remotes);
const strip = new StripService(families, challenges, remotes, (userId) => guard.allow(userId, RemoteName.Card));
families.onChanged = (family) => {
	noteProgress(family);
	strip.refresh(family);
};
new DoorService(fighters, families, remotes, hands);
campaign.onDistrictWon = (family) => task.spawn(() => raids.list(family));

function onCharacter(family: Family, character: Model): void {
	character.WaitForChild("Humanoid");
	character.WaitForChild("HumanoidRootPart");
	character.WaitForChild("Head");
	const id = bossId(family.id);
	// Wait a frame: Roblox places the character itself right after this event.
	task.wait();
	if (family.gone) return;
	const known = fighters.get(id);
	const setup = {
		id,
		name: family.name,
		team: family.team,
		home: family.home,
		weapon: family.state.bossWeapon,
		owner: family.id,
		slot: 0,
		isPlayer: true,
	};
	const body = fighters.add(setup, character);
	if (body === undefined) return;
	putInGroup(character, BOSS_GROUP);
	if (known !== undefined) {
		// A respawn during a raid or a job goes back to that side's start.
		fighters.recover(id);
		fighters.place(id, body.returnTo);
		return;
	}
	if (jobs.welcomeBack(family)) return;
	families.arrive(family);
	jobs.resume(family);
	raids.resume(family);
}

function onJoin(player: Player): void {
	// Someone who left during a raid and came straight back waits for it to finish. A job waits for them instead.
	while (families.get(player.UserId) !== undefined) {
		const waiting = families.get(player.UserId)!;
		if (jobs.isWaitingFor(waiting)) {
			waiting.player = player;
			waiting.gone = false;
			follow(waiting);
			return;
		}
		task.wait(1);
		if (player.Parent === undefined) return;
	}
	const save = openSave(player);
	if (save === undefined) {
		// Never let anyone play on a family that will not be saved.
		if (player.Parent !== undefined)
			player.Kick("Your family couldn't be loaded. Nothing is lost. Please join again.");
		return;
	}
	// Opening the save came first, so nobody can start a raid on them now. One may already be under way.
	raids.waitForPeace(player);
	if (player.Parent === undefined) {
		save.close();
		return;
	}
	const family = families.found(player, districts.claim(), save);
	follow(family);
}

/** Keep up with a Boss's character, now and every time it comes back. */
function follow(family: Family): void {
	const { player } = family;
	player.CharacterAdded.Connect((character) => onCharacter(family, character));
	player.CharacterRemoving.Connect(() => {
		const body = fighters.get(bossId(player.UserId));
		if (body !== undefined) carry.forceDrop(body);
	});
	if (player.Character !== undefined) onCharacter(family, player.Character);
}

function onLeave(player: Player): void {
	guard.forget(player.UserId);
	const family = families.get(player.UserId);
	if (family === undefined || family.player !== player) return;
	family.gone = true;
	strip.remove(family);
	challenges.forget(family);
	const boss = fighters.get(bossId(player.UserId));
	if (boss !== undefined) carry.forceDrop(boss);
	fighters.remove(bossId(player.UserId));
	hands.forget(bossId(player.UserId));
	const waiting = jobs.bossLeft(family);
	campaign.bossLeft(family);
	task.spawn(() => raids.list(family));
	// Guards fight on for a Boss who quits, so leaving never saves the money.
	if (!raids.bossLeft(family) && !waiting) families.disband(family);
}

/** Run a request for the player's own family, once its Boss exists and if they are not flooding. */
function handle(name: RemoteName, run: (family: Family, boss: Body, ...payload: Array<unknown>) => void): void {
	remotes.get(name)!.OnServerEvent.Connect((player, ...payload) => {
		const family = families.get(player.UserId);
		const boss = fighters.get(bossId(player.UserId));
		if (family === undefined || family.gone || boss === undefined) return;
		if (guard.allow(player.UserId, name)) run(family, boss, ...payload);
	});
}

/** A real place in the world: right type, no NaN or infinity, not absurdly far. */
function readPoint(value: unknown): Vector3 | undefined {
	if (!typeIs(value, "Vector3")) return undefined;
	for (const part of [value.X, value.Y, value.Z]) {
		if (part !== part || math.abs(part) > MAX_COORDINATE) return undefined;
	}
	return value;
}

function tell(family: Family, message: string): void {
	if (!family.gone && message !== "") remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
}

function readRaidRequest(value: unknown): RaidRequest | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { target, crew: wanted, seal } = value as Record<string, unknown>;
	if (!typeIs(target, "number") || target !== target || !typeIs(seal, "string") || !typeIs(wanted, "table")) {
		return undefined;
	}
	const ids = new Array<number>();
	for (const id of wanted as Array<unknown>) if (typeIs(id, "number")) ids.push(id);
	return { target, crew: ids, seal };
}

/** Things that take the Boss out of the back room. The rest is up to the family itself. */
function undertake(family: Family, request: unknown): string | undefined {
	const ask = typeIs(request, "table") ? (request as Record<string, unknown>) : {};
	if (ask.kind === "job") return jobs.start(family, ask.job, ask.version);
	if (ask.kind === "practice") {
		const plan = parsePlan(ask.plan);
		if (plan === undefined) return undefined;
		return planProblem(plan) ?? raids.practice(family, plan);
	}
	if (ask.kind === "takeover" && typeIs(ask.area, "string") && AREA_INFO[ask.area as Target] !== undefined) {
		return campaign.start(family, ask.area as Target);
	}
	return families.manage(family, request);
}

handle(RemoteName.Strike, (_, boss, strike, aim) => {
	const point = readPoint(aim);
	if ((strike === "light" || strike === "heavy") && point !== undefined) {
		combat.strikeAt(boss.setup.id, strike, point);
	}
});
handle(RemoteName.Shoot, (_, boss, aim) => {
	const point = readPoint(aim);
	if (point !== undefined) combat.shoot(boss.setup.id, point);
});
handle(RemoteName.Draw, (_, boss) => combat.draw(boss.setup.id));
handle(RemoteName.Reload, (_, boss) => combat.reload(boss.setup.id));
handle(RemoteName.Order, (family, _, slot, at) => {
	const point = readPoint(at);
	if ((slot === 1 || slot === 2) && point !== undefined) {
		crew.order(raids.commanded(family, slot), { x: point.X, z: point.Z });
	}
});
handle(RemoteName.Regroup, (family, _, slot) => {
	for (const portrait of [1, 2] as const) {
		if (slot === 0 || slot === portrait) crew.recall(raids.commanded(family, portrait));
	}
});
handle(RemoteName.Loadout, (family, _, slot) => {
	if (!raids.canChangeWeapons(family) || family.activity === "job" || family.activity === "takeover") return;
	if (slot === 0 || slot === 1 || slot === 2 || slot === 3 || slot === 4) families.cycleWeapon(family, slot);
});
/** Yields while looking around. */
function sendBoard(family: Family): void {
	const board = raids.scout(family);
	if (!family.gone) remotes.get(RemoteName.RaidList)!.FireClient(family.player, board);
}
handle(RemoteName.RaidList, sendBoard);
handle(RemoteName.RaidStart, (family, _, request) => {
	const ask = readRaidRequest(request);
	if (ask === undefined) return;
	const refusal = raids.start(family, ask.target, ask.crew, ask.seal);
	if (refusal === undefined) return;
	tell(family, refusal);
	sendBoard(family);
});
handle(RemoteName.Entry, (family) => raids.switchEntry(family));
handle(RemoteName.Defend, (family) => raids.defend(family, true));
handle(RemoteName.Manage, (family, _, request) => {
	const refusal = undertake(family, request);
	if (refusal !== undefined) tell(family, refusal);
});
handle(RemoteName.Rescue, (family, _, answer) => {
	if (answer === "return" || answer === "leave" || answer === "forfeit") jobs.answer(family, answer);
});

handle(RemoteName.Challenge, (family, _, request) => {
	const ask = typeIs(request, "table") ? (request as Record<string, unknown>) : {};
	if (ask.kind === "invite" && typeIs(ask.id, "number") && ask.id === ask.id) {
		const refusal = challenges.invite(family, ask.id);
		if (refusal !== undefined) tell(family, refusal);
	} else if (ask.kind === "answer" && typeIs(ask.yes, "boolean")) challenges.answer(family, ask.yes);
	else if (ask.kind === "mute" && typeIs(ask.on, "boolean")) challenges.mute(family, ask.on);
});

/** Held buttons: letting go is always honoured, so a dropped message can never leave one stuck on. */
function handleHeld(name: RemoteName, set: (id: string, on: boolean) => void): void {
	remotes.get(name)!.OnServerEvent.Connect((player, on) => {
		if (!typeIs(on, "boolean")) return;
		if (guard.allow(player.UserId, name) || !on) set(bossId(player.UserId), on);
	});
}
handleHeld(RemoteName.Guard, (id, on) => combat.guard(id, on));
handleHeld(RemoteName.Sprint, (id, on) => fighters.setSprint(id, on));
handleHeld(RemoteName.Action, (id, on) => hands.press(id, on));

// Told outside the simulation, where messages may be sent.
startSidestep((player, way) => task.defer(() => combat.tellStep(bossId(player.UserId), way)));
Players.PlayerAdded.Connect(giveControls);
for (const player of Players.GetPlayers()) giveControls(player);

Players.PlayerAdded.Connect(onJoin);
Players.PlayerRemoving.Connect(onLeave);
for (const player of Players.GetPlayers()) task.spawn(onJoin, player);

let elapsed = 0;
RunService.Heartbeat.Connect((dt) => {
	elapsed += dt;
	if (elapsed < STEP_SECONDS) return;
	elapsed = 0;
	combat.step(fighters.all());
	crew.step();
	raids.step();
	jobs.step();
	campaign.step();
	challenges.step();
	hands.step();
	families.step();
});

print("[Ironvale] online");
