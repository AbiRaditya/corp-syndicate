/**
 * "Go home or go on?" The one screen the whole night is about. What is in the car on the left, what is on offer on the
 * right, and under both of them two buttons of the same size and the same color. Nothing here pushes either way.
 */

import React, { useState } from "@rbxts/react";
import { CityMap } from "client/ui/family/CityMap";
import { Icon, Rim, Tick } from "client/ui/family/enamel";
import { Amount, Button, inOrder, Placed, Text } from "client/ui/family/kit";
import { BRASS, ENAMEL, IVORY, PETROL, useSizes } from "client/ui/family/theme";
import { Car } from "client/ui/night/Car";
import { NightFrame } from "client/ui/night/Frame";
import { DANGER_SIGNS } from "client/ui/night/signs";
import { AnyIcon, cellOf, LANDMARK_GRID, SHEETS } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { Night, Offer } from "shared/night/night";
import { NightRequest } from "shared/night/requests";
import { haulOf, RIVALS } from "shared/night/rivals";
import { DANGERS, STOPS } from "shared/night/stops";
import { Landmark, LANDMARKS, PLACES } from "shared/ui/city";
import { goodsText, wayOf } from "shared/ui/nightText";
import { Pin } from "shared/ui/pins";

interface Line {
	readonly icon: AnyIcon;
	readonly title: string;
	readonly text: string;
}

/** One way to go on, whether it is a stop or the raid. */
interface Way {
	readonly id: string;
	readonly title: string;
	readonly place: Landmark;
	readonly where: string;
	readonly pays: string;
	readonly lines: ReadonlyArray<Line>;
	readonly request: NightRequest;
}

function wayTo({ stop, dangers, take }: Offer, index: number, offers: ReadonlyArray<Offer>): Way {
	const { title, place } = STOPS[stop];
	// The same place twice: the calmer way in always comes first.
	const twice = offers.size() > 1 && offers.every((each) => each.stop === stop);
	return {
		id: `offer ${index}`,
		title,
		place,
		where: `${PLACES[place].name}${twice ? (index === 0 ? ", the quieter way" : ", the rougher way") : ""}`,
		pays: goodsText(take),
		lines:
			dangers.size() > 0
				? dangers.map((id) => ({ icon: DANGER_SIGNS[id], title: DANGERS[id].title, text: DANGERS[id].text }))
				: [{ icon: "tick", title: "A quiet night", text: "Nothing out of the ordinary" }],
		request: { kind: "stop", offer: index },
	};
}

function wayToRaid({ rival }: Night): Way {
	const { title, place, guards } = RIVALS[rival];
	return {
		id: "raid",
		title,
		place,
		where: PLACES[place].name,
		pays: goodsText(haulOf(rival)),
		lines: [
			{ icon: "raid", title: "The raid", text: "Tonight's last stop, whatever comes of it" },
			{ icon: "lookout", title: `${guards} on watch`, text: "No clock, as long as nobody hears you" },
		],
		request: { kind: "raid" },
	};
}

/** How tall a card is before its dangers begin, and how tall each of them is, on a large screen. */
const HEAD = 128;
const ROW = 48;

interface CardProps extends Placed {
	readonly way: Way;
	readonly picked: boolean;
	readonly onPress: () => void;
}

/** A place, what it pays and what is wrong with it tonight. */
function WayCard({ way, picked, onPress, order }: CardProps) {
	const { compact, heading, small, pad } = useSizes();
	const { title, place, pays, where, lines } = way;
	const cell = cellOf(LANDMARKS.indexOf(place), LANDMARK_GRID);
	const art = compact ? 0 : 96;
	const edge = compact ? pad - 2 : pad - 4;
	const sign = compact ? 18 : 26;
	const row = compact ? 24 : ROW;
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 1)}
			BackgroundColor3={picked ? ENAMEL : PETROL}
			BorderSizePixel={0}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("click");
					onPress();
				},
			}}
		>
			<Rim radius={compact ? 14 : 20} color={picked ? BRASS : IVORY} thick={picked ? 3 : 1.5} />
			{picked && <Tick key="Tick" size={compact ? 20 : 28} position={new UDim2(1, -12, 0, 8)} />}
			{art > 0 && SHEETS.landmarks !== "" && (
				<imagelabel
					key="Place"
					Position={UDim2.fromOffset(edge - 6, 4)}
					Size={UDim2.fromOffset(art, art)}
					BackgroundTransparency={1}
					Image={SHEETS.landmarks}
					ImageRectOffset={cell.offset}
					ImageRectSize={cell.size}
				/>
			)}
			<frame
				key="Name"
				Position={UDim2.fromOffset(edge + (art > 0 ? art : 0), compact ? 9 : 16)}
				Size={new UDim2(1, -edge * 2 - (art > 0 ? art : 0) - (compact ? 8 : 14), 0, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, compact ? 1 : 3)} />
				{inOrder([
					<Text key="Title" text={title} face="heading" size={compact ? 15 : heading - 1} />,
					<Text key="Where" text={where} size="small" tone="faded" />,
					<Amount key="Pays" text={pays} size={compact ? 16 : 23} tone="accent" />,
				])}
			</frame>
			<frame
				key="Dangers"
				Position={UDim2.fromOffset(edge, compact ? 82 : HEAD)}
				Size={new UDim2(1, -edge * 2, 0, lines.size() * row)}
				BackgroundTransparency={1}
			>
				{lines.map(({ icon, title: name, text }, index) => (
					<frame
						key={`Line${index}`}
						Position={UDim2.fromOffset(0, index * row)}
						Size={new UDim2(1, 0, 0, row)}
						BackgroundTransparency={1}
					>
						<Icon
							name={icon}
							size={sign}
							behind={picked ? ENAMEL : PETROL}
							anchor={new Vector2(0, 0.5)}
							position={UDim2.fromScale(0, 0.5)}
						/>
						<frame
							Position={new UDim2(0, sign + (compact ? 7 : 13), 0, compact ? 3 : 2)}
							Size={new UDim2(1, -sign - (compact ? 7 : 13), 1, 0)}
							BackgroundTransparency={1}
						>
							<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} />
							{inOrder([
								<Text
									key="Name"
									text={name}
									face="strong"
									size={compact ? "small" : "body"}
									cut={true}
								/>,
								!compact && <Text key="Text" text={text} size={small - 1} tone="faded" cut={true} />,
							])}
						</frame>
					</frame>
				))}
			</frame>
		</textbutton>
	);
}

interface CrossroadsProps {
	readonly night: Night;
	readonly onAsk: (request: NightRequest) => void;
}

export function Crossroads({ night, onAsk }: CrossroadsProps) {
	const { compact, gap } = useSizes();
	const begun = night.done.size() > 0;
	const ways = [...night.offers.map(wayTo), ...(begun ? [wayToRaid(night)] : [])];
	const [picked, pick] = useState(ways[0].id);
	const way = ways.find((each) => each.id === picked) ?? ways[0];
	const between = compact ? 6 : gap;
	const foot = compact ? 62 : 96;
	const side = compact ? 232 : 380;
	// As tall as the longest list needs, and the city has the rest.
	const most = ways.reduce((sum, each) => math.max(sum, each.lines.size()), 1);
	const cards = HEAD + most * ROW + 16;
	const pins = ways.map((each): Pin => ({ id: each.id, place: each.place, title: each.title }));
	if (!begun)
		pins.push({ id: "rival", place: RIVALS[night.rival].place, title: RIVALS[night.rival].title, locked: "Later" });
	const { car } = night;
	const empty = car.cash === 0 && car.crates === 0;
	return (
		<NightFrame title={begun ? "Go home or go on?" : "Where to first?"}>
			<frame key="Car" Size={new UDim2(0, side, 1, -foot - between)} BackgroundTransparency={1}>
				<Car night={night} />
			</frame>
			{!compact && (
				<frame
					key="City"
					Position={UDim2.fromOffset(side + between, 0)}
					Size={new UDim2(1, -side - between, 1, -foot - cards - between * 2)}
					BackgroundTransparency={1}
				>
					<CityMap
						pins={pins}
						picked={way.id}
						stops={wayOf(night, way.place)}
						onPick={(id) => ways.some((each) => each.id === id) && pick(id)}
					/>
				</frame>
			)}
			<frame
				key="Ways"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, side + between, 1, -foot - between)}
				Size={new UDim2(1, -side - between, compact ? 1 : 0, compact ? -foot - between : cards)}
				BackgroundTransparency={1}
			>
				{ways.map((each, index) => (
					<frame
						key={each.id}
						Position={new UDim2(index / ways.size(), index > 0 ? between / 2 : 0, 0, 0)}
						Size={new UDim2(1 / ways.size(), -between / 2, 1, 0)}
						BackgroundTransparency={1}
					>
						<WayCard way={each} picked={each === way} onPress={() => pick(each.id)} />
					</frame>
				))}
			</frame>
			{(
				[
					["Home", "Go home", empty ? "And leave it for another night" : `And keep ${goodsText(car)}`, 0],
					["On", "Go on", `${way.title}: ${way.pays}`, 0.5],
				] as const
			).map(([key, text, under, at]) => (
				<frame
					key={key}
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(at, at > 0 ? between / 2 : 0, 1, 0)}
					Size={new UDim2(0.5, -between / 2, 0, foot)}
					BackgroundTransparency={1}
				>
					<Button
						kind="main"
						sends={true}
						tall={foot}
						text={text}
						under={under}
						onPress={() => onAsk(at === 0 ? { kind: "home" } : way.request)}
					/>
				</frame>
			))}
		</NightFrame>
	);
}
