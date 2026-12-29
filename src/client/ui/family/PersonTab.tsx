/** One person's file: who they are, where they stand, what they learned, what they carry and what they wear. */

import React, { useState } from "@rbxts/react";
import { PerkView, PromoteView, usePromotion } from "client/ui/family/Attributes";
import { useDesk, useKept } from "client/ui/family/desk";
import { isReady } from "client/ui/family/FamilyTab";
import { KitView } from "client/ui/family/GearParts";
import { Button, Card, Heading, Note } from "client/ui/family/kit";
import { Mirror } from "client/ui/family/Mirror";
import { Page, View } from "client/ui/family/Page";
import { PostView } from "client/ui/family/PostView";
import { RecordView } from "client/ui/family/RecordView";
import { Side } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { Vigil } from "client/ui/family/Vigil";
import { WEAPONS } from "shared/combat/weapons";
import { perkChoice, SPECIALTIES } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { firstName, plural } from "shared/family/familyText";
import { Assignment, Recruit } from "shared/family/familyTypes";
import { hasDecision } from "shared/family/home/talk";
import { previewMove } from "shared/family/moves";
import { AttributeId } from "shared/family/people/attributes";

type Sheet = "record" | "post" | "promote" | "gear" | "style";

function viewsOf(recruit: Recruit): ReadonlyArray<View & { readonly id: Sheet }> {
	return [
		{ id: "record", title: "Record" },
		{ id: "post", title: "Post" },
		{ id: "promote", title: "Promote", mark: isReady(recruit) },
		{ id: "gear", title: "Gear" },
		{ id: "style", title: "Style" },
	];
}

/** "12 promote" opens straight on a page. */
function readPlace(about: string | number | undefined): { readonly id: number; readonly sheet?: Sheet } {
	const [id, sheet] = tostring(about ?? "").split(" ");
	return { id: tonumber(id) ?? 0, sheet: sheet as Sheet | undefined };
}

export function PersonTab() {
	const { view, place } = useDesk();
	const { id, sheet } = readPlace(place.about);
	const recruit = view.state.recruits.find((each) => each.id === id);
	if (recruit === undefined) {
		return (
			<Page kicker="Family / Record" title="Nobody here">
				<Side>
					<Card shade="panel">
						<Heading text="They're no longer in the family" />
						<Note text="Anyone who left or was lost is remembered in the graveyard." />
					</Card>
				</Side>
			</Page>
		);
	}
	if (recruit.fellAt !== undefined) return <Vigil recruit={recruit} />;
	return <File key={`File${id}`} recruit={recruit} first={sheet} />;
}

function File({ recruit, first }: { readonly recruit: Recruit; readonly first?: Sheet }) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const name = firstName(recruit.name);
	const [kept, setSheet] = useKept<Sheet>(`sheet ${recruit.id}`, "record");
	const [opened, setOpened] = useState(first);
	const sheet = opened ?? kept;
	const show = (to: string) => {
		setOpened(undefined);
		setSheet(to as Sheet);
	};
	const promotion = usePromotion(recruit);
	const [attribute, setAttribute] = useState<AttributeId>("strength");
	const perks = perkChoice(recruit);
	const [perkSide, setPerkSide] = useState(recruit.points === 0 && perks !== undefined);
	const [perk, setPerk] = useState<string>();
	const [post, setPost] = useState<Assignment>(recruit.assignment);
	const page = {
		kicker: `${SPECIALTIES[recruit.specialty].title} / ${rankOf(recruit.level)} / Level ${recruit.level}`,
		title: recruit.name,
		views: viewsOf(recruit),
		view: sheet,
		onView: show,
	};

	if (sheet === "style") return <Mirror recruit={recruit} page={page} />;
	if (sheet === "gear") return <KitView who={recruit.id} page={page} />;
	if (sheet === "post") {
		const move = previewMove(state, recruit, post);
		const here = post === recruit.assignment;
		return (
			<Page
				{...page}
				why={here ? undefined : move.blocked}
				right={
					<Button
						kind="main"
						sends={true}
						width="text"
						text={here ? `${name} is here now` : `Move ${name}`}
						disabled={here || move.blocked !== undefined}
						onPress={() => send({ kind: "assign", id: recruit.id, to: post })}
					/>
				}
			>
				<PostView recruit={recruit} picked={post} onPick={setPost} />
			</Page>
		);
	}
	if (sheet === "promote") {
		const onPerks = perkSide && perks !== undefined;
		const chosen = perks?.find((each) => each.id === perk) ?? perks?.[0];
		return (
			<Page
				{...page}
				title={onPerks && !compact ? "Choose a perk" : compact ? recruit.name : "Promotion"}
				left={
					!onPerks &&
					promotion.used > 0 && <Button text="Undo" width="text" onPress={() => promotion.setSpend({})} />
				}
				right={[
					perks !== undefined && (
						<Button
							key="Side"
							text={onPerks ? "Attributes" : "Field perk"}
							width="text"
							onPress={() => setPerkSide(!perkSide)}
						/>
					),
					onPerks && chosen !== undefined ? (
						<Button
							key="Perk"
							kind="main"
							sends={true}
							width="text"
							text={`Choose ${chosen.title}`}
							onPress={() => {
								send({ kind: "perk", id: recruit.id, perk: chosen.id });
								setPerkSide(false);
							}}
						/>
					) : (
						<Button
							key="Train"
							kind="main"
							sends={true}
							width="text"
							text={
								promotion.used > 0
									? `Confirm ${plural(promotion.used, "point")}`
									: recruit.points > 0
										? "Add a point first"
										: "No points to spend"
							}
							disabled={promotion.used === 0}
							onPress={() => {
								send({ kind: "train", id: recruit.id, spend: promotion.plan });
								promotion.setSpend({});
							}}
						/>
					),
				]}
				note={
					recruit.points === 0 && perks === undefined
						? "Two points come with every level"
						: "It can all wait. Nothing is lost by saving it for later."
				}
			>
				{onPerks ? (
					<PerkView recruit={recruit} picked={chosen?.id} onPick={setPerk} />
				) : (
					<PromoteView recruit={recruit} promotion={promotion} picked={attribute} onPick={setAttribute} />
				)}
			</Page>
		);
	}
	return (
		<Page
			{...page}
			left={[
				<Button
					key="Weapon"
					text={`Weapon: ${WEAPONS[recruit.weapon].label}`}
					width="text"
					onPress={() => send({ kind: "weapon", id: recruit.id })}
				/>,
			]}
			right={[
				<Button
					key="Talk"
					kind={hasDecision(state, recruit) ? "picked" : "plain"}
					text={`Talk to ${name}`}
					width="text"
					onPress={() => send({ kind: "talk", id: recruit.id })}
				/>,
				isReady(recruit) ? (
					<Button key="Main" kind="main" text="Promote" width="text" onPress={() => show("promote")} />
				) : (
					<Button key="Main" kind="main" text="Change post" width="text" onPress={() => show("post")} />
				),
			]}
		>
			<RecordView recruit={recruit} />
		</Page>
	);
}
