/** One line of a list to choose from: a capsule of its own. The picked one is lit, and carries a tick. */

import React from "@rbxts/react";
import { Rim, Tick } from "client/ui/family/enamel";
import { Beside, Heading, Items, Note, On, Pad, Placed, Stack, Text } from "client/ui/family/kit";
import { BRASS, ENAMEL, IGNITION, IVORY, LIT, Tone, useSizes, useSurface } from "client/ui/family/theme";
import { playTune } from "client/ui/tunes";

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
	const { picked = false, side, sideWidth = 0, slim = false, onPress, order } = props;
	const { compact, pad, tap } = useSizes();
	const surface = useSurface();
	return (
		<On surface={picked ? LIT : surface}>
			<textbutton
				LayoutOrder={order}
				Size={UDim2.fromScale(1, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundColor3={picked ? IGNITION : ENAMEL}
				BackgroundTransparency={picked ? 0 : 0.62}
				BorderSizePixel={0}
				AutoButtonColor={false}
				Text=""
				Event={{
					Activated: () => {
						playTune("click");
						onPress();
					},
				}}
			>
				<uisizeconstraint MinSize={new Vector2(0, tap)} />
				<Rim
					key="Rim"
					radius={compact ? 14 : 18}
					color={picked ? BRASS : IVORY.Lerp(ENAMEL, 0.45)}
					thick={picked ? 2 : 1}
				/>
				{picked && <Tick key="Tick" size={compact ? 18 : 22} position={new UDim2(1, -8, 0, 4)} />}
				<frame
					key="Words"
					Size={UDim2.fromScale(1, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					{/* A title alone stands in the middle of the smallest row. */}
					<uisizeconstraint MinSize={new Vector2(0, tap)} />
					<uilistlayout VerticalAlignment={Enum.VerticalAlignment.Center} />
					<Pad x={pad} y={compact ? 7 : slim ? 9 : 12} />
					{side !== undefined ? (
						<Beside sideWidth={sideWidth} side={side}>
							<Words {...props} />
						</Beside>
					) : (
						<Words {...props} />
					)}
				</frame>
			</textbutton>
		</On>
	);
}

function Words({ title, note, noteTone, value, valueTone = "accent", slim, children }: PickProps) {
	const { compact } = useSizes();
	const words = (
		<Stack key="Words" gap={compact ? 0 : 2}>
			{slim === true ? <Text text={title} face="strong" /> : <Heading text={title} />}
			{note !== undefined && <Note text={note} tone={noteTone} />}
			{children}
		</Stack>
	);
	if (value === undefined) return words;
	return (
		<Beside after={true} sideWidth={compact ? 70 : 110} side={<Value text={value} tone={valueTone} />}>
			{words}
		</Beside>
	);
}

function Value({ text, tone }: { readonly text: string; readonly tone: Tone }) {
	const long = text.size() > LONG_VALUE;
	return (
		<Text text={text} tone={tone} face={long ? "strong" : "gauge"} size={long ? "small" : "heading"} right={true} />
	);
}
