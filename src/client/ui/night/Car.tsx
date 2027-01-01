/** The car on the way: what is in it, what half of that is, who sits in it and how they are, and the tricks in the boot. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Icon, Panel, Plaque, plaqueHeight, Rim } from "client/ui/family/enamel";
import { Bar } from "client/ui/family/facts";
import { Amount, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { Face, picture } from "client/ui/family/portrait";
import { BRASS, DIM, ENAMEL, GAUGE, IVORY, NIGHT, useSizes } from "client/ui/family/theme";
import { TRICK_SIGNS } from "client/ui/night/signs";
import { money } from "client/world";
import { firstName } from "shared/family/familyText";
import { Night } from "shared/night/night";
import { MOST_TRICKS, TrickId } from "shared/night/tricks";
import { atRisk, goodsText, Shape, Standing, standings } from "shared/ui/nightText";

const Players = game.GetService("Players");

/** In words, because a color alone says nothing to some. */
const SHAPES: Record<Shape, string> = {
	fine: "Ready",
	hurt: "Hurt",
	out: "Out, but safe",
	lost: "Left behind",
};
/** The same in one word, under a face. */
const SHORT = { hurt: "Hurt", out: "Out, safe", lost: "Left" } as const;
const TONES = { fine: "faded", hurt: "bad", out: "accent", lost: "bad" } as const;

function Rider({ standing, order }: { readonly standing: Standing } & Placed) {
	const { state } = useDesk().view;
	const { compact, body, small } = useSizes();
	const { id, shape, health } = standing;
	const recruit = state.recruits.find((each) => each.id === id);
	const size = compact ? 42 : 60;
	const name = id === 0 ? "You" : recruit !== undefined ? firstName(recruit.name) : "Somebody";
	const gone = shape === "lost";
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, size)} BackgroundTransparency={1}>
			<Face
				name={name}
				look={recruit?.look ?? 1}
				person={recruit && picture(recruit)}
				player={id === 0 ? Players.LocalPlayer.UserId : undefined}
				size={size}
				grey={gone}
				rim={shape === "fine" ? IVORY : BRASS}
			/>
			<frame
				key="Words"
				Position={UDim2.fromOffset(size + (compact ? 8 : 14), 0)}
				Size={new UDim2(1, -size - 16, 1, 0)}
				BackgroundTransparency={1}
			>
				<textlabel
					key="Name"
					Size={new UDim2(1, 0, 0, body + 4)}
					Position={UDim2.fromOffset(0, compact ? 0 : 3)}
					BackgroundTransparency={1}
					FontFace={GAUGE}
					Text={shape === "fine" || shape === "hurt" ? `${name}  ${math.floor(health * 100 + 0.5)} HP` : name}
					TextColor3={IVORY}
					TextSize={compact ? body : body + 3}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				<frame
					key="Shape"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, 0, 1, compact ? 0 : -3)}
					Size={new UDim2(1, 0, 0, small + 4)}
					BackgroundTransparency={1}
				>
					<Text text={SHAPES[shape]} size={small + 1} face="strong" tone={TONES[shape]} cut={true} />
				</frame>
			</frame>
		</frame>
	);
}

/** A phone has room for all of them only side by side: a face, a name, and what there is to know. */
function Row({ night, order }: { readonly night: Night } & Placed) {
	const { state } = useDesk().view;
	const { body, small } = useSizes();
	const size = 46;
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, size + body + small + 3)} BackgroundTransparency={1}>
			{standings(night).map(({ id, shape, health }, index) => {
				const recruit = state.recruits.find((each) => each.id === id);
				const name = id === 0 ? "You" : recruit !== undefined ? firstName(recruit.name) : "Gone";
				const told = shape === "fine" ? `${math.floor(health * 100 + 0.5)} HP` : SHORT[shape];
				return (
					<frame
						key={`Rider${id}`}
						Position={UDim2.fromScale(index / 3, 0)}
						Size={UDim2.fromScale(1 / 3, 1)}
						BackgroundTransparency={1}
					>
						<frame
							key="Face"
							AnchorPoint={new Vector2(0.5, 0)}
							Position={UDim2.fromScale(0.5, 0)}
							Size={UDim2.fromOffset(size, size)}
							BackgroundTransparency={1}
						>
							<Face
								name={name}
								look={recruit?.look ?? 1}
								person={recruit && picture(recruit)}
								player={id === 0 ? Players.LocalPlayer.UserId : undefined}
								size={size}
								grey={shape === "lost"}
								rim={shape === "fine" ? IVORY : BRASS}
							/>
						</frame>
						<frame
							key="Words"
							Position={UDim2.fromOffset(0, size + 1)}
							Size={new UDim2(1, 0, 0, body + small + 2)}
							BackgroundTransparency={1}
						>
							<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} />
							<Text order={1} text={name} face="strong" size={body - 2} center={true} cut={true} />
							<Text
								order={2}
								text={told}
								face="strong"
								size="small"
								center={true}
								tone={TONES[shape]}
								cut={true}
							/>
						</frame>
					</frame>
				);
			})}
		</frame>
	);
}

/** Three places for three tricks. An empty one is as easy to see as a full one. */
export function Boot({ night, order }: { readonly night: Night } & Placed) {
	const { compact } = useSizes();
	const size = compact ? 34 : 50;
	const places = new Array<number>();
	for (let place = 0; place < MOST_TRICKS; place++) places.push(place);
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, size + 4)} BackgroundTransparency={1}>
			{places.map((place) => {
				const trick = night.tricks[place] as TrickId | undefined;
				return (
					<frame
						key={`Place${place}`}
						Position={UDim2.fromOffset(2 + place * (size + (compact ? 9 : 14)), 2)}
						Size={UDim2.fromOffset(size, size)}
						BackgroundColor3={trick !== undefined ? ENAMEL : NIGHT}
						BorderSizePixel={0}
					>
						<Rim color={trick !== undefined ? BRASS : DIM} thick={trick !== undefined ? 2 : 1} />
						{trick !== undefined && (
							<Icon
								name={TRICK_SIGNS[trick]}
								size={math.floor(size * 0.62)}
								color={BRASS}
								behind={ENAMEL}
								anchor={new Vector2(0.5, 0.5)}
								position={UDim2.fromScale(0.5, 0.5)}
							/>
						)}
					</frame>
				);
			})}
		</frame>
	);
}

/** As narrow as it can be and still be read at a glance. */
export function carWidth(compact: boolean): number {
	return compact ? 216 : 326;
}

/** One glance: this much, half of it at stake, and these people. */
export function Car({ night }: { readonly night: Night }) {
	const { compact, heading, pad } = useSizes();
	const { car } = night;
	const empty = car.cash === 0 && car.crates === 0;
	const edge = pad + (compact ? -2 : 4);
	const top = plaqueHeight(heading) + (compact ? 6 : 14);
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(0, compact ? 4 : 12)}
				Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
				BackgroundTransparency={1}
			>
				<Plaque text="In the car" size={heading} />
			</frame>
			<frame
				key="Rest"
				Position={UDim2.fromOffset(edge, top)}
				Size={new UDim2(1, -edge - 8, 1, -top - edge + 2)}
				BackgroundTransparency={1}
			>
				<Scroll keep="car" gap={compact ? 6 : 9}>
					<frame Size={new UDim2(1, 0, 0, compact ? 30 : 52)} BackgroundTransparency={1}>
						{(
							[
								["cash", money(car.cash), 0],
								["crate", `${car.crates}`, 0.62],
							] as const
						).map(([icon, text, at]) => (
							<frame
								key={icon}
								Position={UDim2.fromScale(at, 0)}
								Size={UDim2.fromScale(icon === "cash" ? 0.6 : 0.38, 1)}
								BackgroundTransparency={1}
							>
								<Icon name={icon} size={compact ? 28 : 46} color={BRASS} />
								<frame
									Position={UDim2.fromOffset(compact ? 34 : 56, compact ? 0 : 1)}
									Size={new UDim2(1, compact ? -33 : -56, 1, 0)}
									BackgroundTransparency={1}
								>
									<Amount text={text} size={compact ? 27 : 42} />
								</frame>
							</frame>
						))}
					</frame>
					{!empty && (
						<Stack gap={compact ? 3 : 6}>
							{/* The half that stays whatever happens, and the half that does not. */}
							<Bar share={0.5} more={0.5} height={compact ? 8 : 12} />
							<Text
								face="strong"
								size={compact ? "small" : "body"}
								text={`Caught: lose ${goodsText(atRisk(car), "nothing")}`}
							/>
						</Stack>
					)}
					{compact && <Row night={night} />}
					{!compact && standings(night).map((each) => <Rider key={`Rider${each.id}`} standing={each} />)}
					{(night.tricks.size() > 0 || !compact) && <Boot night={night} />}
				</Scroll>
			</frame>
		</Panel>
	);
}
