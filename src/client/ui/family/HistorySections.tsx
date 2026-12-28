/** What a family keeps besides its people: jewelry, the neighbors' gifts, and how the last raids went. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { useFolded } from "client/ui/family/folded";
import { Button, Card, Columns, Face, Placed, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, LIGHT, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { localDate } from "client/ui/family/time";
import { SPECIALTIES } from "shared/family/crewTraits";
import { firstName } from "shared/family/familyText";
import { Jewel, Keepsake } from "shared/family/familyTypes";
import { portraitOf } from "shared/family/portrait";
import { giftTitle, JewelPlace, jewelPlace, jewelStory, jewelTitle, raidLine } from "shared/raid/raidText";

const JEWELS_SHOWN = 4;
const GIFTS_SHOWN = 2;

export function newestFirst<T extends defined>(list: ReadonlyArray<T>): Array<T> {
	return list.map((_, index) => list[list.size() - 1 - index]);
}

const PLACES: Record<JewelPlace, { readonly text: string; readonly color: Color3 }> = {
	case: { text: "In the case: raiders can take it", color: WARNING },
	vault: { text: "In the vault: nobody can take it", color: GOLD },
	storage: { text: "Put away: not at stake", color: FADED },
};

function Piece({ jewel, width, order }: { readonly jewel: Jewel; readonly width: number } & Placed) {
	const { view, send } = useDesk();
	const { pad } = useSizes();
	const { state } = view;
	const place = jewelPlace(state, jewel);
	const { text, color } = PLACES[place];
	return (
		<Card order={order} gap={6}>
			<Text text={jewelTitle(jewel)} />
			<Text
				size="small"
				light={true}
				text={`${jewelStory(jewel, state.name)} · ${localDate(jewel.takenAt ?? jewel.madeAt)}`}
			/>
			<Text size="small" color={color} text={text} />
			<Columns width={width - pad * 2} count={2} gap={6}>
				<Button
					text="Show in the case"
					disabled={place !== "storage"}
					onPress={() => send({ kind: "show", jewel: jewel.id })}
				/>
				<Button
					text={place === "vault" ? "Take out" : "Lock in the vault"}
					onPress={() => send({ kind: "vault", jewel: jewel.id })}
				/>
			</Columns>
		</Card>
	);
}

/** The founders, as they looked when they started. It never changes, except for the frame. */
export function FirstFour({ order }: Placed) {
	const portrait = portraitOf(useDesk().view.state);
	const { width, pad, compact } = useSizes();
	if (portrait === undefined) {
		return (
			<Stack order={order}>
				<Text text="First Four" />
				<Text
					size="small"
					color={FADED}
					text="After your first job, hire two more founders. The four of them get their picture taken."
				/>
			</Stack>
		);
	}
	return (
		<Card order={order} edge={portrait.gold ? GOLD : RAISED} gap={8}>
			<Text text="First Four" color={portrait.gold ? GOLD : LIGHT} />
			<Columns width={width - pad * 2} count={4} gap={4}>
				{portrait.people.map(({ id, name, look, specialty, complexion, outfit }) => (
					<Stack key={`Founder${id}`} gap={4}>
						<Face
							name={name}
							look={look}
							person={{ complexion, outfit }}
							size={compact ? 64 : 110}
							wide={true}
						/>
						<Text size="small" center={true} text={firstName(name)} />
						<Text size="small" center={true} color={FADED} text={SPECIALTIES[specialty].title} />
					</Stack>
				))}
			</Columns>
			<Text
				size="small"
				light={true}
				color={FADED}
				text={
					portrait.gold
						? "All four made Capo. The gold frame is theirs."
						: "Get all four to Capo, level 7, for a gold frame."
				}
			/>
		</Card>
	);
}

export function Jewelry({ order }: Placed) {
	const { jewelry } = useDesk().view.state;
	const { width, gap } = useSizes();
	const [shown, more] = useFolded(newestFirst(jewelry), JEWELS_SHOWN);
	return (
		<Stack order={order}>
			<Text text="Jewelry" />
			<Text
				size="small"
				light={true}
				color={FADED}
				text={
					jewelry.size() === 0
						? "None yet. Every so often a client adds a piece to what they pay for a job."
						: "The case shows one piece, and a raid can take it. The vault holds one piece that can't be stolen."
				}
			/>
			<Columns width={width} count={2}>
				{shown.map((jewel) => (
					<Piece key={jewel.id} jewel={jewel} width={math.floor((width - gap) / 2)} />
				))}
			</Columns>
			{more}
		</Stack>
	);
}

function Gift({ keepsake, order }: { readonly keepsake: Keepsake } & Placed) {
	return (
		<Card order={order}>
			<Text text={giftTitle(keepsake)} />
			<Text size="small" light={true} text={`"${keepsake.note}"`} />
			<Text size="small" color={FADED} text={`${keepsake.sender} · ${localDate(keepsake.at)}`} />
		</Card>
	);
}

export function Gifts({ order }: Placed) {
	const { album } = useDesk().view.state;
	const [shown, more] = useFolded(newestFirst(album), GIFTS_SHOWN);
	return (
		<Stack order={order}>
			<Text text="Gifts from the neighbors" />
			{album.size() === 0 && (
				<Text
					size="small"
					color={FADED}
					text="None yet. Stop a raid without losing a thing and someone will drop by."
				/>
			)}
			{shown.map((keepsake, index) => (
				<Gift key={`Gift${index}`} keepsake={keepsake} />
			))}
			{more}
		</Stack>
	);
}

export function PastRaids({ order }: Placed) {
	const { reports } = useDesk().view.state;
	return (
		<Stack order={order}>
			<Text text="Your last raids" />
			<Card>
				{reports.size() === 0 && <Text size="small" color={FADED} text="No raids yet, in either direction." />}
				{newestFirst(reports).map((report) => (
					<Text
						key={report.id}
						size="small"
						light={true}
						color={report.won ? LIGHT : WARNING}
						text={`${localDate(report.at)} · ${raidLine(report)}`}
					/>
				))}
			</Card>
		</Stack>
	);
}
