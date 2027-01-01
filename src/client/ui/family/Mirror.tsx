/**
 * The tailor's visit: one person in front of the mirror, the order slip with everything they have on, and the samples
 * for whatever line of it is being changed. Nothing is final until it is kept.
 */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { FilePage, FileProps } from "client/ui/family/File";
import { Button, Columns, Heading, Kicker, Note, Pencil, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { Tab } from "client/ui/family/Page";
import { Sheet } from "client/ui/family/paper";
import { Photo } from "client/ui/family/portrait";
import { BODY, CREAM, HAND, PAPER, RED, STRONG, useSizes, useSurface } from "client/ui/family/theme";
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

/** One line on the order slip, and what can be changed about it. The first part is the one the slip names. */
interface Line {
	readonly title: string;
	readonly parts: ReadonlyArray<OutfitPart>;
}
const LINES: ReadonlyArray<Line> = [
	{ title: "Hair", parts: ["hair", "hairColor"] },
	{ title: "Beard", parts: ["beard"] },
	{ title: "Jacket", parts: ["jacket", "jacketColor", "pattern"] },
	{ title: "Shirt", parts: ["shirtColor"] },
	{ title: "Trousers", parts: ["legs", "trousersColor"] },
	{ title: "Shoes", parts: ["shoes", "shoesColor"] },
	{ title: "Hat", parts: ["hat", "hatColor", "bandColor"] },
	{ title: "Neck", parts: ["neck", "neckColor"] },
	{ title: "Glasses", parts: ["glasses"] },
	{ title: "Trimmings", parts: ["lapel", "hands", "ears", "wrist"] },
];
/** Small print over the second and later groups of samples. */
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
const COPY = "copy";
/** How much of the card the slip takes, on a phone and on anything larger. The rest is the sample book. */
const SLIPS = [0.44, 0.4] as const;
const WHERE: Record<Slot, string> = { home: "At home", field: "At work", strip: "Going out" };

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

/** A piece of cloth cut from the roll. */
export function Cloth({
	color,
	picked,
	onPress,
	order,
}: { readonly color: Color3; readonly picked: boolean; readonly onPress: () => void } & Placed) {
	const { tap } = useSizes();
	const light = color.R + color.G + color.B > 1.9;
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, tap)}
			BackgroundColor3={color}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onPress }}
		>
			{picked && (
				<frame
					key="Tick"
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromScale(0.5, 0.5)}
					Size={UDim2.fromOffset(22, 18)}
					BackgroundTransparency={1}
				>
					<Pencil mark="tick" color={light ? RED : CREAM} thick={3} />
				</frame>
			)}
		</textbutton>
	);
}

interface SampleProps extends Placed {
	readonly text: string;
	readonly picked: boolean;
	/** The rank it takes, while they do not have it. */
	readonly lock?: string;
	readonly onPress: () => void;
}

/** One cut in the sample book, by name. */
function Sample({ text, picked, lock, onPress, order }: SampleProps) {
	const { compact, tap, body, small } = useSizes();
	const surface = useSurface();
	const margin = compact ? 20 : 22;
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, tap)}
			BackgroundTransparency={1}
			FontFace={picked ? STRONG : BODY}
			Text={lock !== undefined ? `${text} (${lock})` : text}
			TextColor3={surface.text}
			TextTransparency={lock !== undefined ? 0.5 : 0}
			TextSize={compact ? body - 1 : small}
			TextWrapped={true}
			TextXAlignment={Enum.TextXAlignment.Left}
			Active={lock === undefined}
			Event={{
				Activated: () => {
					if (lock === undefined) onPress();
				},
			}}
		>
			<uipadding PaddingLeft={new UDim(0, margin)} />
			{picked && (
				<frame
					key="Tick"
					AnchorPoint={new Vector2(0, 0.5)}
					Position={new UDim2(0, -margin - 2, 0.5, -2)}
					Size={UDim2.fromOffset(margin - 3, margin - 7)}
					BackgroundTransparency={1}
				>
					<Pencil mark="tick" />
				</frame>
			)}
		</textbutton>
	);
}

interface OrderProps {
	readonly outfit: Outfit;
	readonly open: string;
	readonly onOpen: (title: string) => void;
	readonly kept: ReadonlySet<OutfitPart>;
}

/** Everything they have on, one line each, filled in by typewriter. */
function OrderSlip({ outfit, open, onOpen, kept }: OrderProps) {
	const { compact, tap, small, pad } = useSizes();
	const label = compact ? 62 : 92;
	const line = (title: string, filled: string, color: Color3 | undefined, held: boolean, order: number) => {
		const on = title === open;
		return (
			<textbutton
				key={title}
				LayoutOrder={order}
				Size={new UDim2(1, 0, 0, tap)}
				BackgroundColor3={Color3.fromRGB(216, 196, 152)}
				BackgroundTransparency={on ? 0 : 1}
				BorderSizePixel={0}
				Text=""
				Event={{ Activated: () => onOpen(title) }}
			>
				<frame key="Mark" Size={new UDim2(0, on ? 5 : 0, 1, 0)} BackgroundColor3={RED} BorderSizePixel={0} />
				<frame
					key="Line"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, pad, 1, 0)}
					Size={new UDim2(1, -pad * 2, 0, 1)}
					BackgroundColor3={PAPER.line}
					BorderSizePixel={0}
				/>
				<frame
					key="Title"
					Position={new UDim2(0, pad, 0.5, -math.floor(small * 0.6))}
					Size={UDim2.fromOffset(label, small + 4)}
					BackgroundTransparency={1}
				>
					<Text text={title} size="small" tone="faded" cut={true} />
				</frame>
				<frame
					key="Filled"
					Position={new UDim2(0, pad + label, 0.5, -math.floor(small * 0.66))}
					Size={new UDim2(1, -pad * 2 - label - (color !== undefined ? 26 : 0), 0, small + 8)}
					BackgroundTransparency={1}
				>
					<Text text={filled} face="typed" size={compact ? small : small + 1} tone="written" cut={true} />
				</frame>
				{color !== undefined && (
					<frame
						key="Color"
						AnchorPoint={new Vector2(1, 0.5)}
						Position={new UDim2(1, -pad, 0.5, 0)}
						Size={UDim2.fromOffset(20, 20)}
						BackgroundColor3={color}
						BorderSizePixel={0}
					/>
				)}
				{held && (
					<textlabel
						key="Held"
						AnchorPoint={new Vector2(1, 0.5)}
						Position={new UDim2(1, -pad - 26, 0.5, 2)}
						Size={UDim2.fromOffset(36, small)}
						BackgroundTransparency={1}
						FontFace={HAND}
						Text="keep"
						TextColor3={RED}
						TextSize={small}
					/>
				)}
			</textbutton>
		);
	};
	return (
		<Scroll keep="order slip" gap={0} flush={true}>
			{LINES.map(({ title, parts }, index) => {
				const colored = parts.find((part) => isColor(part));
				const named = isColor(parts[0]) ? parts[0] : parts[0];
				const nothing = parts[0] === "lapel";
				const worn = parts.filter((part) => outfit[part] !== "none" && !isColor(part));
				const filled = nothing
					? worn.size() > 0
						? worn.map((part) => titleOf(part, outfit[part])).join(", ")
						: "None"
					: titleOf(named, outfit[named]);
				const color =
					colored !== undefined && outfit[parts[0]] !== "none"
						? colorOf(colored, outfit[colored])
						: undefined;
				return line(
					title,
					filled,
					color,
					parts.every((part) => kept.has(part)),
					index,
				);
			})}
			{line("Start from", "another look", undefined, false, LINES.size())}
		</Scroll>
	);
}

interface SamplesProps {
	readonly line: Line;
	readonly recruit: Recruit;
	readonly outfit: Outfit;
	/** What was saved stays theirs, whatever their rank. */
	readonly saved: Outfit;
	readonly kept: boolean;
	readonly onChange: (outfit: Outfit) => void;
	readonly onKeep: () => void;
}

/** The sample book, open at whatever is being changed. */
function Samples({ line, recruit, outfit, saved, kept, onChange, onKeep }: SamplesProps) {
	const { compact, title: large } = useSizes();
	return (
		<Scroll keep={`samples ${line.title}`} gap={compact ? 4 : 8}>
			{/* On a phone the slip beside it says so already. */}
			{!compact && <Heading text={line.title} size={large - 4} />}
			{line.parts.map((part, index) => {
				const put = (id: string) => onChange({ ...outfit, [part]: id });
				const name = NAMES[part];
				if (isColor(part)) {
					return (
						<Stack key={part} gap={compact ? 5 : 8}>
							<Kicker text={`${name}: ${titleOf(part, outfit[part]).lower()}`} />
							<Columns count={compact ? 5 : 6} gap={compact ? 7 : 9}>
								{CHOICES[part].map(({ id }) => (
									<Cloth
										key={id}
										color={colorOf(part, id)}
										picked={outfit[part] === id}
										onPress={() => put(id)}
									/>
								))}
							</Columns>
						</Stack>
					);
				}
				return (
					<Stack key={part} gap={0}>
						{(index > 0 || name !== undefined) && <Kicker text={name ?? ""} />}
						<Columns count={compact ? 2 : 3} gap={0}>
							{CHOICES[part].map(({ id, title }) => {
								const level = levelFor(part, id);
								const locked = level > recruit.level && saved[part] !== id;
								return (
									<Sample
										key={id}
										text={title}
										lock={locked ? rankOf(level) : undefined}
										picked={outfit[part] === id}
										onPress={() => put(id)}
									/>
								);
							})}
						</Columns>
					</Stack>
				);
			})}
			<Sample
				text={kept ? "Stays when you shuffle" : "Keep this when you shuffle"}
				picked={kept}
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
	const { compact, body, tap } = useSizes();
	const slip = SLIPS[compact ? 0 : 1];
	const [slot, setSlot] = useState<Slot>("home");
	const [draft, setDraft] = useState<Outfit>(recruit.wardrobe.home);
	const [before, setBefore] = useState(false);
	const [open, setOpen] = useState("Jacket");
	const [kept, setKept] = useState<ReadonlySet<OutfitPart>>(new Set<OutfitPart>());
	const [turn, setTurn] = useState(-18);
	const [near, setNear] = useState(false);
	const saved = recruit.wardrobe[slot];
	const changed = !sameOutfit(draft, saved);
	const { house } = view.state;
	const line = LINES.find((each) => each.title === open);
	const dress = (to: Slot) => {
		setSlot(to);
		setDraft(recruit.wardrobe[to]);
	};
	const tryOn = (outfit: Outfit) => {
		setDraft(outfit);
		setBefore(false);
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
	const mirror = (
		<Photo
			look={recruit.look}
			person={{
				complexion: recruit.complexion,
				face: recruit.face,
				outfit: before ? saved : draft,
				story: recruit.story,
			}}
			whole={true}
			turn={turn}
			zoom={near ? 2.1 : 1.06}
		/>
	);
	return (
		<FilePage
			{...file}
			beside={mirror}
			left={[
				<Button key="Turn" text="Turn" width="text" onPress={() => setTurn((turn + 45) % 360)} />,
				<Button key="Near" text={near ? "Step back" : "Closer"} width="text" onPress={() => setNear(!near)} />,
				<Button key="Shuffle" text="Shuffle" width="text" onPress={shuffle} />,
			]}
			right={
				changed && [
					<Button
						key="Before"
						text={before ? "The new look" : "Before"}
						kind={before ? "picked" : "plain"}
						width="text"
						onPress={() => setBefore(!before)}
					/>,
					<Button key="Cancel" text="Put it back" width="text" onPress={() => tryOn(saved)} />,
					<Button
						key="Save"
						kind="main"
						sends={true}
						width="text"
						text="Keep this look"
						onPress={() => {
							send({ kind: "look", id: recruit.id, slot, outfit: draft });
							setBefore(false);
						}}
					/>,
				]
			}
		>
			<Sheet>
				<frame key="Slip" Size={new UDim2(slip, 0, 1, 0)} BackgroundTransparency={1}>
					<OrderSlip outfit={before ? saved : draft} open={open} onOpen={setOpen} kept={kept} />
				</frame>
				<frame
					key="Fold"
					Position={UDim2.fromScale(slip, 0)}
					Size={new UDim2(0, 1, 1, 0)}
					BackgroundColor3={PAPER.line}
					BorderSizePixel={0}
				/>
				<frame
					key="Book"
					Position={new UDim2(slip, compact ? 4 : 12, 0, compact ? 2 : 8)}
					Size={new UDim2(1 - slip, compact ? -8 : -24, 1, compact ? -6 : -16)}
					BackgroundTransparency={1}
				>
					<frame key="Where" Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1}>
						<uilistlayout
							FillDirection={Enum.FillDirection.Horizontal}
							SortOrder={Enum.SortOrder.LayoutOrder}
						/>
						{SLOTS_OF_LOOKS.map(({ id }, index) => (
							<Tab
								key={id}
								order={index}
								view={{ id, title: WHERE[id] }}
								size={compact ? body : body + 2}
								on={id === slot}
								onPress={() => dress(id)}
							/>
						))}
					</frame>
					<frame
						key="Samples"
						Position={UDim2.fromOffset(compact ? 8 : 12, tap + 4)}
						Size={new UDim2(1, compact ? -8 : -12, 1, -tap - 4)}
						BackgroundTransparency={1}
					>
						{line !== undefined ? (
							<Samples
								key={line.title}
								line={line}
								recruit={recruit}
								outfit={draft}
								saved={saved}
								kept={line.parts.every((part) => kept.has(part))}
								onChange={tryOn}
								onKeep={() => keep(line.parts)}
							/>
						) : (
							<Scroll key={COPY} gap={compact ? 4 : 6}>
								<Heading text="Start from" size={compact ? 22 : 34} />
								{SLOTS_OF_LOOKS.filter((each) => each.id !== slot).map(({ id }) => (
									<Sample
										key={id}
										text={`What ${firstName(recruit.name)} wears ${WHERE[id].lower()}`}
										picked={false}
										onPress={() => tryOn(recruit.wardrobe[id])}
									/>
								))}
								<Sample
									text="The clothes they came in"
									picked={false}
									onPress={() => tryOn(recruit.wardrobe.original)}
								/>
								{house !== undefined && (
									<Sample
										text="This, in the family's colors"
										picked={false}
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
				</frame>
			</Sheet>
		</FilePage>
	);
}
