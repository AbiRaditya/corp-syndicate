/** Somebody's file: them on a small stage under a lamp, and beside it the five sheets about them, always in the same order. */

import React from "@rbxts/react";
import { Panel } from "client/ui/family/enamel";
import { inOrder, Items, Text } from "client/ui/family/kit";
import { Dispatch, useDeskArea } from "client/ui/family/Page";
import { picture, Stage } from "client/ui/family/portrait";
import { Tab } from "client/ui/family/Tabs";
import { useSizes } from "client/ui/family/theme";
import { Recruit } from "shared/family/familyTypes";

export type SheetId = "record" | "post" | "promote" | "gear" | "style";
const SHEETS: ReadonlyArray<{ readonly id: SheetId; readonly title: string }> = [
	{ id: "record", title: "Record" },
	{ id: "post", title: "Post" },
	{ id: "promote", title: "Promote" },
	{ id: "gear", title: "Gear" },
	{ id: "style", title: "Clothes" },
];

/** What every sheet of the same file passes on. */
export interface FileProps {
	readonly recruit: Recruit;
	readonly sheet: SheetId;
	readonly onSheet: (to: SheetId) => void;
	/** They can be promoted. */
	readonly ready: boolean;
}

interface FilePageProps extends FileProps {
	/** Somebody else than how they look now, such as in front of the mirror. */
	readonly stage?: React.Element;
	/** Needs the whole width of a phone, so the stage steps aside there. */
	readonly wide?: boolean;
	readonly left?: Items;
	readonly right?: Items;
	readonly why?: string;
	readonly caution?: string;
	readonly note?: string;
	readonly children?: React.ReactNode;
}

export function FilePage(props: FilePageProps) {
	const { recruit, sheet, onSheet, ready, stage, wide = false, left, right, why, caution, note, children } = props;
	const { compact, narrow, tap, body, gap, pad, small } = useSizes();
	const area = useDeskArea();
	const staged = !(wide && compact);
	const share = staged ? (compact ? (narrow ? 0.26 : 0.29) : 0.38) : 0;
	const aside = staged ? math.floor(area.wide * share) + gap : 0;
	const edge = pad + (compact ? -2 : 4);
	const across = area.wide - aside - edge * 2;
	const warned = why ?? caution;
	const said = warned ?? note;
	const top = tap + (compact ? 4 : 10);
	const foot = tap + (compact ? 6 : 12) + (said !== undefined ? small + 5 : 0);
	const between = compact ? 4 : 8;
	return (
		<frame Position={area.position} Size={area.size} BackgroundTransparency={1}>
			{staged && (
				<frame key="Stage" Size={new UDim2(share, 0, 1, 0)} BackgroundTransparency={1}>
					{stage ?? <Stage person={picture(recruit)} />}
				</frame>
			)}
			<Panel key="File" position={UDim2.fromOffset(aside, 0)} size={new UDim2(1, -aside, 1, 0)} opens={true}>
				<frame
					key="Sheets"
					Position={UDim2.fromOffset(edge, edge - 2)}
					Size={new UDim2(1, -edge * 2, 0, tap)}
					BackgroundTransparency={1}
				>
					<uilistlayout
						FillDirection={Enum.FillDirection.Horizontal}
						SortOrder={Enum.SortOrder.LayoutOrder}
						Padding={new UDim(0, between)}
					/>
					{inOrder(
						SHEETS.map(({ id, title }) => (
							<Tab
								key={id}
								view={{ id, title, mark: id === "promote" && ready }}
								on={id === sheet}
								size={compact ? body - 3 : body - 1}
								side={compact ? 4 : 10}
								tall={compact ? 32 : 40}
								rimmed={true}
								width={new UDim(1 / SHEETS.size(), (-between * (SHEETS.size() - 1)) / SHEETS.size())}
								onPress={() => onSheet(id)}
							/>
						)),
					)}
				</frame>
				<frame
					key="Sheet"
					Position={UDim2.fromOffset(edge, edge + top)}
					Size={new UDim2(1, -edge * 2, 1, -edge * 2 - top - foot)}
					BackgroundTransparency={1}
				>
					{children}
				</frame>
				{said !== undefined && (
					<frame
						key="Said"
						AnchorPoint={new Vector2(0, 1)}
						Position={new UDim2(0, edge, 1, -edge - tap - 3)}
						Size={new UDim2(1, -edge * 2, 0, small + 2)}
						BackgroundTransparency={1}
					>
						<Text
							text={said}
							size="small"
							face={warned !== undefined ? "strong" : "body"}
							tone={warned !== undefined ? "bad" : "faded"}
							right={true}
							cut={true}
						/>
					</frame>
				)}
				<frame
					key="Foot"
					AnchorPoint={new Vector2(0, 1)}
					Position={new UDim2(0, edge, 1, -edge + 2)}
					Size={new UDim2(1, -edge * 2, 0, tap)}
					BackgroundTransparency={1}
					ZIndex={5}
				>
					<Dispatch left={left} right={right} room={across} />
				</frame>
			</Panel>
		</frame>
	);
}
