/**
 * A player brings their own head. If Roblox made it to move, it understands
 * fifty named muscles instead of our bones, and this is the translation.
 */

import { FacePose } from "shared/face/pose";

type Side = "Left" | "Right";
type Muscle =
	| "BrowLowerer"
	| "InnerBrowRaiser"
	| "OuterBrowRaiser"
	| "EyeClosed"
	| "EyeUpperLidRaiser"
	| "CheekRaiser"
	| "LipCornerPuller"
	| "LipCornerDown"
	| "LipStretcher"
	| "UpperLipRaiser";
/** Properties of a FaceControls. */
export type OwnHead =
	| `${Side}${Muscle}`
	| "EyesLookLeft"
	| "EyesLookRight"
	| "EyesLookUp"
	| "EyesLookDown"
	| "JawDrop"
	| "Pucker"
	| "LipsTogether";

const share = (value: number) => math.clamp(value, 0, 1);

export function facsOf(pose: FacePose): Record<OwnHead, number> {
	const out = {} as Record<OwnHead, number>;
	for (const side of ["Left", "Right"] as const) {
		const way = side === "Left" ? 1 : -1;
		const tilt = pose.browTilt * way;
		const wink = side === "Left" ? pose.wink : 0;
		const corner = pose.smile + pose.skew * way * 0.6;
		out[`${side}BrowLowerer`] = share(-(pose.browIn + tilt * 0.35));
		out[`${side}InnerBrowRaiser`] = share(pose.browIn + tilt * 0.35);
		out[`${side}OuterBrowRaiser`] = share(pose.browOut * 0.6 + pose.browMid * 0.4 + tilt * 0.6);
		// Shut by both lids is not shut twice.
		out[`${side}EyeClosed`] = share(math.max(pose.shut, pose.squint * 0.9) + wink);
		out[`${side}EyeUpperLidRaiser`] = share(-pose.shut * 3);
		out[`${side}CheekRaiser`] = share(pose.squint);
		out[`${side}LipCornerPuller`] = share(corner);
		out[`${side}LipCornerDown`] = share(-corner);
		out[`${side}LipStretcher`] = share(pose.wide * 0.7);
		out[`${side}UpperLipRaiser`] = share(pose.lip);
	}
	out.EyesLookLeft = share(pose.lookX);
	out.EyesLookRight = share(-pose.lookX);
	out.EyesLookUp = share(pose.lookY);
	out.EyesLookDown = share(-pose.lookY);
	out.JawDrop = share(pose.open * 0.8);
	out.Pucker = share(-pose.wide);
	out.LipsTogether = 0;
	return out;
}
