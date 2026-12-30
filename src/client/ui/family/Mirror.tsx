/** The dressing room: one person in front of the mirror. Nothing is final until it is saved. */

import { capitals } from "client/ui/letters";
import React, { useState } from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Heading, Kicker, Note, Outline, Placed, Round, Stack } from "client/ui/family/kit";
import { Page, View } from "client/ui/family/Page";
import { Backlight, Likeness } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { BRASS, CREAM, EDGE, FIGURES, INK, useSizes } from "client/ui/family/theme";
import { firstName } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { Swatch } from "shared/family/wardrobe/items";
import {
	CHOICES,
	clothFor,
	Outfit,
	OutfitPart,
	sameOutfit,
	shuffleOutfit,
	Slot,
	SLOTS_OF_LOOKS,
} from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

type Drawer = "head" | "clothes" | "extras" | "looks";
const DRAWERS: ReadonlyArray<{ readonly id: Drawer; readonly title: string }> = [
	{ id: "head", title: "Hair" },
	{ id: "clothes", title: "Clothes" },
	{ id: "extras", title: "Extras" },
	{ id: "looks", title: "Looks" },
];

interface Kind {
	readonly title: string;
	readonly part?: OutfitPart;
	readonly color?: OutfitPart;
}

/** Each kind of thing, with the color that goes with it. */
const SHELVES: Record<Exclude<Drawer, "looks">, ReadonlyArray<Kind>> = {
	head: [
		{ title: "Hair", part: "hair", color: "hairColor" },
		{ title: "Beard", part: "beard" },
	],
	clothes: [
		{ title: "Jacket", part: "jacket", color: "jacketColor" },
		{ title: "Shirt", color: "shirtColor" },
		{ title: "Trousers", color: "trousersColor" },
		{ title: "Shoes", part: "shoes", color: "shoesColor" },
	],
	extras: [
		{ title: "Hat", part: "hat", color: "hatColor" },
		{ title: "Glasses", part: "glasses" },
		{ title: "Neck", part: "neck", color: "neckColor" },
		{ title: "Wrist", part: "wrist" },
	],
};

/** A patch of cloth to tap. */
export function Cloth(props: { readonly color: Color3; readonly picked: boolean; readonly onPress: () => void }) {
	const { compact, tap } = useSizes();
	return (
		<textbutton
			Size={new UDim2(1, 0, 0, compact ? tap : tap)}
			BackgroundColor3={props.color}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: props.onPress }}
		>
			<Round />
			<Outline color={props.picked ? BRASS : EDGE} thickness={props.picked ? 4 : 1} />
		</textbutton>
	);
}

interface ShelfProps extends Placed, Kind {
	readonly outfit: Outfit;
	readonly locked: ReadonlySet<OutfitPart>;
	readonly onChange: (outfit: Outfit) => void;
	readonly onLock: (parts: ReadonlyArray<OutfitPart>) => void;
}

function Shelf({ title, part, color, outfit, locked, onChange, onLock, order }: ShelfProps) {
	const { compact } = useSizes();
	const parts = new Array<OutfitPart>();
	if (part !== undefined) parts.push(part);
	if (color !== undefined) parts.push(color);
	const kept = parts.every((each) => locked.has(each));
	const put = (which: OutfitPart, id: string) => onChange({ ...outfit, [which]: id });
	return (
		<Card order={order} gap={6}>
			<Columns count={2} shares={[0.7, 0.3]}>
				<Heading text={title} />
				<Button text={kept ? "Kept" : "Keep"} kind={kept ? "picked" : "plain"} onPress={() => onLock(parts)} />
			</Columns>
			{part !== undefined && (
				<Choice
					count={3}
					options={CHOICES[part].map(({ id, title: name }) => ({ id, title: name }))}
					picked={[outfit[part]]}
					onPick={(id) => put(part, id)}
				/>
			)}
			{color !== undefined && (
				<Columns count={compact ? 6 : 8} gap={7}>
					{(CHOICES[color] as ReadonlyArray<Swatch>).map((each) => (
						<Cloth
							key={each.id}
							color={Color3.fromRGB(...each.color)}
							picked={outfit[color] === each.id}
							onPress={() => put(color, each.id)}
						/>
					))}
				</Columns>
			)}
		</Card>
	);
}

interface MirrorProps {
	readonly recruit: Recruit;
	readonly page: {
		readonly kicker: string;
		readonly title: string;
		readonly views: ReadonlyArray<View>;
		readonly view: string;
		readonly onView: (id: string) => void;
	};
}

export function Mirror({ recruit, page }: MirrorProps) {
	const { view, send } = useDesk();
	const { compact, figure } = useSizes();
	const [slot, setSlot] = useState<Slot>("home");
	const [draft, setDraft] = useState<Outfit>(recruit.wardrobe.home);
	const [before, setBefore] = useState(false);
	const [drawer, setDrawer] = useState<Drawer>("head");
	const [locked, setLocked] = useState<ReadonlySet<OutfitPart>>(new Set<OutfitPart>());
	const [turn, setTurn] = useState(-18);
	const [near, setNear] = useState(true);
	const saved = recruit.wardrobe[slot];
	const changed = !sameOutfit(draft, saved);
	const name = firstName(recruit.name);
	const { house } = view.state;
	const open = (to: Slot) => {
		setSlot(to);
		setDraft(recruit.wardrobe[to]);
	};
	const lock = (parts: ReadonlyArray<OutfitPart>) => {
		const kept = new Set<OutfitPart>([...locked]);
		const all = parts.every((each) => kept.has(each));
		for (const part of parts) {
			if (all) kept.delete(part);
			else kept.add(part);
		}
		setLocked(kept);
	};
	const slotInfo = SLOTS_OF_LOOKS.find((each) => each.id === slot)!;
	return (
		<Page
			{...page}
			note={`Looks only. ${name} keeps the same gear, scores and post. Vests stay visible over any jacket.`}
			left={
				changed && [
					<Button key="Cancel" text="Cancel" width="text" onPress={() => setDraft(saved)} />,
					<Button
						key="Before"
						text={before ? "New look" : "Compare"}
						width="text"
						onPress={() => setBefore(!before)}
					/>,
				]
			}
			right={[
				!compact && (
					<Button
						key="Shuffle"
						text="Shuffle"
						width="text"
						onPress={() => setDraft(shuffleOutfit(draft, locked, new Rng(os.clock() * 1e5)))}
					/>
				),
				<Button
					key="Save"
					kind="main"
					sends={true}
					width="text"
					text={changed ? "Save this look" : "Nothing changed yet"}
					disabled={!changed}
					onPress={() => {
						send({ kind: "look", id: recruit.id, slot, outfit: draft });
						setBefore(false);
					}}
				/>,
			]}
		>
			<Split shares={compact ? [0.36, 0.64] : [0.42, 0.58]}>
				<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ClipsDescendants={true}>
					<Round />
					<Outline color={before || changed ? BRASS : EDGE} thickness={2} />
					<Backlight look={recruit.look} />
					<Likeness
						person={{
							complexion: recruit.complexion,
							outfit: before ? saved : draft,
							story: recruit.story,
						}}
						whole={true}
						turn={turn}
						zoom={near ? 2.1 : 1}
					/>
					<textlabel
						key="Which"
						Position={UDim2.fromOffset(8, 8)}
						Size={UDim2.fromOffset(0, figure + 8)}
						AutomaticSize={Enum.AutomaticSize.X}
						BackgroundColor3={INK}
						BorderSizePixel={0}
						FontFace={FIGURES}
						Text={capitals(before ? "As they are now" : changed ? "Trying it on" : slotInfo.title)}
						TextColor3={before || changed ? BRASS : CREAM}
						TextSize={figure}
						ZIndex={3}
					>
						<uipadding PaddingLeft={new UDim(0, 7)} PaddingRight={new UDim(0, 7)} />
					</textlabel>
					<frame
						key="Turns"
						AnchorPoint={new Vector2(0, 1)}
						Position={new UDim2(0, 8, 1, -8)}
						Size={new UDim2(1, -16, 0, 0)}
						AutomaticSize={Enum.AutomaticSize.Y}
						BackgroundTransparency={1}
						ZIndex={3}
					>
						<Columns count={2} gap={6}>
							<Button text="Turn" onPress={() => setTurn((turn + 45) % 360)} />
							<Button text={near ? "Step back" : "Closer"} onPress={() => setNear(!near)} />
						</Columns>
					</frame>
				</frame>
				<Side keep={`drawer ${drawer}`}>
					<Choice count={4} options={DRAWERS} picked={[drawer]} onPick={setDrawer} />
					{drawer === "looks" ? (
						<Card gap={8}>
							<Kicker text={`Now dressing for / ${slotInfo.title}`} />
							<Note text={slotInfo.text} />
							<Choice
								count={3}
								options={SLOTS_OF_LOOKS.map(({ id, title }) => ({ id, title }))}
								picked={[slot]}
								onPick={open}
							/>
							<Kicker text="Start from" />
							<Columns count={2} gap={6}>
								{SLOTS_OF_LOOKS.filter((each) => each.id !== slot).map(({ id, title }) => (
									<Button
										key={`Copy${id}`}
										text={`Copy ${title.lower()}`}
										onPress={() => setDraft(recruit.wardrobe[id])}
									/>
								))}
								<Button
									key="Original"
									text="First look"
									onPress={() => setDraft(recruit.wardrobe.original)}
								/>
								{house !== undefined && (
									<Button
										key="Colors"
										text="Family colors"
										onPress={() =>
											setDraft({
												...draft,
												jacketColor: clothFor(house.main),
												neckColor: clothFor(house.accent),
												hatColor: clothFor(house.accent),
											})
										}
									/>
								)}
							</Columns>
						</Card>
					) : (
						<Stack>
							{SHELVES[drawer].map(({ title, part, color }) => (
								<Shelf
									key={`${drawer}${title}`}
									title={title}
									part={part}
									color={color}
									outfit={draft}
									locked={locked}
									onChange={(outfit) => {
										setDraft(outfit);
										setBefore(false);
									}}
									onLock={lock}
								/>
							))}
						</Stack>
					)}
				</Side>
			</Split>
		</Page>
	);
}
