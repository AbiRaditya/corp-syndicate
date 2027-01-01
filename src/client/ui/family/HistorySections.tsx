/** What a family keeps besides its people: jewelry, the neighbors' gifts, and how the last raids went. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { useFolded } from "client/ui/family/folded";
import { Button, Card, Columns, Heading, Note, Placed, Quote, Stack, Text } from "client/ui/family/kit";
import { Face } from "client/ui/family/portrait";
import { Tone, useSizes } from "client/ui/family/theme";
import { localDate } from "client/ui/family/time";
import { SPECIALTIES } from "shared/family/crewTraits";
import { firstName } from "shared/family/familyText";
import { Jewel, Keepsake } from "shared/family/familyTypes";
import { portraitOf } from "shared/family/portrait";
import { giftTitle, JewelPlace, jewelPlace, jewelStory, jewelTitle } from "shared/raid/raidText";

const JEWELS_SHOWN = 4;
const GIFTS_SHOWN = 2;

export function newestFirst<T extends defined>(list: ReadonlyArray<T>): Array<T> {
	return list.map((_, index) => list[list.size() - 1 - index]);
}

const PLACES: Record<JewelPlace, { readonly text: string; readonly tone: Tone }> = {
	case: { text: "In the case: raiders can take it", tone: "bad" },
	vault: { text: "In the vault: nobody can take it", tone: "good" },
	storage: { text: "Put away: not at stake", tone: "faded" },
};

function Piece({ jewel, order }: { readonly jewel: Jewel } & Placed) {
	const { view, send } = useDesk();
	const { state } = view;
	const place = jewelPlace(state, jewel);
	const { text, tone } = PLACES[place];
	return (
		<Card order={order} gap={6}>
			<Heading text={jewelTitle(jewel)} />
			<Text
				size="small"
				text={`${jewelStory(jewel, state.name)} · ${localDate(jewel.takenAt ?? jewel.madeAt)}`}
			/>
			<Text size="small" tone={tone} text={text} />
			<Columns count={2} gap={6}>
				<Button
					text="Show in the case"
					sends={true}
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
	const { compact } = useSizes();
	if (portrait === undefined) {
		return (
			<Stack order={order}>
				<Heading text="First Four" />
				<Note text="After your first job, hire two more founders. The four of them get their picture taken." />
			</Stack>
		);
	}
	return (
		<Card order={order} shade={portrait.gold ? "picked" : "panel"} gap={8}>
			<Heading text="First Four" />
			<Columns count={4} gap={8}>
				{portrait.people.map(({ id, name, look, specialty, complexion, face, outfit }) => (
					<Stack key={`Founder${id}`} gap={4}>
						<Face
							name={name}
							look={look}
							person={{ complexion, face, outfit }}
							size={compact ? 64 : 110}
							wide={true}
						/>
						<Text size="small" center={true} text={firstName(name)} />
						<Note center={true} text={SPECIALTIES[specialty].title} />
					</Stack>
				))}
			</Columns>
			<Note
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
	const [shown, more] = useFolded(newestFirst(jewelry), JEWELS_SHOWN);
	return (
		<Stack order={order}>
			<Heading text="Jewelry" />
			<Note
				text={
					jewelry.size() === 0
						? "None yet. Every so often a client adds a piece to what they pay for a job."
						: "The case shows one piece, and a raid can take it. The vault holds one piece that can't be stolen."
				}
			/>
			<Columns count={1}>
				{shown.map((jewel) => (
					<Piece key={jewel.id} jewel={jewel} />
				))}
			</Columns>
			{more}
		</Stack>
	);
}

function Gift({ keepsake, order }: { readonly keepsake: Keepsake } & Placed) {
	return (
		<Card order={order}>
			<Text face="strong" text={giftTitle(keepsake)} />
			<Quote size="small" text={keepsake.note} />
			<Note text={`${keepsake.sender} · ${localDate(keepsake.at)}`} />
		</Card>
	);
}

export function Gifts({ order }: Placed) {
	const { album } = useDesk().view.state;
	const [shown, more] = useFolded(newestFirst(album), GIFTS_SHOWN);
	return (
		<Stack order={order}>
			<Heading text="Gifts from the neighbors" />
			{album.size() === 0 && (
				<Note text="None yet. Stop a raid without losing a thing and someone will drop by." />
			)}
			{shown.map((keepsake, index) => (
				<Gift key={`Gift${index}`} keepsake={keepsake} />
			))}
			{more}
		</Stack>
	);
}
