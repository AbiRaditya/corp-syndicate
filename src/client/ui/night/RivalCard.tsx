/** Whose block it is tonight: what they are known for, what is there to take, and where they are soft. */

import React from "@rbxts/react";
import { Divider, Icon, Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Beside, Heading, inOrder, Kicker, Quote, Scroll, Stack, Text } from "client/ui/family/kit";
import { Face } from "client/ui/family/portrait";
import { Pick } from "client/ui/family/Pick";
import { Row } from "client/ui/family/facts";
import { Sign } from "client/ui/family/Sign";
import { BRASS, useSizes } from "client/ui/family/theme";
import { TRICK_SIGNS } from "client/ui/night/signs";
import { crateCount, money } from "client/world";
import { bossOf, guardsOf } from "shared/night/bosses";
import { RivalRecords, rivalLock } from "shared/night/night";
import { haulOf, RIVAL_IDS, RivalId, RIVALS } from "shared/night/rivals";
import { TRICK_IDS, TRICKS } from "shared/night/tricks";

interface RivalCardProps {
	readonly rival: RivalId;
	readonly records: RivalRecords;
	readonly onPick: (rival: RivalId) => void;
}

export function RivalCard({ rival, records, onPick }: RivalCardProps) {
	const { compact, heading } = useSizes();
	const { title, boss, prizes, soft, text } = RIVALS[rival];
	const guards = guardsOf(rival, records);
	const haul = haulOf(rival);
	const record = records[rival];
	const lock = rivalLock(records, rival);
	// Somebody's very first night shows one rival, and only what they need to know about him.
	const first = RIVAL_IDS.every((id) => records[id] === undefined);
	const size = compact ? heading : heading + 4;
	const edge = compact ? 12 : 22;
	const top = plaqueHeight(size) + (compact ? 4 : 14);
	const facts = compact ? 50 : 96;
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(edge, compact ? 6 : 14)}
				Size={new UDim2(1, -edge * 2, 0, plaqueHeight(size))}
				BackgroundTransparency={1}
			>
				<Plaque text={title} size={size} />
			</frame>
			<frame
				key="Facts"
				Position={UDim2.fromOffset(edge, top + (compact ? 5 : 10))}
				Size={new UDim2(1, -edge * 2, 0, facts)}
				BackgroundTransparency={1}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
				/>
				{inOrder([
					<Sign key="Cash" icon="cash" text={money(haul.cash)} share={1 / 3} />,
					<Divider key="One" tall={0.8} />,
					<Sign key="Crates" icon="crate" text={crateCount(haul.crates)} share={1 / 3} />,
					<Divider key="Two" tall={0.8} />,
					<Sign key="Guards" icon="lookout" text={`${guards} guards`} share={1 / 3} />,
				])}
			</frame>
			<frame
				key="Rest"
				Position={UDim2.fromOffset(edge, top + facts + (compact ? 11 : 24))}
				Size={new UDim2(1, -edge - 8, 1, -top - facts - (compact ? 18 : 42))}
				BackgroundTransparency={1}
			>
				<Scroll keep={`rival ${rival}`} gap={compact ? 6 : 10}>
					{lock !== undefined && <Text text={`${lock}.`} face="strong" tone="bad" />}
					<Beside
						sideWidth={compact ? 84 : 138}
						side={
							<Face name={boss} look={0} person={bossOf(rival)} size={compact ? 80 : 132} rim={BRASS} />
						}
					>
						<Stack gap={compact ? 1 : 4}>
							<Heading text={boss} size={compact ? 17 : 26} tone="accent" />
							<Quote text={text} size={compact ? "small" : "body"} />
						</Stack>
					</Beside>
					{record !== undefined && (
						<Text
							face="strong"
							tone="accent"
							text={
								record.beaten > 0
									? `Beaten ${record.beaten} of ${record.tried} times`
									: `Tried ${record.tried} times, and ${boss} is still laughing`
							}
						/>
					)}
					{!first && <Kicker text="Or tonight" />}
					{!first &&
						RIVAL_IDS.filter((id) => id !== rival).map((id) => {
							const closed = rivalLock(records, id);
							return (
								<Pick
									key={id}
									title={RIVALS[id].title}
									note={closed ?? RIVALS[id].boss}
									slim={true}
									side={
										<Icon name={closed !== undefined ? "lock" : "raid"} size={compact ? 18 : 24} />
									}
									sideWidth={compact ? 20 : 30}
									onPress={() => onPick(id)}
								/>
							);
						})}
					<Stack gap={compact ? 4 : 6}>
						<Kicker text="Worth carrying out" />
						{prizes
							.filter((_, index) => index < 2)
							.map((prize) => (
								<Row
									key={prize.id}
									label={prize.title}
									value={prize.kind === "cash" ? money(prize.amount) : crateCount(prize.amount)}
								/>
							))}
					</Stack>
					{!first && (
						<Stack gap={compact ? 4 : 7}>
							<Kicker text="Would help" />
							{TRICK_IDS.filter((id) => soft[id] !== undefined).map((id) => (
								<frame key={id} Size={new UDim2(1, 0, 0, compact ? 24 : 32)} BackgroundTransparency={1}>
									<Icon name={TRICK_SIGNS[id]} size={compact ? 20 : 28} color={BRASS} />
									<frame
										Position={UDim2.fromOffset(compact ? 24 : 32, 0)}
										Size={new UDim2(1, compact ? -24 : -32, 1, 0)}
										BackgroundTransparency={1}
									>
										<Text text={TRICKS[id].title} face="strong" cut={true} />
									</frame>
								</frame>
							))}
						</Stack>
					)}
				</Scroll>
			</frame>
		</Panel>
	);
}
