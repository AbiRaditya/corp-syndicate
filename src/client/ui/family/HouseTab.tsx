/** Naming the family and choosing its two colors. */

import React, { useState } from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { TabId, useDesk } from "client/ui/family/desk";
import { Rim } from "client/ui/family/enamel";
import { Button, Card, Columns, Kicker, Note, Placed } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Side, Split } from "client/ui/family/Split";
import { stripViews } from "client/ui/family/StripTab";
import { IVORY, HEADING, PETROL, useSizes } from "client/ui/family/theme";
import { firstName } from "shared/family/familyText";
import { House, HOUSE_COLORS, HOUSE_NAMES, houseColor } from "shared/family/house";
import { BLOCK_CAPTAIN_AT, ROOFTOP_SIGN_AT, SHOP_SIGN_AT } from "shared/family/reputation";
import { SLOTS_OF_LOOKS } from "shared/family/wardrobe/outfit";

function toColor([r, g, b]: readonly [number, number, number]): Color3 {
	return Color3.fromRGB(r, g, b);
}

/** The sign as it will look over the street. */
function Signboard({ house, order }: { readonly house: House } & Placed) {
	const { compact } = useSizes();
	const main = toColor(houseColor(house.main).color);
	const accent = toColor(houseColor(house.accent).color);
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, compact ? 76 : 150)}
			BackgroundColor3={accent.Lerp(PETROL, 0.74)}
			BorderSizePixel={0}
		>
			<Rim radius={10} double={true} />
			<frame
				key="Main"
				Position={UDim2.fromOffset(12, 9)}
				Size={new UDim2(1, -24, 0, 6)}
				BackgroundColor3={main}
				BorderSizePixel={0}
			/>
			<frame
				key="Accent"
				Position={UDim2.fromOffset(12, 16)}
				Size={new UDim2(1, -24, 0, 4)}
				BackgroundColor3={accent}
				BorderSizePixel={0}
			/>
			<textlabel
				key="Name"
				Position={UDim2.fromOffset(16, 26)}
				Size={new UDim2(1, -32, 1, -36)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={house.name}
				TextColor3={main}
				TextScaled={true}
			/>
		</frame>
	);
}

interface ColorsProps extends Placed {
	readonly title: string;
	readonly picked: string;
	readonly onPick: (id: string) => void;
}

function Colors({ title, picked, onPick, order }: ColorsProps) {
	const { tap, small } = useSizes();
	return (
		<Card order={order} gap={6}>
			<Kicker text={title} />
			<Columns count={5} gap={7}>
				{HOUSE_COLORS.map(({ id, title: name, color }) => (
					<textbutton
						key={id}
						Size={new UDim2(1, 0, 0, tap)}
						BackgroundColor3={toColor(color)}
						BorderSizePixel={0}
						FontFace={HEADING}
						Text={name}
						TextColor3={color[0] + color[1] + color[2] > 400 ? PETROL : IVORY}
						TextSize={small + 2}
						Event={{ Activated: () => onPick(id) }}
					>
						{id === picked && (
							<uistroke Color={IVORY} Thickness={3} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
						)}
					</textbutton>
				))}
			</Columns>
		</Card>
	);
}

/** The family's colors on whoever the Boss picks, in one of their looks. */
function Uniforms({ order }: Placed) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const people = view.state.recruits.filter((each) => each.fellAt === undefined);
	const [picked, setPicked] = useState<ReadonlyArray<number>>([]);
	const toggle = (id: number) =>
		setPicked(picked.includes(id) ? picked.filter((each) => each !== id) : [...picked, id]);
	return (
		<Card order={order} gap={6}>
			<Kicker text="Wear the family colors" />
			<Note text="Jackets in your main color, ties and hats in the second. Everything else stays theirs." />
			<Columns count={compact ? 3 : 4} gap={6}>
				{people.map(({ id, name }) => (
					<Button
						key={`Person${id}`}
						kind={picked.includes(id) ? "picked" : "plain"}
						text={firstName(name)}
						onPress={() => toggle(id)}
					/>
				))}
			</Columns>
			<Columns count={3} gap={6}>
				{SLOTS_OF_LOOKS.map(({ id, title }) => (
					<Button
						key={id}
						text={`For: ${title.lower()}`}
						sends={true}
						disabled={picked.size() === 0}
						onPress={() => send({ kind: "family colors", ids: picked, slot: id })}
					/>
				))}
			</Columns>
			{picked.size() === 0 && <Note text="Pick who, then which of their looks." />}
		</Card>
	);
}

export function HouseTab() {
	const { view, send, start } = useDesk();
	const { state } = view;
	const { compact } = useSizes();
	const [house, setHouse] = useState<House>(state.house ?? { name: HOUSE_NAMES[0], main: "gold", accent: "crimson" });
	const same = house.main === house.accent;
	const saved =
		state.house !== undefined &&
		state.house.name === house.name &&
		state.house.main === house.main &&
		state.house.accent === house.accent;
	return (
		<Page
			kicker="Paint it over the door"
			title={compact ? "Family name" : "What do they call you?"}
			views={stripViews(state)}
			view="house"
			onView={(id) => start(id as TabId)}
			why={same ? "Pick two different colors" : undefined}
			right={
				<Button
					kind="main"
					sends={true}
					width="text"
					text={saved ? "That's you" : `We are the ${house.name} family`}
					disabled={saved || same}
					onPress={() => send({ kind: "house", house })}
				/>
			}
		>
			<Split shares={[0.46, 0.54]}>
				<Side keep="names">
					<Signboard house={house} />
					<Choice
						count={compact ? 2 : 3}
						options={HOUSE_NAMES.map((name) => ({ id: name, title: name }))}
						picked={[house.name]}
						onPick={(name) => setHouse({ ...house, name })}
					/>
				</Side>
				<Side keep="colors">
					<Colors title="Main color" picked={house.main} onPick={(main) => setHouse({ ...house, main })} />
					<Colors
						title="Second color"
						picked={house.accent}
						onPick={(accent) => setHouse({ ...house, accent })}
					/>
					<Note
						text={`Your colors go on the pool hall today. The neighbors paint your name over the shop at ${SHOP_SIGN_AT} reputation, call you Block Captain at ${BLOCK_CAPTAIN_AT}, and put it on the roof at ${ROOFTOP_SIGN_AT}. You have ${state.reputation}.`}
					/>
					{state.house !== undefined && <Uniforms />}
				</Side>
			</Split>
		</Page>
	);
}
