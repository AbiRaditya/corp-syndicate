/** One line of a list to choose from. The picked one lies on top, with the Boss's pencil down its left side. */

import React from "@rbxts/react";
import { Beside, Heading, Items, Note, On, Pad, Placed, Shadow, Stack, Text } from "client/ui/family/kit";
import { MANILA, PAPER, RED, Tone, useSizes, useSurface } from "client/ui/family/theme";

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
		<On surface={picked ? PAPER : surface}>
			<textbutton
				LayoutOrder={order}
				Size={UDim2.fromScale(1, 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundColor3={surface.dark ? MANILA : PAPER.track}
				BackgroundTransparency={picked ? 0 : 1}
				BorderSizePixel={0}
				Text=""
				Event={{ Activated: onPress }}
			>
				<uisizeconstraint MinSize={new Vector2(0, tap)} />
				{picked && surface.dark && <Shadow near={true} />}
				<frame
					key="Mark"
					AnchorPoint={new Vector2(0, 1)}
					Position={UDim2.fromScale(0, 1)}
					Size={picked ? new UDim2(0, 5, 1, 0) : new UDim2(1, 0, 0, 1)}
					BackgroundColor3={picked ? RED : surface.line}
					BackgroundTransparency={picked ? 0 : 0.5}
					BorderSizePixel={0}
				/>
				<frame
					key="Words"
					Size={UDim2.fromScale(1, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
				>
					<Pad x={compact ? pad : pad - 4} y={compact ? 7 : slim ? 8 : 12} />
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
		<Text
			text={text}
			tone={tone}
			face={long ? "strong" : "heading"}
			size={long ? "small" : "heading"}
			right={true}
		/>
	);
}
