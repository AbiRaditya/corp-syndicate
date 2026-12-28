/** Server entry point: build Ironvale, then wire players to the services. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { bossId, crewId, CrewService } from "server/services/CrewService";
import { DistrictService } from "server/services/DistrictService";
import { Body, FighterService } from "server/services/FighterService";
import { PracticeService } from "server/services/PracticeService";
import { RemoteGuard } from "server/services/RemoteGuard";
import { BOSS_GROUP, putInGroup, setupCollisionGroups } from "server/world/CrewModels";
import { buildWorld } from "server/world/WorldBuilder";
import { nextWeapon, WeaponId } from "shared/combat/weapons";
import { createRemotes, RemoteName } from "shared/remotes";
import { PLACEMENTS } from "shared/world/worldMap";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const STEP_SECONDS = 0.15;
/** Farther than any weapon reaches; anything past this is not a real aim point. */
const MAX_COORDINATE = 5000;

const CREW: ReadonlyArray<{ name: string; weapon: WeaponId; jacket: Color3 }> = [
	{ name: "Frankie", weapon: "pistol", jacket: Color3.fromRGB(226, 214, 184) },
	{ name: "Lou", weapon: "shotgun", jacket: Color3.fromRGB(150, 104, 48) },
];

setupCollisionGroups();
const districts = new DistrictService(buildWorld());
const remotes = createRemotes();
const fighters = new FighterService();
const carry = new CarryService(fighters);
const combat = new CombatService(fighters, carry, remotes.get(RemoteName.Effect)!);
const crew = new CrewService(fighters, carry, combat);
const practice = new PracticeService(fighters, carry, crew);
const guard = new RemoteGuard();

function onCharacter(player: Player, character: Model, district: number): void {
	character.WaitForChild("Humanoid");
	character.WaitForChild("HumanoidRootPart");
	character.WaitForChild("Head");
	const id = bossId(player.UserId);
	const at = districts.spawnFrameOf(district);
	// Wait a frame: Roblox places the character itself right after this event.
	task.wait();
	character.PivotTo(at);
	const isNew = fighters.get(id) === undefined;
	const team = `family:${player.UserId}`;
	const setup = {
		id,
		name: player.DisplayName,
		team,
		district,
		weapon: "pistol" as WeaponId,
		owner: player.UserId,
		slot: 0,
		isPlayer: true,
	};
	if (fighters.add(setup, character) === undefined) return;
	putInGroup(character, BOSS_GROUP);
	fighters.recover(id);
	if (!isNew) return;
	CREW.forEach((member, index) => {
		const beside = at.mul(new CFrame(index === 0 ? 2.5 : -2.5, 0, 6)).Position;
		task.spawn(() =>
			crew.hire({
				id: crewId(player.UserId, index + 1),
				name: member.name,
				team,
				district,
				owner: player.UserId,
				slot: index + 1,
				weapon: member.weapon,
				jacket: member.jacket,
				at: { x: beside.X, z: beside.Z },
			}),
		);
	});
	practice.open(player, district);
}

function onJoin(player: Player): void {
	const district = districts.claim(player);
	if (district === undefined) {
		warn(`[Ironvale] no free district for ${player.Name}`);
		return;
	}
	print(`[Ironvale] ${player.Name} owns district ${district + 1}`);
	player.CharacterAdded.Connect((character) => onCharacter(player, character, district));
	player.CharacterRemoving.Connect(() => {
		const body = fighters.get(bossId(player.UserId));
		if (body !== undefined) carry.forceDrop(body);
	});
	if (player.Character !== undefined) onCharacter(player, player.Character, district);
}

/** Run a request for the player's own Boss, if they have one and are not flooding. */
function handle(name: RemoteName, run: (player: Player, boss: Body, ...payload: Array<unknown>) => void): void {
	remotes.get(name)!.OnServerEvent.Connect((player, ...payload) => {
		const boss = fighters.get(bossId(player.UserId));
		if (boss !== undefined && guard.allow(player.UserId, name)) run(player, boss, ...payload);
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

handle(RemoteName.Action, (_, boss) => carry.act(boss));
handle(RemoteName.Attack, (_, boss, aim) => {
	const point = readPoint(aim);
	if (point !== undefined) combat.attack(boss.setup.id, point);
});
handle(RemoteName.Shove, (_, boss) => combat.shove(boss.setup.id));
handle(RemoteName.Reload, (_, boss) => combat.reload(boss.setup.id));
handle(RemoteName.Order, (player, _, slot, at) => {
	const point = readPoint(at);
	if ((slot === 1 || slot === 2) && point !== undefined) {
		crew.order(player.UserId, slot, { x: point.X, z: point.Z });
	}
});
handle(RemoteName.Regroup, (player, _, slot) => {
	if (slot === 0 || slot === 1 || slot === 2) crew.regroup(player.UserId, slot);
});
handle(RemoteName.Loadout, (player, boss, slot) => {
	const id = slot === 0 ? boss.setup.id : slot === 1 || slot === 2 ? crewId(player.UserId, slot) : undefined;
	const body = id !== undefined ? fighters.get(id) : undefined;
	if (body !== undefined) fighters.setWeapon(body.setup.id, nextWeapon(body.fighter.weapon));
});

remotes.get(RemoteName.Sprint)!.OnServerEvent.Connect((player, wants) => {
	if (!typeIs(wants, "boolean")) return;
	// Letting go is always honoured, so a dropped message can never leave sprint stuck on.
	if (guard.allow(player.UserId, RemoteName.Sprint) || !wants) fighters.setSprint(bossId(player.UserId), wants);
});

Players.PlayerAdded.Connect(onJoin);
Players.PlayerRemoving.Connect((player) => {
	const id = bossId(player.UserId);
	const body = fighters.get(id);
	if (body !== undefined) {
		carry.forceDrop(body);
		for (const slot of [1, 2]) crew.dismiss(crewId(player.UserId, slot));
		practice.close(body.setup.district);
		fighters.remove(id);
	}
	districts.release(player);
	guard.forget(player.UserId);
});
for (const player of Players.GetPlayers()) task.spawn(onJoin, player);

let elapsed = 0;
RunService.Heartbeat.Connect((dt) => {
	elapsed += dt;
	if (elapsed < STEP_SECONDS) return;
	elapsed = 0;
	PLACEMENTS.forEach((_, district) => combat.step(fighters.inDistrict(district)));
	crew.step();
	practice.step();
});

print("[Ironvale] online: 6 districts ready");
