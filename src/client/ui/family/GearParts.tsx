/** What one person wears, owns and could buy, and who carries the family's one gun. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk, useKept } from "client/ui/family/desk";
import { FilePage, FileProps } from "client/ui/family/File";
import { Button, Card, Heading, Kicker, Note, Placed, Rule, Stack, Text } from "client/ui/family/kit";
import { Row } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Photo, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { GunId, GUNS, roundName } from "shared/combat/weapons";
import { bossStats, statsOf } from "shared/family/crewTraits";
import { assignedTo, findRecruit } from "shared/family/familyRules";
import { firstName, plural } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";
import {
	ACCESSORIES,
	AccessoryId,
	Arms,
	atRisk,
	BOSS,
	BOUGHT_MELEE,
	GARMENTS,
	GarmentId,
	GEAR,
	GearId,
	GUN_LIST,
	Kit,
	kitOf,
	nameOf,
	notForSale,
	POLICIES,
	Side as ArmsSide,
	totalRisk,
} from "shared/family/gear";

/** Everything family cash has put into someone, and what losing them would cost. */
export function riskText(state: FamilyState, who: number): string | undefined {
	const recruit = findRecruit(state, who);
	if (recruit === undefined || atRisk(recruit).size() === 0) return undefined;
	const items = atRisk(recruit).map(({ text }) => text.lower());
	return `${money(totalRisk(recruit))} goes with ${firstName(recruit.name)} if they are lost for good: ${items.join(", ")}.`;
}

function isOn(kit: Kit, item: GearId): boolean {
	return kit.garment === item || kit.accessory === item;
}

/** How they would move and what they would stop with this on. */
function statsWith(state: FamilyState, who: number, kit: Kit) {
	const recruit = findRecruit(state, who);
	return recruit !== undefined ? statsOf({ ...recruit, kit }) : bossStats(kit);
}

function withItem(kit: Kit, item: GearId): Kit {
	if (GARMENTS.includes(item as GarmentId)) return { ...kit, garment: item as GarmentId };
	if (ACCESSORIES.includes(item as AccessoryId)) return { ...kit, accessory: item as AccessoryId };
	return kit;
}

function change(now: number, later: number): { readonly value: string; readonly tone: "good" | "bad" | "text" } {
	const shown = (value: number) => (value === math.floor(value) ? `${value}` : "%.1f".format(value));
	if (now === later) return { value: shown(now), tone: "text" };
	return { value: `${shown(now)} to ${shown(later)}`, tone: later > now ? "good" : "bad" };
}

interface QuoteProps {
	readonly who: number;
	readonly item: GearId;
}

/** What this item would do for this person, and what is left afterwards. */
export function GearQuote({ who, item }: QuoteProps) {
	const { state, spendable } = useDesk().view;
	const { compact } = useSizes();
	const kit = kitOf(state, who)!;
	const { title, text, cost, kind } = GEAR[item];
	const owned = kit.owned.includes(item);
	const closed = owned ? undefined : notForSale(state, item);
	const name = who === BOSS ? "You" : nameOf(state, who);
	const [now, later] = [statsWith(state, who, kit), statsWith(state, who, withItem(kit, item))];
	const [armor, speed] = [change(now.armor, later.armor), change(now.sprint, later.sprint)];
	const left = spendable.cash - cost;
	return (
		<Side key={`${who} ${item}`} on="paper" gap={compact ? 5 : 8}>
			<Kicker text={`${owned ? "Owned" : "Quote"} / ${name}`} />
			<Heading text={title} size="title" />
			<Text size="small" text={`${text}.`} />
			{kind === "garment" && <Row label="Protection" value={armor.value} tone={armor.tone} />}
			{kind === "garment" && <Row label="Running speed" value={speed.value} tone={speed.tone} />}
			{kind === "gun" && (
				<Row
					label="Rounds in stock"
					value={plural(state.ammo[GUNS[item as GunId].takes], roundName(GUNS[item as GunId].takes))}
				/>
			)}
			{!owned && <Row label="Price" value={money(cost)} />}
			{!owned && (
				<Row
					label="Family cash left"
					value={left >= 0 ? money(left) : `${money(-left)} short`}
					tone={left >= 0 ? "text" : "bad"}
				/>
			)}
			{closed !== undefined && <Text size="small" face="strong" tone="bad" text={`${closed}.`} />}
			{!owned && kind === "gun" && <Text size="small" text="It comes empty. Rounds are bought separately." />}
			{who !== BOSS && (
				<Note text={`Only ${name} can use it. If ${name} is lost for good or retires, it goes with them.`} />
			)}
			{owned && <Note text="Armor is whole again for every operation." />}
		</Side>
	);
}

/** The button that goes with the quote. */
export function gearAction(
	state: FamilyState,
	cash: number,
	who: number,
	item: GearId,
): { readonly text: string; readonly why?: string } {
	const kit = kitOf(state, who)!;
	const { cost, kind } = GEAR[item];
	if (kit.owned.includes(item)) {
		if (kind === "melee") return { text: "In their locker", why: "Pick it with the weapon button" };
		if (kind === "gun") return { text: "In their locker", why: "Choose who is armed at Nell's counter" };
		return { text: isOn(kit, item) ? "Take it off" : "Put it on" };
	}
	const closed = notForSale(state, item);
	const short = cost > cash ? `You need ${money(cost - cash)} more` : undefined;
	const name = who === BOSS ? "yourself" : nameOf(state, who);
	return { text: `Buy for ${name} · ${money(cost)}`, why: closed ?? short };
}

export function GearPicks(props: {
	readonly who: number;
	readonly items: ReadonlyArray<GearId>;
	readonly picked: GearId;
	readonly onPick: (item: GearId) => void;
	readonly order?: number;
}) {
	const { who, items, picked, onPick, order } = props;
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const kit = kitOf(state, who)!;
	return (
		<Stack order={order} gap={compact ? 6 : 10}>
			{items.map((item) => {
				const { title, text, cost } = GEAR[item];
				const owned = kit.owned.includes(item);
				const closed = owned ? undefined : notForSale(state, item);
				const [short] = text.split(". ");
				return (
					<Pick
						key={item}
						title={title}
						note={closed ?? (compact ? undefined : short)}
						noteTone={closed !== undefined ? "bad" : "faded"}
						value={isOn(kit, item) ? "On" : owned ? "Owned" : closed !== undefined ? "Locked" : money(cost)}
						valueTone={owned ? "good" : closed !== undefined ? "faded" : "accent"}
						picked={item === picked}
						slim={compact}
						onPress={() => onPick(item)}
					/>
				);
			})}
		</Stack>
	);
}

interface KitViewProps {
	readonly who: number;
	readonly file: FileProps;
}

const LOCKER: ReadonlyArray<GearId> = [...GARMENTS, ...ACCESSORIES, ...BOUGHT_MELEE, ...GUN_LIST];

/** Somebody's locker, in their file. */
export function KitView({ who, file }: KitViewProps) {
	const { view, send, goTo } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const [item, pick] = useKept<GearId>("gear", "padded");
	const recruit = findRecruit(state, who)!;
	const { text, why } = gearAction(state, spendable.cash, who, item);
	const owned = recruit.kit.owned.includes(item);
	return (
		<FilePage
			{...file}
			why={why}
			left={compact ? false : <Button text="Nell's counter" width="text" onPress={() => goTo("gear")} />}
			right={
				<Button
					kind="main"
					sends={true}
					width="text"
					text={text}
					disabled={why !== undefined}
					onPress={() =>
						send(
							owned
								? { kind: "wear gear", who, item: item as GarmentId | AccessoryId }
								: { kind: "buy gear", who, item },
						)
					}
				/>
			}
		>
			<Split shares={compact ? [0.5, 0.5] : [0.26, 0.38, 0.36]}>
				{!compact && (
					<Side>
						<frame Size={new UDim2(1, 0, 0, 300)} BackgroundTransparency={1}>
							<Photo look={recruit.look} person={picture(recruit)} />
						</frame>
						<Note text={riskText(state, who) ?? "Nothing of value goes with them yet."} />
					</Side>
				)}
				<Side keep="locker">
					<Kicker text="One garment and one accessory at a time" />
					<GearPicks who={who} items={LOCKER} picked={item} onPick={pick} />
				</Side>
				<GearQuote who={who} item={item} />
			</Split>
		</FilePage>
	);
}

const SIDES: Record<ArmsSide, { readonly title: string; readonly text: string }> = {
	field: {
		title: "Armed in the field",
		text: "On jobs that allow it, for the streets and on raids. Rounds that aren't fired come back.",
	},
	home: {
		title: "Armed at home",
		text: "Rounds are set aside for this and stay out of the stock until you change it.",
	},
};

/** One person, one gun, and a hard limit on what they may spend. */
export function ArmsCard({ side, order }: { readonly side: ArmsSide } & Placed) {
	const { view, send } = useDesk();
	const { state } = view;
	const arms = side === "field" ? state.fieldArms : state.homeArms;
	const people = [BOSS, ...assignedTo(state, side === "field" ? "field" : "guard").map((each) => each.id)];
	const pairsOf = new Array<{ who: number; gun: GunId }>();
	for (const who of people) {
		for (const gun of GUN_LIST) if (kitOf(state, who)?.owned.includes(gun)) pairsOf.push({ who, gun });
	}
	const { title, text } = SIDES[side];
	const set = (to: Arms | undefined) => send({ kind: "arm", side, arms: to });
	const idOf = (who: number, gun: GunId) => `${who} ${gun}`;
	const steps = new Array<number>();
	if (arms !== undefined) {
		const step = GUNS[arms.gun].magazine;
		for (let rounds = 0; rounds <= GUNS[arms.gun].carried; rounds += step) steps.push(rounds);
	}
	const spare = arms !== undefined ? state.ammo[GUNS[arms.gun].takes] + (side === "home" ? arms.rounds : 0) : 0;
	return (
		<Card order={order} shade="panel" gap={6}>
			<Heading text={title} />
			<Note text={text} />
			{pairsOf.size() === 0 ? (
				<Text size="small" text="Nobody here owns a gun. Everyone fights hand to hand, and that is enough." />
			) : (
				<Choice
					count={2}
					options={[
						{ id: "nobody", title: "Nobody" },
						...pairsOf.map(({ who, gun }) => ({
							id: idOf(who, gun),
							title: `${nameOf(state, who)} · ${GEAR[gun].title.lower()}`,
						})),
					]}
					picked={[arms !== undefined ? idOf(arms.who, arms.gun) : "nobody"]}
					onPick={(id) => {
						const choice = pairsOf.find(({ who, gun }) => idOf(who, gun) === id);
						set(
							choice && {
								...choice,
								rounds: GUNS[choice.gun].magazine,
								policy: arms?.policy ?? "melee",
							},
						);
					}}
				/>
			)}
			{arms !== undefined && pairsOf.size() > 0 && (
				<Stack gap={6}>
					<Rule />
					<Kicker text={`May fire at most / ${spare} available`} />
					<Choice
						count={3}
						options={steps.map((rounds) => ({
							id: tostring(rounds),
							title: rounds === 0 ? "None" : plural(rounds, roundName(GUNS[arms.gun].takes)),
						}))}
						picked={[tostring(arms.rounds)]}
						onPick={(id) => set({ ...arms, rounds: tonumber(id) ?? 0 })}
					/>
					{arms.who !== BOSS && (
						<Choice
							count={3}
							options={(["melee", "return", "will"] as const).map((id) => ({
								id,
								title: POLICIES[id].title,
							}))}
							picked={[arms.policy]}
							onPick={(policy) => set({ ...arms, policy })}
						/>
					)}
					{arms.who !== BOSS && <Note text={`${POLICIES[arms.policy].text}.`} />}
					{arms.who === BOSS && side === "home" && (
						<Note text="Only if you come to defend. If you stay away, the gun does too." />
					)}
					{(arms.rounds === 0 || spare === 0) && (
						<Text size="small" tone="bad" text="No rounds, so the gun stays holstered" />
					)}
				</Stack>
			)}
		</Card>
	);
}
