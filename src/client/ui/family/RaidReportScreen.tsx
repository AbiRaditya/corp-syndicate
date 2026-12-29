/** How a raid or a practice went, as soon as it is over or the Boss comes back. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { isFriendly, isPractice, RaidNews, RaidPages } from "client/ui/family/RaidPages";
import { useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { verdictOf } from "shared/raid/raidText";

function kickerOf(news: RaidNews): string {
	if (isPractice(news)) return "Practice / Copies only";
	if (news.role === "attacker") return `Raid report / ${news.defenderName}`;
	return `Raid report / ${news.offline ? "While you were away" : "You were home"}`;
}

export function RaidReportScreen({ news }: { readonly news: RaidNews }) {
	const { close, goTo } = useDesk();
	const { compact } = useSizes();
	const now = useNow(false);
	const practice = isPractice(news);
	const editable = practice ? !isFriendly(news) : news.role === "defender";
	const revenge = !practice && news.revengeUntil !== undefined && news.revengeUntil > now;
	const won = !practice && news.won;
	return (
		<Page
			kicker={kickerOf(news)}
			title={practice ? "Practice is over" : verdictOf(news).title}
			tag={
				practice || compact
					? undefined
					: { text: won ? (news.role === "defender" ? "Held" : "Won") : "Lost", tone: won ? "good" : "bad" }
			}
			noBack={true}
			right={[
				<Button key="Hall" text="Back to the pool hall" width="text" onPress={close} />,
				revenge && (
					<Button key="Revenge" kind="main" text="Take revenge" width="text" onPress={() => goTo("raid")} />
				),
				editable && !revenge && (
					<Button
						key="Edit"
						kind="main"
						text="Review defenses"
						width="text"
						onPress={() => goTo("defense")}
					/>
				),
			]}
		>
			<RaidPages news={news} />
		</Page>
	);
}
