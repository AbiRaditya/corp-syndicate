/**
 * Something to fight until raids exist: two rivals guard each occupied
 * district. When they are both down, or all the loot is out, everyone
 * recovers and it starts again. Nothing here is saved or rewarded.
 */

import { CarryService } from "server/services/CarryService";
import { bossId, CrewService } from "server/services/CrewService";
import { FighterService } from "server/services/FighterService";
import { WeaponId } from "shared/combat/weapons";
import { ROUND_RESET_SECONDS } from "shared/config/balance";
import { ROUND_MESSAGE_ATTRIBUTE } from "shared/tags";
import { RIVAL_POSTS } from "shared/world/districtLayout";
import { PLACEMENTS, toWorld } from "shared/world/worldMap";

const RIVALS: ReadonlyArray<{ name: string; weapon: WeaponId }> = [
	{ name: "Vince", weapon: "pistol" },
	{ name: "Sal", weapon: "bat" },
];
const TEAL = Color3.fromRGB(38, 92, 92);

function rivalId(district: number, index: number): string {
	return `rival:${district}:${index}`;
}

export class PracticeService {
	private readonly rounds = new Map<number, { player: Player; resetAt: number | undefined }>();

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly crew: CrewService,
	) {}

	public open(player: Player, district: number): void {
		this.rounds.set(district, { player, resetAt: undefined });
		RIVALS.forEach((rival, index) => {
			const post = toWorld(PLACEMENTS[district], RIVAL_POSTS[index]);
			task.spawn(() =>
				this.crew.hire({
					id: rivalId(district, index),
					name: rival.name,
					team: `rivals:${district}`,
					district,
					owner: 0,
					slot: index + 1,
					weapon: rival.weapon,
					jacket: TEAL,
					at: post,
					post,
				}),
			);
		});
	}

	public close(district: number): void {
		this.rounds.delete(district);
		RIVALS.forEach((_, index) => this.crew.dismiss(rivalId(district, index)));
		this.carry.resetDistrict(district);
	}

	public step(): void {
		const now = os.clock();
		for (const [district, round] of this.rounds) {
			if (round.resetAt === undefined) {
				let downed = 0;
				RIVALS.forEach((_, index) => {
					if (this.fighters.get(rivalId(district, index))?.fighter.downSince !== undefined) downed++;
				});
				const beaten = downed === RIVALS.size();
				const emptied = this.carry.board.allDelivered(district);
				if (!beaten && !emptied) continue;
				round.resetAt = now + ROUND_RESET_SECONDS;
				const news = emptied ? "Everything is in the van" : "The rival crew is down";
				round.player.SetAttribute(ROUND_MESSAGE_ATTRIBUTE, `${news}. New round soon`);
			} else if (now >= round.resetAt) {
				round.resetAt = undefined;
				round.player.SetAttribute(ROUND_MESSAGE_ATTRIBUTE, undefined);
				this.reset(district, round.player);
			}
		}
	}

	private reset(district: number, player: Player): void {
		this.carry.resetDistrict(district);
		const boss = this.fighters.get(bossId(player.UserId));
		for (const body of this.fighters.inDistrict(district)) {
			const wasUp = body.fighter.downSince === undefined && !body.fighter.sittingOut;
			this.fighters.recover(body.setup.id);
			if (body.setup.isPlayer) continue;
			if (body.setup.owner === 0) {
				this.crew.resetPosition(body.setup.id, toWorld(PLACEMENTS[district], RIVAL_POSTS[body.setup.slot - 1]));
			} else if (!wasUp && boss !== undefined) {
				const beside = boss.root.CFrame.mul(new CFrame(0, 0, 5)).Position;
				this.crew.resetPosition(body.setup.id, { x: beside.X, z: beside.Z });
			}
		}
	}
}
