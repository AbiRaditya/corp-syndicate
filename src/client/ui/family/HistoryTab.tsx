/** The family album: the founders, what they keep, and what the neighbors sent. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { FirstFour, Gifts, Jewelry, newestFirst } from "client/ui/family/HistorySections";
import { Button, Card, Heading, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Side, Split } from "client/ui/family/Split";
import { localDate } from "client/ui/family/time";
import { holdsDistrict } from "shared/family/familyRules";
import { familyTitle } from "shared/family/house";

/** What people's own goals left in the hall. */
function Marks() {
	const { marks } = useDesk().view.state;
	return (
		<Card gap={4}>
			<Heading text="On the wall by the door" />
			{newestFirst(marks).map((mark, index) => (
				<Text
					key={`Mark${index}`}
					size="small"
					text={`${mark.text.sub(1, 1).upper()}${mark.text.sub(2)}. ${mark.name}, ${localDate(mark.at)}. ${mark.choice}.`}
				/>
			))}
		</Card>
	);
}

export function HistoryTab() {
	const { view, start } = useDesk();
	const { state } = view;
	return (
		<Page
			kicker={`${familyTitle(state)} / Album`}
			title="Album"
			views={familyViews(state)}
			view="history"
			onView={(id) => start(id as TabId)}
			right={holdsDistrict(state) && <Button text="Past raids" width="text" onPress={() => start("raid")} />}
		>
			<Split shares={[0.5, 0.5]}>
				<Side keep="album">
					<FirstFour />
					{state.marks.size() > 0 && <Marks />}
					<Gifts />
				</Side>
				<Side keep="jewelry">
					<Jewelry />
				</Side>
			</Split>
		</Page>
	);
}
