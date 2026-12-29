/** One line of a list to choose from. The picked one glows, with brass down its left side. */

import React from "@rbxts/react";
import { Beside, Heading, Items, Note, Outline, Pad, Placed, Round, Sheen, Stack, Text } from "client/ui/family/kit";
import { BRASS, EDGE, GLOW, HEADING, PANEL, STRONG, Tone, useSizes, useSurface } from "client/ui/family/theme";

/** A brass edge, then lamp light fading to the right. */
const LIT = new ColorSequence([
	new ColorSequenceKeypoint(0, BRASS),
	new ColorSequenceKeypoint(0.012, BRASS),
	new ColorSequenceKeypoint(0.0125, GLOW),
	new ColorSequenceKeypoint(1, Color3.fromRGB(42, 47, 40)),
]);
/** A price this long is written smaller. */
const LONG_VALUE = 8;

interface PickProps extends Placed {
	readonly title: string;
	readonly note?: string;
	readonly noteTone?: Tone;
	/** A price or a state, on the right. */
	readonly value?: string;
	readonly valueTone?: Tone;
	readonly picked?: boolean;
	/** Something small on the left: a face, or a patch of color. */
	readonly side?: React.Element;
	readonly sideWidth?: number;
	/** Fits more on a screen. */
	readonly slim?: boolean;
	readonly children?: Items;
	readonly onPress: () => void;
}

export function Pick(props: PickProps) {
	const { title, note, noteTone, value, valueTone = "accent", picked = false, side, sideWidth = 0 } = props;
	const { slim = false, children, onPress, order } = props;
	const { compact, pad, tap } = useSizes();
	const words = [
		<Stack key="Words" gap={compact ? 0 : 2}>
			{slim ? <Text text={title} face="strong" /> : <Heading text={title} />}
			{note !== undefined && <Note text={note} tone={noteTone} />}
			{children}
		</Stack>,
	];
	const priced =
		value !== undefined ? (
			<Beside after={true} sideWidth={compact ? 78 : 130} side={<Value text={value} tone={valueTone} />}>
				{words}
			</Beside>
		) : (
			words[0]
		);
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={picked ? new Color3(1, 1, 1) : PANEL}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onPress }}
		>
			<uisizeconstraint MinSize={new Vector2(0, tap)} />
			<Round radius={4} />
			{picked ? <uigradient Color={LIT} /> : <Sheen rotation={0} />}
			<Outline color={picked ? BRASS : EDGE.Lerp(PANEL, 0.3)} />
			<Pad x={compact ? pad + 2 : pad + 4} y={compact ? 6 : slim ? 8 : 12} />
			<uilistlayout VerticalAlignment={Enum.VerticalAlignment.Center} />
			{side !== undefined ? (
				<Beside sideWidth={sideWidth} side={side}>
					{priced}
				</Beside>
			) : (
				priced
			)}
		</textbutton>
	);
}

function Value({ text, tone }: { readonly text: string; readonly tone: Tone }) {
	const { small, heading } = useSizes();
	const surface = useSurface();
	const long = text.size() > LONG_VALUE;
	return (
		<textlabel
			Size={UDim2.fromScale(1, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			FontFace={long ? STRONG : HEADING}
			Text={text}
			TextColor3={surface[tone]}
			TextSize={long ? small : heading}
			TextWrapped={true}
			TextXAlignment={Enum.TextXAlignment.Right}
		/>
	);
}
