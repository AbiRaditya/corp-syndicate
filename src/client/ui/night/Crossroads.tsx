/**
 * "Go home or go on?" The one screen the whole night is about. What is in the car on the left, what is on offer on the
 * right, and under both of them two buttons of the same size and the same color. Nothing here pushes either way.
 */

import React, { useState } from "@rbxts/react";
import { CityMap } from "client/ui/family/CityMap";
import { useDeskArea } from "client/ui/family/Page";
import { Icon, Rim, Tick } from "client/ui/family/enamel";
import { Amount, Button, inOrder, Placed, Text } from "client/ui/family/kit";
import { BRASS, ENAMEL, IVORY, PETROL, STRONG, useSizes } from "client/ui/family/theme";
import { Car, carWidth } from "client/ui/night/Car";
import { NightFrame } from "client/ui/night/Frame";
import { DANGER_SIGNS } from "client/ui/night/signs";
import { AnyIcon, cellOf, LANDMARK_GRID, SHEETS } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { Night, Offer } from "shared/night/night";
import { NightRequest } from "shared/night/requests";
import { haulOf, RIVALS } from "shared/night/rivals";
import { DANGERS, STOPS } from "shared/night/stops";
import { Landmark, LANDMARKS } from "shared/ui/city";
import { goodsText, wayOf } from "shared/ui/nightText";
import { Pin } from "shared/ui/pins";

interface Line {
	readonly icon: AnyIcon;
	readonly title: string;
}

/** One way to go on, whether it is a stop or the raid. */
interface Way {
	readonly id: string;
	readonly title: string;
	readonly place: Landmark;
	/** Which of two ways into the same place. */
	readonly where?: string;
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
		where: twice ? (index === 0 ? "The quieter way" : "The rougher way") : undefined,
		pays: goodsText(take),
		lines:
			dangers.size() > 0
				? dangers.map((id) => ({ icon: DANGER_SIGNS[id], title: DANGERS[id].title }))
				: [{ icon: "tick", title: "A quiet night" }],
		request: { kind: "stop", offer: index },
	};
}

function wayToRaid({ rival }: Night): Way {
	const { title, place, guards } = RIVALS[rival];
	return {
		id: "raid",
		title,
		place,
		pays: goodsText(haulOf(rival)),
		lines: [
			{ icon: "raid", title: "The last stop" },
			{ icon: "lookout", title: `${guards} on watch` },
		],
		request: { kind: "raid" },
	};
}

interface CardProps extends Placed {
	readonly way: Way;
	readonly picked: boolean;
	readonly onPress: () => void;
}

/** A place, what it pays and what is wrong with it tonight. */
function WayCard({ way, picked, onPress, order }: CardProps) {
	const { compact, body, heading } = useSizes();
	const { title, place, pays, where, lines } = way;
	const cell = cellOf(LANDMARKS.indexOf(place), LANDMARK_GRID);
	const art = compact ? 62 : 118;
	const edge = compact ? 10 : 18;
	const sign = compact ? 19 : 27;
	const left = edge + art + (compact ? 6 : 12);
	const ground = picked ? ENAMEL : PETROL;
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 1)}
			BackgroundColor3={ground}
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
			<Rim radius={compact ? 14 : 22} color={picked ? BRASS : IVORY} thick={picked ? 4 : 1.5} />
			{picked && <Tick key="Tick" size={compact ? 24 : 34} position={new UDim2(1, -14, 0, 12)} />}
			{SHEETS.landmarks !== "" && (
				<imagelabel
					key="Place"
					AnchorPoint={new Vector2(0, 0.5)}
					Position={new UDim2(0, edge - 4, 0.5, 0)}
					Size={UDim2.fromOffset(art, art)}
					BackgroundTransparency={1}
					Image={SHEETS.landmarks}
					ImageRectOffset={cell.offset}
					ImageRectSize={cell.size}
				/>
			)}
			<frame
				key="Words"
				AnchorPoint={new Vector2(0, 0.5)}
				Position={new UDim2(0, left, 0.5, 0)}
				Size={new UDim2(1, -left - edge, 0, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundTransparency={1}
			>
				<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, compact ? 2 : 5)} />
				{inOrder([
					<Text key="Title" text={title} face="heading" size={compact ? 16 : heading - 2} cut={true} />,
					<Amount key="Pays" text={pays} size={compact ? 18 : 27} tone="accent" />,
					where !== undefined && !compact && <Text key="Where" text={where} face="said" tone="faded" />,
					<frame
						key="Dangers"
						Size={UDim2.fromScale(1, 0)}
						AutomaticSize={Enum.AutomaticSize.Y}
						BackgroundTransparency={1}
					>
						<uilistlayout
							FillDirection={Enum.FillDirection.Horizontal}
							SortOrder={Enum.SortOrder.LayoutOrder}
							Padding={new UDim(0, compact ? 9 : 16)}
							Wraps={true}
						/>
						{lines.map(({ icon, title: name }, index) => (
							<frame
								key={name}
								LayoutOrder={index}
								Size={UDim2.fromOffset(0, sign + 2)}
								AutomaticSize={Enum.AutomaticSize.X}
								BackgroundTransparency={1}
							>
								<Icon name={icon} size={sign} behind={ground} />
								<textlabel
									key="Name"
									Position={UDim2.fromOffset(sign + (compact ? 4 : 7), 0)}
									Size={new UDim2(0, 0, 1, 0)}
									AutomaticSize={Enum.AutomaticSize.X}
									BackgroundTransparency={1}
									FontFace={STRONG}
									Text={name}
									TextColor3={IVORY}
									TextSize={compact ? body - 3 : body - 1}
								/>
							</frame>
						))}
					</frame>,
				])}
			</frame>
		</textbutton>
	);
}

/** The least room a card needs beside the city. */
const CARDS = 400;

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
	const area = useDeskArea();
	const between = compact ? 6 : gap;
	const foot = compact ? 62 : 92;
	const side = carWidth(compact);
	const room = area.tall - foot - between;
	// A phone has no room for the city as well. There it is seen on the way.
	const city = compact ? 0 : math.min(room, area.wide - side - between * 2 - CARDS);
	const left = side + between + (city > 0 ? city + between : 0);
	const tall = math.min(math.floor((room - between * (ways.size() - 1)) / ways.size()), compact ? 120 : 216);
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
			{city > 0 && (
				<frame
					key="City"
					Position={UDim2.fromOffset(side + between, 0)}
					Size={UDim2.fromOffset(city, room)}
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
				Position={UDim2.fromOffset(left, 0)}
				Size={new UDim2(1, -left, 0, room)}
				BackgroundTransparency={1}
			>
				<uilistlayout
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, between)}
				/>
				{ways.map((each, index) => (
					<frame key={each.id} LayoutOrder={index} Size={new UDim2(1, 0, 0, tall)} BackgroundTransparency={1}>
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
