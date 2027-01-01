/** The district from above, with the entrance at the bottom and everything the plan puts on it. */

import React from "@rbxts/react";
import { BRASS, IVORY, DIM, ENAMEL, PETROL, STRONG, useSizes } from "client/ui/family/theme";
import {
	boxOnMap,
	GuardIndex,
	guardMark,
	lineOnMap,
	MAP_BLOCKS,
	MapBlock,
	middleOf,
	pieceLock,
	pointOnMap,
} from "shared/defense/editor";
import {
	ALARMS,
	BARRIER_SITES,
	BARRIERS,
	crateSpots,
	FENCE_GATES,
	MOST_BARRIERS,
	planBlocks,
} from "shared/defense/layout";
import { AlarmSite, BarrierSite, DefensePlan } from "shared/defense/plan";
import { usablePlan } from "shared/defense/sheet";
import { assignedTo } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { JEWELRY_SPOT, Rect, SAFE_SPOTS, Spot, TILL_SPOTS } from "shared/world/districtLayout";

/** Later ones are drawn over earlier ones. */
const LAYERS = { street: 1, floor: 2, wall: 3, name: 4, piece: 5, guard: 6, tap: 7 };
const WALLS = Color3.fromRGB(104, 168, 138);
const GRASS = Color3.fromRGB(24, 92, 72);
const STREET = Color3.fromRGB(44, 92, 94);
const VAN = Color3.fromRGB(200, 68, 8);
const FLOOR = Color3.fromRGB(9, 42, 48);

/** Next to the thing they name, clear of posts and patrols. */
const NAMES: ReadonlyArray<readonly [string, Spot]> = [
	["Entrance", { x: 9, z: -7 }],
	["Van", { x: 27, z: -47 }],
	["Clinic", { x: -50, z: -32 }],
	["Gym", { x: 54, z: -35 }],
	["Lane", { x: -87, z: -96 }],
	["Garage", { x: -50, z: -117 }],
	["Till", { x: -58, z: -100 }],
	["Pool hall", { x: 58, z: -68 }],
	["Till", { x: 61, z: -126 }],
	["Safe", { x: 78, z: -107 }],
	["Jewelry", { x: 58, z: -87 }],
	["Warehouse", { x: 0, z: -228 }],
];
/** Above the crates, and above the opening in the fence. */
const CRATES_NAME = { x: -31, z: -214 };
const GATE_NAME_Z = -165;
const BELL_NAMES: Record<AlarmSite, Spot> = {
	"front entrance": { x: 21, z: -79 },
	"garage shutter": { x: -50, z: -78 },
};
/** Beside the post, clear of the patrols that pass it. */
const PERCH_NAMES: Record<DefensePlan["perch"], Spot> = { road: { x: 15, z: -94 }, roof: { x: 0, z: -209 } };
const NAME_WIDTH = 80;

function colorOf({ block, layer }: MapBlock): Color3 {
	if (layer === "floor") return FLOOR;
	if (layer === "street") return block.look === "grass" ? GRASS : STREET;
	return block.look === "van" ? VAN : WALLS;
}

/** Names on the map stay small on every screen, because the map does. */
function useLabel(): number {
	return useSizes().compact ? 12 : 15;
}

interface AreaProps {
	readonly area: Rect;
	readonly color: Color3;
	readonly layer: number;
}

function Area({ area, color, layer }: AreaProps) {
	const { x, y, width, height } = boxOnMap(area);
	return (
		<frame
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromScale(width, height)}
			BackgroundColor3={color}
			BorderSizePixel={0}
			ZIndex={layer}
		>
			<uisizeconstraint MinSize={new Vector2(2, 2)} />
		</frame>
	);
}

interface NameProps {
	readonly text: string;
	readonly at: Spot;
	/** Something the Boss placed, rather than part of the block. */
	readonly placed?: boolean;
}

function Name({ text, at, placed = false }: NameProps) {
	const small = useLabel();
	const { x, y } = pointOnMap(at);
	return (
		<textlabel
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(NAME_WIDTH, small + 2)}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={text}
			TextColor3={placed ? BRASS : IVORY}
			TextSize={small}
			TextStrokeColor3={PETROL}
			TextStrokeTransparency={0.3}
			ZIndex={placed ? LAYERS.piece : LAYERS.name}
		/>
	);
}

function Dot({ at, size, layer }: { readonly at: Spot; readonly size: number; readonly layer: number }) {
	const { x, y } = pointOnMap(at);
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(size, size)}
			BackgroundColor3={IVORY}
			BorderSizePixel={0}
			ZIndex={layer}
		>
			<uicorner CornerRadius={new UDim(0, size)} />
		</frame>
	);
}

/** Everything that never changes, so a tap does not draw it again. */
const Streets = React.memo(() => (
	<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={LAYERS.street}>
		{MAP_BLOCKS.map((each, index) => (
			<Area key={`Block${index}`} area={each.block} color={colorOf(each)} layer={LAYERS[each.layer]} />
		))}
		{[...SAFE_SPOTS, JEWELRY_SPOT, TILL_SPOTS.garage, TILL_SPOTS["pool hall"]].map((at, index) => (
			<Dot key={`Loot${index}`} at={at} size={5} layer={LAYERS.name} />
		))}
		{NAMES.map(([text, at], index) => (
			<Name key={`Name${index}`} text={text} at={at} />
		))}
	</frame>
));

/** Fence, crates, perch and bell, wherever the plan has them. */
function Pieces({ plan, hasPerch }: { readonly plan: DefensePlan; readonly hasPerch: boolean }) {
	const { gate, alarm, bay } = plan;
	const opening = gate !== "open" ? FENCE_GATES[gate] : undefined;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={LAYERS.piece}>
			{planBlocks(plan)
				.filter((block) => block.name === "FreightFence")
				.map((block, index) => (
					<Area key={`Fence${index}`} area={block} color={BRASS} layer={1} />
				))}
			{opening !== undefined && (
				<Name
					key="Gate"
					text="Gate"
					placed={true}
					at={{ x: (opening.from + opening.to) / 2, z: GATE_NAME_Z }}
				/>
			)}
			{crateSpots(plan).map((at, index) => (
				<Dot key={`Crate${index}`} at={at} size={5} layer={1} />
			))}
			<Name key="Crates" text="Crates" at={bay === "far" ? { ...CRATES_NAME, x: -CRATES_NAME.x } : CRATES_NAME} />
			{hasPerch && <Name key="Perch" text="Perch" placed={true} at={PERCH_NAMES[plan.perch]} />}
			{alarm !== undefined && <Area key="Bell" area={ALARMS[alarm]} color={BRASS} layer={1} />}
			{alarm !== undefined && <Bell key="BellName" at={BELL_NAMES[alarm]} />}
		</frame>
	);
}

function Bell({ at }: { readonly at: Spot }) {
	const small = useLabel();
	const { x, y } = pointOnMap(at);
	return (
		<textlabel
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(small * 2.6, small + 3)}
			BackgroundColor3={BRASS}
			BorderSizePixel={0}
			FontFace={STRONG}
			Text="Bell"
			TextColor3={PETROL}
			TextSize={small}
			ZIndex={LAYERS.piece}
		>
			<uicorner CornerRadius={new UDim(0, 4)} />
		</textlabel>
	);
}

interface GuardProps {
	readonly plan: DefensePlan;
	readonly index: GuardIndex;
	readonly state: FamilyState;
}

/** A numbered post, or a walk between two corners. Faint while nobody has the job. */
function Guard({ plan, index, state }: GuardProps) {
	const small = useLabel();
	const { stops, at } = guardMark(plan, index, state.built);
	const faint = assignedTo(state, "guard").size() > index ? 0 : 0.5;
	const line = stops.size() > 1 ? lineOnMap(stops[0], stops[1]) : undefined;
	const { x, y } = pointOnMap(at);
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={LAYERS.guard}>
			{line !== undefined && (
				<frame
					key="Walk"
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromScale(line.x, line.y)}
					Size={new UDim2(line.length, 0, 0, 2)}
					Rotation={line.turn}
					BackgroundColor3={IVORY}
					BackgroundTransparency={faint}
					BorderSizePixel={0}
				/>
			)}
			{line !== undefined &&
				stops.map((stop, each) => <Dot key={`Corner${each}`} at={stop} size={8} layer={1} />)}
			<textlabel
				key="Number"
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(x, y)}
				Size={UDim2.fromOffset(small + 6, small + 6)}
				BackgroundColor3={IVORY}
				BackgroundTransparency={faint}
				BorderSizePixel={0}
				FontFace={STRONG}
				Text={`${index + 1}`}
				TextColor3={PETROL}
				TextSize={small}
				ZIndex={2}
			>
				<uicorner CornerRadius={new UDim(0, small)} />
				<uistroke Color={PETROL} Thickness={1} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
			</textlabel>
		</frame>
	);
}

interface SiteProps {
	readonly site: BarrierSite;
	readonly up: boolean;
	readonly disabled: boolean;
	readonly onTap: () => void;
}

/** A place for a barrier: solid when one stands there. Much larger to tap than it looks. */
function Site({ site, up, disabled, onTap }: SiteProps) {
	const { tap } = useSizes();
	const { area } = BARRIERS[site];
	const { x, y } = pointOnMap(middleOf(area));
	const across = area.x1 - area.x0 > area.z1 - area.z0;
	return (
		<textbutton
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromOffset(tap, tap)}
			BackgroundTransparency={1}
			Active={!disabled}
			Text=""
			ZIndex={LAYERS.tap}
			Event={{
				Activated: () => {
					if (!disabled) onTap();
				},
			}}
		>
			<frame
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={across ? UDim2.fromOffset(24, 10) : UDim2.fromOffset(10, 24)}
				BackgroundColor3={up ? BRASS : PETROL}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0, 3)} />
				<uistroke Color={disabled ? DIM : BRASS} Thickness={2} Transparency={disabled ? 0.5 : 0} />
			</frame>
		</textbutton>
	);
}

interface AreaMapProps {
	readonly plan: DefensePlan;
	readonly state: FamilyState;
	readonly width: number;
	readonly height: number;
	readonly onBarrier: (site: BarrierSite) => void;
}

export function AreaMap({ plan, state, width, height, onBarrier }: AreaMapProps) {
	const shown = usablePlan(state, plan);
	const locked = pieceLock(state, "barriers") !== undefined;
	const allUp = shown.barriers.size() >= MOST_BARRIERS;
	return (
		<frame
			Size={UDim2.fromOffset(width, height)}
			BackgroundColor3={ENAMEL}
			BorderSizePixel={0}
			ClipsDescendants={true}
		>
			<Streets key="Streets" />
			<Pieces key="Pieces" plan={shown} hasPerch={pieceLock(state, "perch") === undefined} />
			<Guard key="First" plan={shown} index={0} state={state} />
			<Guard key="Second" plan={shown} index={1} state={state} />
			{BARRIER_SITES.map((site) => {
				const up = shown.barriers.includes(site);
				return (
					<Site
						key={site}
						site={site}
						up={up}
						disabled={locked || (allUp && !up)}
						onTap={() => onBarrier(site)}
					/>
				);
			})}
		</frame>
	);
}
