/** Somebody's file: the index tabs along its top edge, in the same place on every sheet, and who it is about beside them. */

import React from "@rbxts/react";
import { inOrder, Items, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { HEADING, MANILA, PAPER, RED, useSizes } from "client/ui/family/theme";

export type SheetId = "record" | "post" | "promote" | "gear" | "style";
const SHEETS: ReadonlyArray<{ readonly id: SheetId; readonly title: string }> = [
	{ id: "record", title: "Record" },
	{ id: "post", title: "Post" },
	{ id: "promote", title: "Promote" },
	{ id: "gear", title: "Gear" },
	{ id: "style", title: "Clothes" },
];
/** A tab further back in the drawer. */
const BEHIND = Color3.fromRGB(196, 172, 128);

/** What every sheet of the same file passes on. */
export interface FileProps {
	readonly name: string;
	readonly sheet: SheetId;
	readonly onSheet: (to: SheetId) => void;
	/** They can be promoted. */
	readonly ready: boolean;
}

interface FilePageProps extends FileProps {
	/** Hangs beside the file, as tall as the page. Without it, their name stands there. */
	readonly beside?: React.Element;
	readonly left?: Items;
	readonly right?: Items;
	readonly why?: string;
	readonly caution?: string;
	readonly note?: string;
	readonly children?: React.ReactNode;
}

export function FilePage(props: FilePageProps) {
	const { name, sheet, onSheet, ready, beside, left, right, why, caution, note, children } = props;
	const { compact, narrow, tap, body, gap, title } = useSizes();
	const share = compact ? (narrow ? 0.24 : 0.27) : 0.34;
	const room = gap + (compact ? 4 : 14);
	const start = new UDim2(share, room, 0, 0);
	const size = compact ? body : body + 2;
	return (
		<Page left={left} right={right} why={why} caution={caution} note={note}>
			{beside !== undefined ? (
				<frame key="Beside" Size={UDim2.fromScale(share, 1)} BackgroundTransparency={1}>
					{beside}
				</frame>
			) : (
				<frame key="Name" Size={new UDim2(share, 0, 0, tap)} BackgroundTransparency={1}>
					<Text text={name} face="heading" size={title} cut={true} />
				</frame>
			)}
			<frame
				key="Tabs"
				Position={start}
				Size={new UDim2(1 - share, -room, 0, tap)}
				BackgroundTransparency={1}
				ZIndex={2}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					VerticalAlignment={Enum.VerticalAlignment.Bottom}
					Padding={new UDim(0, 3)}
				/>
				{inOrder(
					SHEETS.map(({ id, title: word }) => {
						const on = id === sheet;
						return (
							<textbutton
								key={id}
								Size={
									new UDim2(
										1 / SHEETS.size(),
										(-3 * (SHEETS.size() - 1)) / SHEETS.size(),
										0,
										on ? tap : tap - 3,
									)
								}
								BackgroundColor3={on ? MANILA : BEHIND}
								BorderSizePixel={0}
								FontFace={HEADING}
								Text={word}
								TextColor3={on ? PAPER.text : Color3.fromRGB(64, 48, 32)}
								TextSize={size}
								Event={{ Activated: () => onSheet(id) }}
							>
								<uicorner
									TopLeftRadius={new UDim(0, 7)}
									TopRightRadius={new UDim(0, 7)}
									BottomLeftRadius={new UDim(0, 0)}
									BottomRightRadius={new UDim(0, 0)}
								/>
								<uipadding PaddingTop={new UDim(0, 4)} />
								{id === "promote" && ready && (
									<frame
										key="Pin"
										AnchorPoint={new Vector2(1, 0)}
										Position={new UDim2(1, -7, 0, 4)}
										Size={UDim2.fromOffset(8, 8)}
										BackgroundColor3={RED}
										BorderSizePixel={0}
									>
										<uicorner CornerRadius={new UDim(0.5, 0)} />
									</frame>
								)}
							</textbutton>
						);
					}),
				)}
			</frame>
			{beside === undefined && (
				<frame
					key="Edge"
					Position={UDim2.fromOffset(0, tap)}
					Size={new UDim2(1, 0, 0, 4)}
					BackgroundColor3={MANILA}
					BorderSizePixel={0}
				/>
			)}
			<frame
				key="Sheet"
				Position={
					beside !== undefined ? start.add(UDim2.fromOffset(0, tap)) : UDim2.fromOffset(0, tap + gap + 4)
				}
				Size={beside !== undefined ? new UDim2(1 - share, -room, 1, -tap) : new UDim2(1, 0, 1, -tap - gap - 4)}
				BackgroundTransparency={1}
			>
				{children}
			</frame>
		</Page>
	);
}
