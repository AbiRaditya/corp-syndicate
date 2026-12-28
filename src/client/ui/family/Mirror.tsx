/** The dressing room: one person in front of the mirror. Nothing is final until it is saved. */

import React, { useState } from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Likeness, Pair, Placed, Round, Scroll, Stack, Text } from "client/ui/family/kit";
import { DARK, FADED, GOLD, RAISED, useSizes } from "client/ui/family/theme";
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

type Drawer = "head" | "clothes" | "extras";
const DRAWERS: ReadonlyArray<{ readonly id: Drawer; readonly title: string }> = [
	{ id: "head", title: "Hair" },
	{ id: "clothes", title: "Clothes" },
	{ id: "extras", title: "Extras" },
];

/** Each kind of thing, with the color that goes with it. */
const SHELVES: Record<
	Drawer,
	ReadonlyArray<{ readonly title: string; readonly part?: OutfitPart; readonly color?: OutfitPart }>
> = {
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

interface ShelfProps extends Placed {
	readonly title: string;
	readonly part?: OutfitPart;
	readonly color?: OutfitPart;
	readonly outfit: Outfit;
	readonly width: number;
	readonly locked: ReadonlySet<OutfitPart>;
	readonly onChange: (outfit: Outfit) => void;
	readonly onLock: (parts: ReadonlyArray<OutfitPart>) => void;
}

function Shelf({ title, part, color, outfit, width, locked, onChange, onLock, order }: ShelfProps) {
	const { compact, small, tap } = useSizes();
	const parts = new Array<OutfitPart>();
	if (part !== undefined) parts.push(part);
	if (color !== undefined) parts.push(color);
	const isLocked = parts.every((each) => locked.has(each));
	const put = (which: OutfitPart, id: string) => onChange({ ...outfit, [which]: id });
	return (
		<Card order={order} gap={6}>
			<frame Size={new UDim2(1, 0, 0, tap - 8)} BackgroundTransparency={1}>
				<textlabel
					key="Title"
					Size={new UDim2(1, -90, 1, 0)}
					BackgroundTransparency={1}
					Font={Enum.Font.GothamBold}
					Text={title}
					TextColor3={Color3.fromRGB(255, 240, 214)}
					TextSize={small + 3}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				<textbutton
					key="Lock"
					AnchorPoint={new Vector2(1, 0)}
					Position={UDim2.fromScale(1, 0)}
					Size={new UDim2(0, 82, 1, 0)}
					BackgroundColor3={isLocked ? GOLD : RAISED}
					BorderSizePixel={0}
					Font={Enum.Font.GothamBold}
					Text={isLocked ? "Kept" : "Keep"}
					TextColor3={isLocked ? DARK : FADED}
					TextSize={small}
					Event={{ Activated: () => onLock(parts) }}
				>
					<Round radius={6} />
				</textbutton>
			</frame>
			{part !== undefined && (
				<Choice
					width={width}
					count={compact ? 3 : 4}
					options={CHOICES[part].map(({ id, title: name }) => ({ id, title: name }))}
					picked={[outfit[part]]}
					onPick={(id) => put(part, id)}
				/>
			)}
			{color !== undefined && (
				<Columns width={width} count={8} gap={5}>
					{(CHOICES[color] as ReadonlyArray<Swatch>).map((each) => (
						<textbutton
							key={each.id}
							Size={new UDim2(1, 0, 0, compact ? 28 : 34)}
							BackgroundColor3={Color3.fromRGB(...each.color)}
							BorderSizePixel={0}
							Text=""
							Event={{ Activated: () => put(color, each.id) }}
						>
							<Round radius={6} />
							{outfit[color] === each.id && (
								<uistroke
									Color={new Color3(1, 1, 1)}
									Thickness={3}
									ApplyStrokeMode={Enum.ApplyStrokeMode.Border}
								/>
							)}
						</textbutton>
					))}
				</Columns>
			)}
		</Card>
	);
}

export function Mirror({ recruit, onBack }: { readonly recruit: Recruit; readonly onBack: () => void }) {
	const { view, send } = useDesk();
	const { width, gap, pad, compact, body } = useSizes();
	const [slot, setSlot] = useState<Slot>("home");
	const [draft, setDraft] = useState<Outfit>(recruit.wardrobe.home);
	const [before, setBefore] = useState(false);
	const [drawer, setDrawer] = useState<Drawer>("head");
	const [locked, setLocked] = useState<ReadonlySet<OutfitPart>>(new Set<OutfitPart>());
	const [turn, setTurn] = useState(-18);
	const [close, setClose] = useState(true);
	const saved = recruit.wardrobe[slot];
	const changed = !sameOutfit(draft, saved);
	const name = firstName(recruit.name);
	const { house } = view.state;
	const half = math.floor((width - gap) / 2);
	const inner = half - pad * 2;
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
	const height = compact ? 172 : 380;
	return (
		<Scroll>
			<Button key="Back" text={`Back to ${name}`} width={compact ? 170 : 220} onPress={onBack} />
			<Columns width={width} count={2}>
				<Stack gap={6}>
					<frame
						Size={new UDim2(1, 0, 0, height)}
						BackgroundColor3={Color3.fromRGB(52, 46, 44)}
						BorderSizePixel={0}
					>
						<Round />
						<Likeness
							person={{ complexion: recruit.complexion, outfit: before ? saved : draft }}
							whole={true}
							turn={turn}
							zoom={close ? 2.1 : 1}
						/>
						<textlabel
							key="Which"
							Position={UDim2.fromOffset(10, 6)}
							Size={new UDim2(1, -20, 0, body + 6)}
							BackgroundTransparency={1}
							Font={Enum.Font.GothamBold}
							Text={before ? "As they are now" : changed ? "Trying it on" : name}
							TextColor3={before || changed ? GOLD : FADED}
							TextSize={body}
							TextXAlignment={Enum.TextXAlignment.Left}
						/>
					</frame>
					<Columns width={half} count={4} gap={6}>
						<Button text="Turn" onPress={() => setTurn((turn + 45) % 360)} />
						<Button text={close ? "Step back" : "Closer"} onPress={() => setClose(!close)} />
						<Button
							text={before ? "New look" : "Before"}
							disabled={!changed}
							onPress={() => setBefore(!before)}
						/>
						<Button
							text="Shuffle"
							onPress={() => setDraft(shuffleOutfit(draft, locked, new Rng(os.clock() * 1e5)))}
						/>
					</Columns>
					<Pair>
						<Button
							kind="primary"
							text="Save this look"
							disabled={!changed}
							onPress={() => {
								send({ kind: "look", id: recruit.id, slot, outfit: draft });
								setBefore(false);
							}}
						/>
						<Button kind="outline" text="Cancel" disabled={!changed} onPress={() => setDraft(saved)} />
					</Pair>
					<Card gap={6}>
						<Text text={SLOTS_OF_LOOKS.find((each) => each.id === slot)!.text} size="small" color={FADED} />
						<Choice
							width={inner}
							count={3}
							options={SLOTS_OF_LOOKS.map(({ id, title }) => ({ id, title }))}
							picked={[slot]}
							onPick={open}
						/>
						<Columns width={inner} count={2} gap={6}>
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
				</Stack>
				<Stack gap={6}>
					<Choice width={half} count={3} options={DRAWERS} picked={[drawer]} onPick={setDrawer} />
					{SHELVES[drawer].map(({ title, part, color }) => (
						<Shelf
							key={`${drawer}${title}`}
							title={title}
							part={part}
							color={color}
							outfit={draft}
							width={inner}
							locked={locked}
							onChange={(outfit) => {
								setDraft(outfit);
								setBefore(false);
							}}
							onLock={lock}
						/>
					))}
				</Stack>
			</Columns>
		</Scroll>
	);
}
