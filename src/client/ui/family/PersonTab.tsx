/** One person's file: who they are, where they stand, what they learned, what they carry and what they wear. */

import React, { useState } from "@rbxts/react";
import { PerkView, PromoteView, usePromotion } from "client/ui/family/Attributes";
import { useDesk, useKept } from "client/ui/family/desk";
import { isReady } from "client/ui/family/FamilyTab";
import { FilePage, SheetId } from "client/ui/family/File";
import { KitView } from "client/ui/family/GearParts";
import { Button, Card, Heading, Note } from "client/ui/family/kit";
import { Mirror } from "client/ui/family/Mirror";
import { Page } from "client/ui/family/Page";
import { PostView } from "client/ui/family/PostView";
import { Photo, picture } from "client/ui/family/portrait";
import { Back, Front } from "client/ui/family/RecordView";
import { Side } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { Vigil } from "client/ui/family/Vigil";
import { perkChoice } from "shared/family/crewTraits";
import { firstName, plural } from "shared/family/familyText";
import { Assignment, Recruit } from "shared/family/familyTypes";
import { hasDecision } from "shared/family/home/talk";
import { previewMove } from "shared/family/moves";
import { AttributeId } from "shared/family/people/attributes";

/** "12 promote" opens straight on a page. */
function readPlace(about: string | number | undefined): { readonly id: number; readonly sheet?: SheetId } {
	const [id, sheet] = tostring(about ?? "").split(" ");
	return { id: tonumber(id) ?? 0, sheet: sheet as SheetId | undefined };
}

export function PersonTab() {
	const { view, place } = useDesk();
	const { id, sheet } = readPlace(place.about);
	const recruit = view.state.recruits.find((each) => each.id === id);
	if (recruit === undefined) {
		return (
			<Page title="Nobody here">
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

function File({ recruit, first }: { readonly recruit: Recruit; readonly first?: SheetId }) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const name = firstName(recruit.name);
	const [kept, setSheet] = useKept<SheetId>(`sheet ${recruit.id}`, "record");
	const [opened, setOpened] = useState(first);
	const sheet = opened ?? kept;
	const show = (to: SheetId) => {
		setOpened(undefined);
		setSheet(to);
	};
	const promotion = usePromotion(recruit);
	const [attribute, setAttribute] = useState<AttributeId>("strength");
	const perks = perkChoice(recruit);
	const [perkSide, setPerkSide] = useState(recruit.points === 0 && perks !== undefined);
	const [perk, setPerk] = useState<string>();
	const [post, setPost] = useState<Assignment>(recruit.assignment);
	const [back, turn] = useState(false);
	const ready = isReady(recruit);
	const file = { name: compact ? name : recruit.name, sheet, onSheet: show, ready };

	if (sheet === "style") return <Mirror recruit={recruit} file={file} />;
	if (sheet === "gear") return <KitView who={recruit.id} file={file} />;
	if (sheet === "post") {
		const move = previewMove(state, recruit, post);
		const here = post === recruit.assignment;
		return (
			<FilePage
				{...file}
				why={here ? undefined : move.blocked}
				right={
					!here && (
						<Button
							kind="main"
							sends={true}
							width="text"
							text={`Move ${name}`}
							disabled={move.blocked !== undefined}
							onPress={() => send({ kind: "assign", id: recruit.id, to: post })}
						/>
					)
				}
			>
				<PostView recruit={recruit} picked={post} onPick={setPost} />
			</FilePage>
		);
	}
	if (sheet === "promote") {
		const onPerks = perkSide && perks !== undefined;
		const chosen = perks?.find((each) => each.id === perk) ?? perks?.[0];
		return (
			<FilePage
				{...file}
				left={
					!onPerks &&
					promotion.used > 0 && <Button text="Undo" width="text" onPress={() => promotion.setSpend({})} />
				}
				right={[
					perks !== undefined && (
						<Button
							key="Side"
							text={onPerks ? "Attributes" : "Choose a perk"}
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
						recruit.points > 0 && (
							<Button
								key="Train"
								kind="main"
								sends={true}
								width="text"
								text={
									promotion.used > 0
										? `Confirm ${plural(promotion.used, "point")}`
										: "Add a point first"
								}
								disabled={promotion.used === 0}
								onPress={() => {
									send({ kind: "train", id: recruit.id, spend: promotion.plan });
									promotion.setSpend({});
								}}
							/>
						)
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
			</FilePage>
		);
	}
	return (
		<FilePage
			{...file}
			beside={<Photo look={recruit.look} person={picture(recruit)} zoom={0.98} />}
			left={
				<Button
					key="Turn"
					text={back ? "Turn it back" : "Turn it over"}
					width="text"
					onPress={() => turn(!back)}
				/>
			}
			right={[
				<Button
					key="Talk"
					kind={hasDecision(state, recruit) ? "picked" : "plain"}
					text={`Talk to ${name}`}
					width="text"
					onPress={() => send({ kind: "talk", id: recruit.id })}
				/>,
				ready ? (
					<Button
						key="Main"
						kind="main"
						text={`Promote ${name}`}
						width="text"
						onPress={() => show("promote")}
					/>
				) : (
					<Button key="Main" kind="main" text="Change post" width="text" onPress={() => show("post")} />
				),
			]}
		>
			{back ? (
				<Back key="Back" recruit={recruit} />
			) : (
				<Front key="Front" recruit={recruit} onPost={() => show("post")} />
			)}
		</FilePage>
	);
}
