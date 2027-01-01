/** The rail and the rolls of cloth in the dressing room: one round window for every cut, and one round patch for every color. */

import React from "@rbxts/react";
import { Icon, Rim, Tick } from "client/ui/family/enamel";
import { Placed } from "client/ui/family/kit";
import { Likeness, Pictured } from "client/ui/family/portrait";
import { BRASS, DIM, ENAMEL, GAUGE, IVORY, NIGHT, PETROL, useSizes } from "client/ui/family/theme";
import { playTune } from "client/ui/tunes";

/** How a cut is looked at: the head, or some height of all of them. */
export interface View {
	readonly whole: boolean;
	readonly zoom: number;
	readonly high?: number;
}

export interface Cut {
	readonly id: string;
	readonly title: string;
	/** The rank it takes, while they do not have it. */
	readonly lock?: string;
	/** Them, with this on. */
	readonly person: Pictured;
}

interface RailProps extends Placed {
	readonly cuts: ReadonlyArray<Cut>;
	readonly picked: string;
	readonly view: View;
	/** How large a window is. */
	readonly size: number;
	readonly onPick: (id: string) => void;
}

/** How many windows beside the visible ones are already filled, so nothing is empty while it is swept past. */
const AHEAD = 1;

/** Every cut of one piece, worn. Only the windows in sight are filled, or a phone would dress fifteen people at once. */
export function Rail({ cuts, picked, view, size, onPick, order }: RailProps) {
	const { compact, body, gap, zoom } = useSizes();
	const rail = React.useRef<ScrollingFrame>();
	const step = size + gap + (compact ? 4 : 10);
	const at = math.max(
		0,
		cuts.findIndex((each) => each.id === picked),
	);
	const [from, setFrom] = React.useState(at);
	const [fits, setFits] = React.useState(3);
	const text = compact ? body - 2 : body - 1;
	const plate = text + (compact ? 8 : 12);
	const look = () => {
		const frame = rail.current;
		if (frame === undefined) return;
		setFrom(math.max(0, math.floor(frame.CanvasPosition.X / zoom / step)));
		setFits(math.ceil(frame.AbsoluteSize.X / zoom / step) + 1);
	};
	React.useEffect(() => {
		// Begin where the worn one is, with the one before it in sight.
		const thread = task.delay(0.05, () => {
			if (rail.current !== undefined)
				rail.current.CanvasPosition = new Vector2(math.max(0, at - 1) * step * zoom, 0);
			look();
		});
		return () => task.cancel(thread);
	}, []);
	return (
		<scrollingframe
			ref={rail}
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, size + math.floor(plate * 0.7) + 8)}
			BackgroundTransparency={1}
			BorderSizePixel={0}
			ScrollBarThickness={3}
			ScrollBarImageColor3={BRASS}
			ScrollingDirection={Enum.ScrollingDirection.X}
			CanvasSize={UDim2.fromOffset(cuts.size() * step, 0)}
			Change={{ CanvasPosition: look, AbsoluteSize: look }}
		>
			{cuts.map(({ id, title, lock, person }, index) => {
				const on = id === picked;
				const near = index >= from - AHEAD && index <= from + fits + AHEAD;
				return (
					<textbutton
						key={id}
						Position={UDim2.fromOffset(index * step + 3, 3)}
						Size={UDim2.fromOffset(size, size + math.floor(plate * 0.6))}
						BackgroundTransparency={1}
						AutoButtonColor={false}
						Text=""
						Active={lock === undefined}
						Event={{
							Activated: () => {
								if (lock !== undefined || on) return;
								playTune("brush");
								onPick(id);
							},
						}}
					>
						<frame
							key="Window"
							Size={UDim2.fromOffset(size, size)}
							BackgroundColor3={ENAMEL}
							BorderSizePixel={0}
						>
							<Rim color={on ? BRASS : IVORY} thick={on ? 4 : 2} />
							{near && <Likeness person={person} grey={lock !== undefined} behind={ENAMEL} {...view} />}
							{on && <Tick key="Tick" size={compact ? 22 : 30} position={UDim2.fromScale(0.87, 0.8)} />}
							{lock !== undefined && (
								<Icon
									key="Lock"
									name="lock"
									size={compact ? 22 : 30}
									behind={ENAMEL}
									anchor={new Vector2(0.5, 0.5)}
									position={UDim2.fromScale(0.5, 0.42)}
								/>
							)}
						</frame>
						<textlabel
							key="Name"
							AnchorPoint={new Vector2(0.5, 1)}
							Position={UDim2.fromScale(0.5, 1)}
							Size={new UDim2(1, compact ? 6 : 0, 0, plate)}
							BackgroundColor3={PETROL}
							BorderSizePixel={0}
							FontFace={GAUGE}
							Text={lock !== undefined ? lock : title}
							TextColor3={lock !== undefined ? DIM : IVORY}
							TextSize={text}
							TextTruncate={Enum.TextTruncate.AtEnd}
							ZIndex={3}
						>
							<uipadding PaddingLeft={new UDim(0, 6)} PaddingRight={new UDim(0, 6)} />
							<Rim color={on ? BRASS : IVORY} thick={1.5} />
						</textlabel>
					</textbutton>
				);
			})}
		</scrollingframe>
	);
}

interface ClothProps extends Placed {
	readonly color: Color3;
	readonly picked: boolean;
	readonly onPress: () => void;
}

/** A round patch cut from the roll. */
export function Cloth({ color, picked, onPress, order }: ClothProps) {
	const { tap, compact } = useSizes();
	const size = compact ? 34 : 42;
	return (
		<textbutton
			LayoutOrder={order}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("brush");
					onPress();
				},
			}}
		>
			<frame
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={UDim2.fromOffset(size, size)}
				BackgroundColor3={color}
				BorderSizePixel={0}
			>
				<Rim color={picked ? BRASS : IVORY} thick={picked ? 3 : 1.5} />
				{picked && <Tick size={18} />}
			</frame>
		</textbutton>
	);
}

interface RollProps extends Placed {
	readonly name: string;
	readonly colors: ReadonlyArray<{ readonly id: string; readonly color: Color3 }>;
	readonly picked: string;
	readonly onPick: (id: string) => void;
}

/** What it is made of, in one line that can be swept sideways. */
export function Roll({ name, colors, picked, onPick, order }: RollProps) {
	const { tap, compact, body } = useSizes();
	const label = compact ? 58 : 92;
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, tap)} BackgroundTransparency={1}>
			<textlabel
				key="Name"
				Size={new UDim2(0, label - 10, 1, 0)}
				BackgroundTransparency={1}
				FontFace={GAUGE}
				Text={name}
				TextColor3={IVORY}
				TextSize={compact ? body - 1 : body}
				TextXAlignment={Enum.TextXAlignment.Left}
			/>
			<frame
				key="Line"
				Position={new UDim2(0, label - 6, 0.2, 0)}
				Size={new UDim2(0, 1, 0.6, 0)}
				BackgroundColor3={IVORY}
				BackgroundTransparency={0.4}
				BorderSizePixel={0}
			/>
			<scrollingframe
				key="Colors"
				Position={UDim2.fromOffset(label, 0)}
				Size={new UDim2(1, -label, 1, 0)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={2}
				ScrollBarImageColor3={NIGHT}
				ScrollingDirection={Enum.ScrollingDirection.X}
				CanvasSize={UDim2.fromOffset(colors.size() * (tap + 2), 0)}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, 2)}
				/>
				{colors.map(({ id, color }, index) => (
					<Cloth key={id} order={index} color={color} picked={id === picked} onPress={() => onPick(id)} />
				))}
			</scrollingframe>
		</frame>
	);
}
