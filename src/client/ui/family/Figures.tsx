/** Price lists and results: what each line is for on the left, how much on the right. */

import React from "@rbxts/react";
import { Beside, Placed, Stack, Text } from "client/ui/family/kit";
import { GOLD, LIGHT, useSizes, WARNING } from "client/ui/family/theme";
import { Figure } from "shared/raid/raidText";

const TONES = { good: GOLD, bad: WARNING };

function Line({ line, order }: { readonly line: Figure } & Placed) {
	const { compact, small } = useSizes();
	const amount = (
		<textlabel
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			Font={Enum.Font.GothamBold}
			Text={line.amount}
			TextColor3={line.tone !== undefined ? TONES[line.tone] : LIGHT}
			TextSize={small}
			TextXAlignment={Enum.TextXAlignment.Right}
		/>
	);
	return (
		<Beside order={order} after={true} sideWidth={compact ? 84 : 110} side={amount}>
			<Text size="small" light={line.sum !== true} text={line.label} />
		</Beside>
	);
}

export function Figures({ lines, order }: { readonly lines: ReadonlyArray<Figure> } & Placed) {
	return (
		<Stack order={order} gap={4}>
			{lines.map((line) => (
				<Line key={line.label} line={line} />
			))}
		</Stack>
	);
}
