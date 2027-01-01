/**
 * The dressing room: one person on the stage, one kind of clothing at a time, and every cut of it already worn in a
 * round window. Trying on is free, and nothing is final until it is worn.
 */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Fins } from "client/ui/family/enamel";
import { FilePage, FileProps } from "client/ui/family/File";
import { Rail, Roll, View } from "client/ui/family/Garments";
import { Button, Columns, Kicker, Note, Scroll, Stack } from "client/ui/family/kit";
import { Stage } from "client/ui/family/portrait";
import { HEADING, IGNITION, IVORY, SAID, useSizes } from "client/ui/family/theme";
import { capitals } from "client/ui/letters";
import { playTune } from "client/ui/tunes";
import { rankOf } from "shared/family/familyRules";
import { firstName } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { Swatch } from "shared/family/wardrobe/items";
import {
	CHOICES,
	clothFor,
	levelFor,
	Outfit,
	OutfitPart,
	sameOutfit,
	shuffleOutfit,
	Slot,
	SLOTS_OF_LOOKS,
} from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

/** One kind of clothing, and what can be changed about it. The first part is the one it is named after. */
interface Line {
	readonly title: string;
	readonly parts: ReadonlyArray<OutfitPart>;
	readonly view: View;
}
const HEAD: View = { whole: false, zoom: 0.94 };
const CHEST: View = { whole: true, zoom: 2.2, high: 3.05 };
const LEGS: View = { whole: true, zoom: 2, high: 1.5 };
const FEET: View = { whole: true, zoom: 3.4, high: 0.5 };
const LINES: ReadonlyArray<Line> = [
	{ title: "Hair", parts: ["hair", "hairColor"], view: HEAD },
	{ title: "Beard", parts: ["beard"], view: HEAD },
	{ title: "Jacket", parts: ["jacket", "jacketColor", "pattern"], view: CHEST },
	{ title: "Shirt", parts: ["shirtColor"], view: CHEST },
	{ title: "Trousers", parts: ["legs", "trousersColor"], view: LEGS },
	{ title: "Shoes", parts: ["shoes", "shoesColor"], view: FEET },
	{ title: "Hat", parts: ["hat", "hatColor", "bandColor"], view: HEAD },
	{ title: "Neck", parts: ["neck", "neckColor"], view: CHEST },
	{ title: "Glasses", parts: ["glasses"], view: HEAD },
	{ title: "Trimmings", parts: ["lapel", "hands", "ears", "wrist"], view: CHEST },
];
/** What a color or a smaller choice is called. */
const NAMES: Partial<Record<OutfitPart, string>> = {
	hairColor: "Color",
	jacketColor: "Cloth",
	pattern: "Pattern",
	shirtColor: "Cloth",
	trousersColor: "Cloth",
	shoesColor: "Leather",
	hatColor: "Felt",
	bandColor: "Band",
	neckColor: "Silk",
	lapel: "Lapel",
	hands: "Hands",
	ears: "Ears",
	wrist: "Wrist",
};
const WHERE: Record<Slot, string> = { home: "At home", field: "At work", strip: "Going out" };
/** Whole looks to begin from, behind the last kind of clothing. */
const COPY = "Start from";
const CLOSER = 2.1;

function isColor(part: OutfitPart): boolean {
	return (CHOICES[part][0] as Partial<Swatch>).color !== undefined;
}

function colorOf(part: OutfitPart, id: string): Color3 {
	const found = CHOICES[part].find((each) => each.id === id) as Swatch;
	return Color3.fromRGB(...found.color);
}

function titleOf(part: OutfitPart, id: string): string {
	return CHOICES[part].find((each) => each.id === id)?.title ?? id;
}

/** Where it is worn: three words, and a line under the one being dressed for. */
function Occasions({ slot, onPick }: { readonly slot: Slot; readonly onPick: (slot: Slot) => void }) {
	const { compact, body, tap } = useSizes();
	return (
		<frame Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1}>
			{SLOTS_OF_LOOKS.map(({ id }, index) => (
				<textbutton
					key={id}
					Position={UDim2.fromScale(index / 3, 0)}
					Size={UDim2.fromScale(1 / 3, 1)}
					BackgroundTransparency={1}
					AutoButtonColor={false}
					FontFace={SAID}
					Text={WHERE[id]}
					TextColor3={IVORY}
					TextTransparency={id === slot ? 0 : 0.25}
					TextSize={compact ? body - 1 : body + 2}
					Event={{
						Activated: () => {
							playTune("click");
							onPick(id);
						},
					}}
				>
					{id === slot && (
						<frame
							key="Here"
							AnchorPoint={new Vector2(0.5, 1)}
							Position={new UDim2(0.5, 0, 1, compact ? -5 : -3)}
							Size={new UDim2(0.7, 0, 0, 4)}
							BackgroundColor3={IGNITION}
							BorderSizePixel={0}
						>
							<uicorner CornerRadius={new UDim(0.5, 0)} />
						</frame>
					)}
				</textbutton>
			))}
		</frame>
	);
}

interface StepperProps {
	readonly title: string;
	/** All of them are on show. */
	readonly listing: boolean;
	readonly onStep: (way: 1 | -1) => void;
	readonly onList: () => void;
}

/** One kind of clothing further, or all of them at once behind its name. */
function Stepper({ title, listing, onStep, onList }: StepperProps) {
	const { compact, tap, heading } = useSizes();
	const size = compact ? heading : heading + 2;
	const chevron = (way: 1 | -1) => (
		<textbutton
			key={way > 0 ? "Next" : "Before"}
			AnchorPoint={new Vector2(way > 0 ? 1 : 0, 0)}
			Position={UDim2.fromScale(way > 0 ? 1 : 0, 0)}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("click");
					onStep(way);
				},
			}}
		>
			{[1, -1].map((half) => (
				<frame
					key={`Stroke${half}`}
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={new UDim2(0.5, 0, 0.5, half * 5)}
					Size={UDim2.fromOffset(16, 3)}
					Rotation={-45 * half * way}
					BackgroundColor3={IVORY}
					BorderSizePixel={0}
				/>
			))}
		</textbutton>
	);
	const wide = compact ? 190 : 280;
	return (
		<frame Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1}>
			<frame
				key="Middle"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromScale(0.5, 0)}
				Size={UDim2.fromOffset(wide, tap)}
				BackgroundTransparency={1}
			>
				{chevron(-1)}
				<textbutton
					key="Name"
					Position={UDim2.fromOffset(tap, 0)}
					Size={new UDim2(1, -tap * 2, 1, 0)}
					BackgroundTransparency={1}
					AutoButtonColor={false}
					FontFace={HEADING}
					Text={capitals(listing ? "Everything" : title)}
					TextColor3={IVORY}
					TextSize={size}
					Event={{
						Activated: () => {
							playTune("click");
							onList();
						},
					}}
				>
					<uipadding PaddingTop={new UDim(0, math.floor(size * 0.16))} />
				</textbutton>
				{chevron(1)}
			</frame>
			{!compact &&
				(["left", "right"] as const).map((side) => (
					<frame
						key={`Fins ${side}`}
						AnchorPoint={new Vector2(side === "left" ? 1 : 0, 0.5)}
						Position={new UDim2(0.5, side === "left" ? -wide / 2 - 4 : wide / 2 + 4, 0.5, 0)}
						Size={UDim2.fromOffset(50, 14)}
						BackgroundTransparency={1}
					>
						<Fins side={side} long={50} color={IGNITION} />
					</frame>
				))}
		</frame>
	);
}

interface ClosetProps {
	readonly line: Line;
	readonly recruit: Recruit;
	readonly outfit: Outfit;
	/** What was saved stays theirs, whatever their rank. */
	readonly saved: Outfit;
	readonly kept: boolean;
	readonly onChange: (outfit: Outfit) => void;
	readonly onKeep: () => void;
}

/** Every cut and every color of one kind of clothing. */
function Closet({ line, recruit, outfit, saved, kept, onChange, onKeep }: ClosetProps) {
	const { compact } = useSizes();
	const [first] = line.parts;
	const put = (part: OutfitPart, id: string) => onChange({ ...outfit, [part]: id });
	const lockOf = (part: OutfitPart, id: string) => {
		const level = levelFor(part, id);
		return level > recruit.level && saved[part] !== id ? rankOf(level) : undefined;
	};
	const { complexion, face } = recruit;
	return (
		<Scroll keep={`closet ${line.title}`} gap={compact ? 4 : 10}>
			{line.parts.map((part) => {
				const name = NAMES[part] ?? line.title;
				if (isColor(part))
					return (
						<Roll
							key={part}
							name={name}
							picked={outfit[part]}
							colors={CHOICES[part].map(({ id }) => ({ id, color: colorOf(part, id) }))}
							onPick={(id) => put(part, id)}
						/>
					);
				if (part === first)
					return (
						<Rail
							key={part}
							size={compact ? 92 : 168}
							view={line.view}
							picked={outfit[part]}
							cuts={CHOICES[part].map(({ id, title }) => ({
								id,
								title,
								lock: lockOf(part, id),
								person: { complexion, face, outfit: { ...outfit, [part]: id } },
							}))}
							onPick={(id) => put(part, id)}
						/>
					);
				return (
					<Stack key={part} gap={4}>
						<Kicker text={name} />
						<Columns count={compact ? 3 : 4} gap={6}>
							{CHOICES[part].map(({ id, title }) => (
								<Button
									key={id}
									text={title}
									kind={outfit[part] === id ? "picked" : "plain"}
									disabled={lockOf(part, id) !== undefined}
									onPress={() => put(part, id)}
								/>
							))}
						</Columns>
					</Stack>
				);
			})}
			<Button
				text={kept ? "Stays when you shuffle" : "Keep this when you shuffle"}
				kind={kept ? "picked" : "plain"}
				onPress={onKeep}
			/>
		</Scroll>
	);
}

interface MirrorProps {
	readonly recruit: Recruit;
	readonly file: FileProps;
}

export function Mirror({ recruit, file }: MirrorProps) {
	const { view, send } = useDesk();
	const { compact, tap } = useSizes();
	const [slot, setSlot] = useState<Slot>("home");
	const [draft, setDraft] = useState<Outfit>(recruit.wardrobe.home);
	const [before, setBefore] = useState(false);
	const [open, setOpen] = useState(2);
	const [listing, setListing] = useState(false);
	const [kept, setKept] = useState<ReadonlySet<OutfitPart>>(new Set<OutfitPart>());
	const [near, setNear] = useState(false);
	const saved = recruit.wardrobe[slot];
	const changed = !sameOutfit(draft, saved);
	const { house } = view.state;
	const line = LINES[open] as Line | undefined;
	const count = LINES.size() + 1;
	const tryOn = (outfit: Outfit) => {
		setDraft(outfit);
		setBefore(false);
	};
	const dress = (to: Slot) => {
		setSlot(to);
		tryOn(recruit.wardrobe[to]);
	};
	const keep = (parts: ReadonlyArray<OutfitPart>) => {
		const now = new Set<OutfitPart>([...kept]);
		const all = parts.every((each) => now.has(each));
		for (const part of parts) {
			if (all) now.delete(part);
			else now.add(part);
		}
		setKept(now);
	};
	const shuffle = () =>
		tryOn(
			shuffleOutfit(
				draft,
				kept,
				new Rng(os.clock() * 1e5),
				{ specialty: recruit.specialty, face: recruit.face },
				recruit.age,
			),
		);
	const show = (index: number) => {
		setOpen(index);
		setListing(false);
	};
	const occasions = <Occasions key="Where" slot={slot} onPick={dress} />;
	const stepper = (
		<Stepper
			key="What"
			title={line?.title ?? COPY}
			listing={listing}
			onStep={(way) => show((open + way + count) % count)}
			onList={() => setListing(!listing)}
		/>
	);
	const top = compact ? tap + 2 : tap * 2 + 8;
	return (
		<FilePage
			{...file}
			stage={
				<Stage
					person={{
						complexion: recruit.complexion,
						face: recruit.face,
						outfit: before ? saved : draft,
						story: recruit.story,
					}}
					zoom={near ? CLOSER : 1}
				/>
			}
			left={[
				<Button key="Near" text={near ? "Further" : "Closer"} width="text" onPress={() => setNear(!near)} />,
				<Button key="Shuffle" text="Shuffle" width="text" onPress={shuffle} />,
			]}
			right={[
				changed && !compact && (
					<Button
						key="Before"
						text="Before"
						kind={before ? "picked" : "plain"}
						width="text"
						onPress={() => setBefore(!before)}
					/>
				),
				changed && <Button key="Cancel" text="Undo" width="text" onPress={() => tryOn(saved)} />,
				<Button
					key="Save"
					kind="main"
					sends={true}
					width="text"
					text={changed ? "Wear" : "Worn"}
					disabled={!changed}
					onPress={() => {
						send({ kind: "look", id: recruit.id, slot, outfit: draft });
						setBefore(false);
					}}
				/>,
			]}
		>
			{compact ? (
				<frame key="Top" Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1}>
					<frame key="What" Size={UDim2.fromScale(0.42, 1)} BackgroundTransparency={1}>
						{stepper}
					</frame>
					<frame
						key="Where"
						Position={UDim2.fromScale(0.44, 0)}
						Size={UDim2.fromScale(0.56, 1)}
						BackgroundTransparency={1}
					>
						{occasions}
					</frame>
				</frame>
			) : (
				<frame key="Top" Size={new UDim2(1, 0, 0, tap * 2 + 4)} BackgroundTransparency={1}>
					{occasions}
					<frame
						key="What"
						Position={UDim2.fromOffset(0, tap + 4)}
						Size={new UDim2(1, 0, 0, tap)}
						BackgroundTransparency={1}
					>
						{stepper}
					</frame>
				</frame>
			)}
			<frame
				key="Closet"
				Position={UDim2.fromOffset(0, top)}
				Size={new UDim2(1, 0, 1, -top)}
				BackgroundTransparency={1}
			>
				{listing ? (
					<Scroll key="Everything" gap={6}>
						<Columns count={compact ? 2 : 3} gap={compact ? 6 : 10}>
							{[
								...LINES.map(({ title, parts }, index) => (
									<Button
										key={title}
										text={
											parts[0] === "lapel"
												? title
												: `${title}: ${titleOf(parts[0], draft[parts[0]])}`
										}
										kind={index === open ? "picked" : "plain"}
										onPress={() => show(index)}
									/>
								)),
								<Button key={COPY} text={COPY} onPress={() => show(LINES.size())} />,
							]}
						</Columns>
					</Scroll>
				) : line !== undefined ? (
					<Closet
						key={`${line.title} ${slot}`}
						line={line}
						recruit={recruit}
						outfit={draft}
						saved={saved}
						kept={line.parts.every((part) => kept.has(part))}
						onChange={tryOn}
						onKeep={() => keep(line.parts)}
					/>
				) : (
					<Scroll key={COPY} gap={compact ? 6 : 10}>
						{SLOTS_OF_LOOKS.filter((each) => each.id !== slot).map(({ id }) => (
							<Button
								key={id}
								text={`What ${firstName(recruit.name)} wears ${WHERE[id].lower()}`}
								onPress={() => tryOn(recruit.wardrobe[id])}
							/>
						))}
						<Button text="The clothes they came in" onPress={() => tryOn(recruit.wardrobe.original)} />
						{house !== undefined && (
							<Button
								text="This, in the family's colors"
								onPress={() =>
									tryOn({
										...draft,
										neckColor: clothFor(house.main),
										bandColor: clothFor(house.accent),
									})
								}
							/>
						)}
						<Note text="Clothes change nothing but the looks. A vest stays visible over any jacket." />
					</Scroll>
				)}
			</frame>
		</FilePage>
	);
}
