/** Naming the family and choosing its two colors. */

import React, { useState } from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Round, Scroll, Stack, Text } from "client/ui/family/kit";
import { FADED, useSizes, WARNING } from "client/ui/family/theme";
import { House, HOUSE_COLORS, HOUSE_NAMES, houseColor } from "shared/family/house";
import { firstName } from "shared/family/familyText";
import { SLOTS_OF_LOOKS } from "shared/family/wardrobe/outfit";
import { BLOCK_CAPTAIN_AT, ROOFTOP_SIGN_AT, SHOP_SIGN_AT } from "shared/family/reputation";

function toColor([r, g, b]: readonly [number, number, number]): Color3 {
	return Color3.fromRGB(r, g, b);
}

/** The sign as it will look over the street. */
function Preview({ house, order }: { readonly house: House } & Placed) {
	const main = toColor(houseColor(house.main).color);
	const accent = toColor(houseColor(house.accent).color);
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, 86)}
			BackgroundColor3={accent.Lerp(Color3.fromRGB(20, 18, 20), 0.72)}
			BorderSizePixel={0}
		>
			<Round />
			<frame key="Main" Size={new UDim2(1, 0, 0, 7)} BackgroundColor3={main} BorderSizePixel={0} />
			<frame
				key="Accent"
				Position={UDim2.fromOffset(0, 7)}
				Size={new UDim2(1, 0, 0, 5)}
				BackgroundColor3={accent}
				BorderSizePixel={0}
			/>
			<textlabel
				key="Name"
				Position={UDim2.fromOffset(12, 16)}
				Size={new UDim2(1, -24, 1, -22)}
				BackgroundTransparency={1}
				Font={Enum.Font.GothamBlack}
				Text={house.name.upper()}
				TextColor3={main}
				TextScaled={true}
			/>
		</frame>
	);
}

function ColorRow({
	title,
	picked,
	width,
	onPick,
	order,
}: {
	readonly title: string;
	readonly picked: string;
	readonly width: number;
	readonly onPick: (id: string) => void;
} & Placed) {
	const { small } = useSizes();
	return (
		<Card order={order} gap={6}>
			<Text text={title} />
			<Columns width={width} count={5} gap={6}>
				{HOUSE_COLORS.map(({ id, title: name, color }) => (
					<textbutton
						key={id}
						Size={new UDim2(1, 0, 0, small * 2 + 14)}
						BackgroundColor3={toColor(color)}
						BorderSizePixel={0}
						Font={Enum.Font.GothamBold}
						Text={name}
						TextColor3={
							color[0] + color[1] + color[2] > 400
								? Color3.fromRGB(28, 26, 28)
								: Color3.fromRGB(255, 240, 214)
						}
						TextSize={small}
						Event={{ Activated: () => onPick(id) }}
					>
						<Round radius={6} />
						{id === picked && (
							<uistroke
								Color={new Color3(1, 1, 1)}
								Thickness={3}
								ApplyStrokeMode={Enum.ApplyStrokeMode.Border}
							/>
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
	const { width } = useSizes();
	const people = view.state.recruits.filter((each) => each.fellAt === undefined);
	const [picked, setPicked] = useState<ReadonlyArray<number>>([]);
	const toggle = (id: number) =>
		setPicked(picked.includes(id) ? picked.filter((each) => each !== id) : [...picked, id]);
	return (
		<Card order={order} gap={6}>
			<Text text="Wear the family colors" />
			<Text
				size="small"
				light={true}
				color={FADED}
				text="Jackets in your main color, ties and hats in the second. Everything else stays theirs, and only the look you choose changes."
			/>
			<Columns width={width - 24} count={4} gap={6}>
				{people.map(({ id, name }) => (
					<Button
						key={`Person${id}`}
						kind={picked.includes(id) ? "gold" : "outline"}
						text={firstName(name)}
						onPress={() => toggle(id)}
					/>
				))}
			</Columns>
			<Columns width={width - 24} count={3} gap={6}>
				{SLOTS_OF_LOOKS.map(({ id, title }) => (
					<Button
						key={id}
						text={`For: ${title.lower()}`}
						disabled={picked.size() === 0}
						onPress={() => send({ kind: "family colors", ids: picked, slot: id })}
					/>
				))}
			</Columns>
		</Card>
	);
}

export function HouseTab() {
	const { view, send, goTo } = useDesk();
	const { state } = view;
	const { width, gap, pad, compact } = useSizes();
	const [house, setHouse] = useState<House>(state.house ?? { name: HOUSE_NAMES[0], main: "gold", accent: "crimson" });
	const same = house.main === house.accent;
	const saved =
		state.house !== undefined &&
		state.house.name === house.name &&
		state.house.main === house.main &&
		state.house.accent === house.accent;
	const half = math.floor((width - gap) / 2);
	return (
		<Scroll>
			<Button key="Back" text="Back to the family" width={compact ? 170 : 220} onPress={() => goTo("family")} />
			<Columns width={width} count={2}>
				<Card gap={6}>
					<Text text="What do they call you?" />
					<Choice
						width={half - pad * 2}
						count={compact ? 3 : 4}
						options={HOUSE_NAMES.map((name) => ({ id: name, title: name }))}
						picked={[house.name]}
						onPick={(name) => setHouse({ ...house, name })}
					/>
				</Card>
				<Stack gap={gap}>
					<Preview house={house} />
					<Button
						kind="primary"
						text={saved ? "That's you" : `We are the ${house.name} family`}
						disabled={saved || same}
						onPress={() => send({ kind: "house", house })}
					/>
					{same && <Text size="small" color={WARNING} text="Pick two different colors" />}
					<ColorRow
						title="Main color"
						width={half - pad * 2}
						picked={house.main}
						onPick={(main) => setHouse({ ...house, main })}
					/>
					<ColorRow
						title="Second color"
						width={half - pad * 2}
						picked={house.accent}
						onPick={(accent) => setHouse({ ...house, accent })}
					/>
					<Text
						size="small"
						light={true}
						color={FADED}
						text={`Your colors go on the pool hall today. The neighbors paint your name over the shop at ${SHOP_SIGN_AT} reputation, call you Block Captain at ${BLOCK_CAPTAIN_AT}, and put it on the roof at ${ROOFTOP_SIGN_AT}. You have ${state.reputation}.`}
					/>
				</Stack>
			</Columns>
			{state.house !== undefined ? <Uniforms /> : <frame Size={UDim2.fromOffset(0, 0)} />}
		</Scroll>
	);
}
