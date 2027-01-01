/** What a job writes on a Boss's screen: the title, what to do now and where. */

import { Point } from "shared/carry/carryRules";
import { MOST_TEXT, PlayerAttribute } from "shared/tags";

function write(player: Player, name: PlayerAttribute, value: AttributeValue | undefined): void {
	if (player.GetAttribute(name) !== value) player.SetAttribute(name, value);
}

/** A place to go, and how high up it is. */
interface Mark {
	readonly at: Point;
	readonly label: string;
	readonly height?: number;
}

export function showTask(player: Player, text: string, goal?: Mark): void {
	write(player, PlayerAttribute.Task, text.sub(1, MOST_TEXT));
	write(player, PlayerAttribute.GoalX, goal?.at.x);
	write(player, PlayerAttribute.GoalZ, goal?.at.z);
	write(player, PlayerAttribute.GoalY, goal?.height);
	write(player, PlayerAttribute.GoalText, goal?.label);
}

export function showJob(
	player: Player,
	job: { readonly title: string; readonly site: number; readonly peaceful: boolean; readonly exit: Point },
): void {
	player.SetAttribute(PlayerAttribute.RaidRival, job.title);
	player.SetAttribute(PlayerAttribute.RaidSite, job.site);
	player.SetAttribute(PlayerAttribute.RaidPhase, "raid");
	player.SetAttribute(PlayerAttribute.Peaceful, job.peaceful);
	player.SetAttribute(PlayerAttribute.CarX, job.exit.x);
	player.SetAttribute(PlayerAttribute.CarZ, job.exit.z);
	// Last, because the screens start to look at the rest when it appears.
	player.SetAttribute(PlayerAttribute.RaidRole, "job");
}
