/** Server entry point: build Ironvale, then wire players to the services. */

import { CarryService } from "server/services/CarryService";
import { CinematicService } from "server/services/CinematicService";
import { CommunityService } from "server/services/CommunityService";
import { CoopService } from "server/services/CoopService";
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
import { HomeLifeService } from "server/services/HomeLifeService";
import { JobService } from "server/services/JobService";
import { NightService } from "server/services/NightService";
import { PropService } from "server/props/PropService";
import { RaidService } from "server/services/RaidService";
import { readAsk } from "shared/family/pool/view";
import { readToyAsk } from "shared/family/home/toyNews";
import { NIMBLE, RemoteGuard } from "server/services/RemoteGuard";
import { onSavingTrouble, openSave } from "server/services/SaveService";
import { ShopService } from "server/services/ShopService";
import { StageService } from "server/services/StageService";
import { VisitService } from "server/services/VisitService";
import { WatchService } from "server/services/WatchService";
import { endRivalry, startRivalry } from "shared/family/community/ties";
import { CommandRequest, isCommand } from "shared/crew/commands";
import { StripService } from "server/services/StripService";
import { BOSS_GROUP, putInGroup, setupCollisionGroups } from "server/world/CrewModels";
import { giveStandardBody } from "server/world/BossBody";
import { buildWorld } from "server/world/WorldBuilder";
import { parseNight } from "shared/night/requests";
import { planProblem } from "shared/defense/layout";
import { parsePlan } from "shared/defense/plan";
import { givePedals, startDriving } from "shared/sim/driving";
import { giveControls, startSidestep } from "shared/sim/sidestep";
import { startSwings } from "shared/sim/swing";
import { createRemotes, RaidRequest, RemoteName } from "shared/remotes";
import { ChapterService } from "server/campaign/ChapterService";
import { isTarget } from "shared/campaign/chapters";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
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
const props = new PropService(fighters, carry, combat, crew, remotes.get(RemoteName.Things)!);
const families = new FamilyService(fighters, crew, districts, remotes);
const stages = new StageService(fighters, carry, crew, families);
const raids = new RaidService(fighters, carry, crew, families, stages, remotes, hands, combat, props);
const guard = new RemoteGuard();
const cinematics = new CinematicService(remotes, guard);
// Before the jobs, so that hiding or a sleeping guard comes before whatever else is there.
const watches = new WatchService({ fighters, carry, crew, combat, hands });
const services = { fighters, carry, combat, crew, families, stages, remotes, cinematics, watches, props };
const jobs = new JobService(services, hands);
const nights = new NightService(services, jobs);
const chapters = new ChapterService(services, hands);
const campaign = new CampaignService(services, hands);
const coop = new CoopService(services, jobs, hands);
const community = new CommunityService(families, remotes);
const shop = new ShopService(families, remotes);
coop.onCleared = (both, id) => task.spawn(() => community.cleared(both, id));
const challenges = new ChallengeService(families, raids, community, remotes, {
	rivalry: (from, to) => {
		const now = Workspace.GetServerTimeNow();
		startRivalry(from.state, to.id, to.name, now);
		startRivalry(to.state, from.id, from.name, now);
		tell(from, `It's official: you and ${to.name} are rivals. May the better block win`);
		tell(to, `It's official: you and ${from.name} are rivals. May the better block win`);
	},
	"two cars": (from, to) => coop.start(from, to),
	alliance: (from, to) => community.welcome(from, to),
});
const visits = new VisitService(fighters, families, remotes, hands);
const strip = new StripService(families, challenges, visits, remotes, (userId) => guard.allow(userId, RemoteName.Card));
new DoorService(fighters, families, remotes, hands);
// After everything a job or the hall has for their hands.
props.offerTo(hands);
const home = new HomeLifeService(fighters, families, crew, remotes, districts, hands);
families.onChanged = (family) => {
	noteProgress(family);
	strip.refresh(family);
	home.refresh(family);
};
campaign.onDistrictWon = (family) => task.spawn(() => raids.list(family));

function onCharacter(family: Family, character: Model): void {
	character.WaitForChild("Humanoid");
	character.WaitForChild("HumanoidRootPart");
	character.WaitForChild("Head");
	const id = bossId(family.id);
	// Wait a frame: Roblox places the character itself right after this event.
	task.wait();
	if (family.gone) return;
	giveStandardBody(character);
	if (family.gone || character.Parent === undefined) return;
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
	strip.dressBoss(family);
	putInGroup(character, BOSS_GROUP);
	if (known !== undefined) {
		// A respawn during a raid or a job goes back to that side's start. On a night nobody is healed by it.
		fighters.recover(id, family.activity === "night" ? fighters.shapeOf(id)?.health : undefined);
		fighters.place(id, body.returnTo);
		return;
	}
	if (jobs.welcomeBack(family) || coop.welcomeBack(family)) return;
	families.arrive(family);
	task.spawn(() => community.open(family));
	task.spawn(() => shop.check(family));
	jobs.resume(family);
	nights.resume(family);
	raids.resume(family);
}

function onJoin(player: Player): void {
	// Someone who left during a raid and came straight back waits for it to finish. A job waits for them instead.
	while (families.get(player.UserId) !== undefined) {
		const waiting = families.get(player.UserId)!;
		if (jobs.isWaitingFor(waiting) || coop.isWaitingFor(waiting)) {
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
	save.onShutdown(() => nights.serverCloses(family));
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
	home.close(family);
	challenges.forget(family);
	visits.forget(family);
	community.forget(family);
	const boss = fighters.get(bossId(player.UserId));
	if (boss !== undefined) carry.forceDrop(boss);
	jobs.noteBoss(family);
	fighters.remove(bossId(player.UserId));
	hands.forget(bossId(player.UserId));
	const waiting = jobs.bossLeft(family) || coop.bossLeft(family);
	nights.bossLeft(family, waiting);
	campaign.bossLeft(family);
	chapters.bossLeft(family);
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

/** The shop, alliances and the Motor Show answer by themselves. Returns false when it was none of those. */
function serve(family: Family, ask: Record<string, unknown>): boolean {
	const { kind } = ask;
	if (kind === "buy") shop.buy(family, ask.offer);
	else if (kind === "party") shop.party(family);
	else if (kind === "found alliance") {
		if (typeIs(ask.name, "number")) community.foundAlliance(family, ask.name);
	} else if (kind === "leave alliance") community.leaveAlliance(family);
	else if (kind === "enter show") community.enterShow(family);
	else if (kind === "ballot") community.openBallot(family);
	else if (kind === "vote") {
		if (typeIs(ask.choice, "number")) community.vote(family, ask.choice);
	} else return false;
	return true;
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
	if (ask.kind === "takeover" && isTarget(ask.area)) return campaign.start(family, ask.area);
	if (ask.kind === "drill") return chapters.drill(family);
	if (ask.kind === "chapter" && isTarget(ask.area)) {
		const { again } = ask;
		if (again !== undefined && again !== "scout" && again !== "favor" && again !== "disrupt") return undefined;
		return chapters.start(family, ask.area, again);
	}
	if (serve(family, ask)) return undefined;
	if (ask.kind === "talk" && typeIs(ask.id, "number")) {
		home.talk(family, ask.id);
		return undefined;
	}
	if (ask.kind === "answer" && typeIs(ask.id, "number") && typeIs(ask.choice, "number")) {
		const { about } = ask;
		if (about === "praise") visits.answer(family, ask.choice);
		if (about === "concern" || about === "goal" || about === "quarrel" || about === "farewell")
			home.answer(family, ask.id, about, ask.choice);
		if (about === "pool" || about === "throw" || about === "hand") home.playAlong(family, about, ask.choice);
		return undefined;
	}
	return families.manage(family, request);
}

handle(RemoteName.Strike, (family, boss, strike, aim) => {
	const point = readPoint(aim);
	if ((strike === "light" || strike === "heavy") && point !== undefined) {
		combat.strikeAt(boss.setup.id, strike, point);
		home.struck(family, boss, strike);
	}
});
handle(RemoteName.Shoot, (_, boss, aim, at) => {
	const point = readPoint(aim);
	if (point !== undefined) combat.shoot(boss.setup.id, point, 0, typeIs(at, "string") ? at : undefined);
});
handle(RemoteName.Watch, (_, boss, aim) => {
	const point = readPoint(aim);
	if (point !== undefined && !props.toss(boss, point)) watches.toss(boss, point);
});
handle(RemoteName.Draw, (_, boss) => combat.draw(boss.setup.id));
handle(RemoteName.Reload, (_, boss) => combat.reload(boss.setup.id));
/** Only what an order can be made of. Whether it makes sense is looked up later. */
function readCommand(value: unknown): CommandRequest | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { kind, at, ally, loot, signal, drop } = value as Record<string, unknown>;
	if (!isCommand(kind)) return undefined;
	return {
		kind,
		at: at !== undefined ? readPoint(at) : undefined,
		ally: typeIs(ally, "string") ? ally : undefined,
		loot: typeIs(loot, "number") && loot === loot ? loot : undefined,
		signal: signal === true,
		drop: drop === true,
	};
}
handle(RemoteName.Order, (family, _, slot, value) => {
	const request = readCommand(value);
	if ((slot === 1 || slot === 2) && request !== undefined) crew.command(raids.commanded(family, slot), request);
});
handle(RemoteName.Signal, (family, _, alone, expected) => {
	const ids = ([1, 2] as const).map((portrait) => raids.commanded(family, portrait));
	crew.signal(ids, alone === true, expected === 2 ? 2 : 1);
});
handle(RemoteName.Regroup, (family, _, slot) => {
	for (const portrait of [1, 2] as const) {
		if (slot === 0 || slot === portrait) crew.recall(raids.commanded(family, portrait));
	}
});
handle(RemoteName.Loadout, (family, _, slot) => {
	const { activity } = family;
	if (!raids.canChangeWeapons(family) || activity === "job" || activity === "takeover" || activity === "night")
		return;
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
handle(RemoteName.Night, (family, _, request) => {
	const ask = parseNight(request);
	const refusal = ask !== undefined ? nights.ask(family, ask) : undefined;
	if (refusal !== undefined) tell(family, refusal);
});
handle(RemoteName.Rescue, (family, _, answer) => {
	if (answer === "return" || answer === "leave" || answer === "forfeit") jobs.answer(family, answer);
});

handle(RemoteName.Challenge, (family, _, request) => {
	const ask = typeIs(request, "table") ? (request as Record<string, unknown>) : {};
	const { id, about } = ask;
	if (ask.kind === "invite" && typeIs(id, "number") && id === id) {
		if (about !== "practice" && about !== "rivalry" && about !== "two cars" && about !== "alliance") return;
		const refusal = challenges.invite(family, id, about);
		if (refusal !== undefined) tell(family, refusal);
	} else if (ask.kind === "visit" && typeIs(id, "number") && id === id) {
		const refusal = visits.visit(family, id);
		if (refusal !== undefined) tell(family, refusal);
	} else if (ask.kind === "end rivalry" && typeIs(id, "number")) {
		// Either of them can end it, and then it is over for both.
		endRivalry(family.state, id);
		const other = families.get(id);
		if (other !== undefined) endRivalry(other.state, family.id);
		tell(family, "The rivalry is over. No hard feelings");
	} else if (ask.kind === "doors" && typeIs(ask.closed, "boolean") && typeIs(ask.garden, "boolean")) {
		family.state.social.closed = ask.closed ? true : undefined;
		family.state.social.garden = ask.garden ? true : undefined;
	} else if (ask.kind === "answer" && typeIs(ask.yes, "boolean")) challenges.answer(family, ask.yes);
	else if (ask.kind === "mute" && typeIs(ask.on, "boolean")) challenges.mute(family, ask.on);
});

handle(RemoteName.Pool, (family, _, payload) => {
	const ask = readAsk(payload);
	if (ask !== undefined) home.atTable(family, ask);
});

remotes.get(RemoteName.Toy)!.OnServerEvent.Connect((player, payload) => {
	const family = families.get(player.UserId);
	const boss = fighters.get(bossId(player.UserId));
	const ask = readToyAsk(payload);
	if (family === undefined || family.gone || boss === undefined || ask === undefined) return;
	if (guard.allow(player.UserId, RemoteName.Toy, os.clock(), NIMBLE)) home.atToy(family, boss, ask);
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
startSwings();
startDriving();
Players.PlayerAdded.Connect((player) => {
	giveControls(player);
	givePedals(player);
});
for (const player of Players.GetPlayers()) {
	giveControls(player);
	givePedals(player);
}

Players.PlayerAdded.Connect(onJoin);
Players.PlayerRemoving.Connect(onLeave);
for (const player of Players.GetPlayers()) task.spawn(onJoin, player);
onSavingTrouble((failing) => {
	const news = failing
		? "Roblox has trouble saving right now. Stay a little longer, or your latest progress may be lost"
		: "Saving works again";
	for (const family of families.all()) tell(family, news);
});

let elapsed = 0;
RunService.Heartbeat.Connect((dt) => {
	crew.step();
	elapsed += dt;
	if (elapsed < STEP_SECONDS) return;
	elapsed = 0;
	combat.step(fighters.all());
	raids.step();
	jobs.step();
	watches.step();
	props.step();
	coop.step();
	community.step();
	campaign.step();
	chapters.step();
	challenges.step();
	hands.step();
	families.step();
	home.step();
});

print("[Ironvale] online");
