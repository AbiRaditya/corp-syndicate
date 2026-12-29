/** The old desk phone, drawn from a few plain shapes. */

import React from "@rbxts/react";
import { Placed } from "client/ui/family/kit";
import { Box } from "client/ui/family/Room";
import { BRASS, CREAM, INK, LIP } from "client/ui/family/theme";

const BAKELITE = Color3.fromRGB(28, 24, 26);

export function Phone({ size, order }: { readonly size: number } & Placed) {
	return (
		<frame LayoutOrder={order} Size={UDim2.fromOffset(size, size)} BackgroundColor3={LIP} BorderSizePixel={0}>
			<uicorner CornerRadius={new UDim(0, 5)} />
			<uigradient
				Rotation={70}
				Color={new ColorSequence(Color3.fromRGB(255, 220, 170), Color3.fromRGB(110, 110, 110))}
			/>
			<Box x={0.16} y={0.44} width={0.68} height={0.4} color={BAKELITE} radius={0.2} />
			<Box x={0.24} y={0.36} width={0.52} height={0.2} color={BAKELITE} radius={0.2} />
			<Box x={0.08} y={0.16} width={0.84} height={0.15} color={BAKELITE} radius={0.5} layer={2} />
			<Box x={0.06} y={0.18} width={0.22} height={0.22} color={BAKELITE} radius={0.35} layer={2} />
			<Box x={0.72} y={0.18} width={0.22} height={0.22} color={BAKELITE} radius={0.35} layer={2} />
			<Box x={0.34} y={0.46} width={0.32} height={0.32} color={CREAM} radius={0.5} layer={3}>
				<Box x={0.2} y={0.2} width={0.6} height={0.6} color={BRASS} radius={0.5} />
				<Box x={0.38} y={0.38} width={0.24} height={0.24} color={INK} radius={0.5} />
			</Box>
		</frame>
	);
}
