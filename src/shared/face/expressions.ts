/** Everything a face can say without a word. The same list serves the street, the pool hall and the cinematics. */

import { AT_REST, face, FacePose } from "shared/face/pose";

export type ExpressionId =
	| "calm"
	| "angry"
	| "hurt"
	| "laugh"
	| "smile"
	| "smirk"
	| "proud"
	| "surprised"
	| "scared"
	| "worried"
	| "sad"
	| "suspicious"
	| "thinking"
	| "disgusted"
	| "determined"
	| "straining"
	| "bored"
	| "tired"
	| "asleep"
	| "knocked out"
	| "wink";

export const EXPRESSIONS: Record<ExpressionId, FacePose> = {
	calm: AT_REST,
	angry: face({
		browIn: -0.95,
		browMid: -0.5,
		browOut: 0.3,
		shut: 0.26,
		squint: 0.16,
		smile: -0.35,
		wide: 0.15,
		open: 0.24,
		lip: 0.5,
		teeth: 1,
	}),
	hurt: face({
		browIn: 0.5,
		browMid: -0.3,
		browOut: -0.75,
		shut: 0.34,
		squint: 0.3,
		wink: 0.66,
		smile: -0.6,
		wide: 0.3,
		open: 0.26,
		lip: 0.35,
		teeth: 0.9,
		skew: -0.4,
	}),
	laugh: face({
		browIn: 0.5,
		browMid: 0.85,
		browOut: 0.35,
		shut: 0.06,
		squint: 0.94,
		smile: 0.95,
		wide: 0.45,
		open: 0.9,
		teeth: 0.3,
		tongue: 0.4,
	}),
	smile: face({ browIn: 0.15, browMid: 0.35, browOut: 0.1, squint: 0.24, smile: 0.8, wide: 0.3 }),
	smirk: face({ browIn: -0.15, browTilt: 0.8, shut: 0.16, squint: 0.12, smile: 0.3, wide: 0.1, skew: 0.75 }),
	proud: face({ browIn: 0.1, browMid: 0.3, browOut: 0.3, shut: 0.32, lookY: 0.3, smile: 0.5, wide: 0.1 }),
	surprised: face({ browIn: 1, browMid: 1.15, browOut: 0.8, shut: -0.24, wide: -0.55, open: 0.62, tongue: 0.25 }),
	scared: face({
		browIn: 1.2,
		browMid: 0.6,
		browOut: -0.1,
		shut: -0.26,
		smile: -0.55,
		wide: 0.45,
		open: 0.42,
		lip: 0.2,
		teeth: 0.8,
	}),
	worried: face({ browIn: 0.95, browMid: 0.3, browOut: -0.45, smile: -0.4, wide: -0.15 }),
	sad: face({ browIn: 0.9, browMid: 0, browOut: -0.7, shut: 0.36, lookY: -0.7, smile: -0.75, wide: -0.1 }),
	suspicious: face({
		browIn: -0.5,
		browMid: -0.3,
		browTilt: 0.7,
		shut: 0.36,
		squint: 0.34,
		smile: -0.2,
		wide: -0.15,
		skew: 0.2,
	}),
	thinking: face({
		browIn: -0.25,
		browTilt: -0.65,
		shut: 0.1,
		lookX: 0.8,
		lookY: 0.8,
		smile: -0.15,
		wide: -0.4,
		skew: 0.5,
	}),
	disgusted: face({
		browIn: -0.7,
		browMid: -0.35,
		shut: 0.36,
		squint: 0.42,
		smile: -0.7,
		wide: 0.1,
		lip: 0.55,
		open: 0.06,
		teeth: 1,
		skew: 0.3,
	}),
	determined: face({
		browIn: -0.75,
		browMid: -0.45,
		browOut: 0.15,
		shut: 0.22,
		squint: 0.12,
		smile: -0.12,
		wide: 0.12,
	}),
	straining: face({
		browIn: -0.9,
		browMid: -0.7,
		browOut: -0.3,
		shut: 0.55,
		squint: 0.42,
		smile: -0.35,
		wide: 0.5,
		open: 0.3,
		lip: 0.5,
		teeth: 1,
	}),
	bored: face({ browMid: 0.1, browOut: -0.15, shut: 0.46, lookX: -0.5, smile: -0.15, skew: -0.25 }),
	tired: face({ browIn: 0.3, browOut: -0.3, shut: 0.58, lookY: -0.3, smile: -0.2 }),
	asleep: face({ browIn: 0.2, browMid: 0.15, browOut: -0.1, shut: 1, wide: -0.35, open: 0.16 }),
	"knocked out": face({
		browIn: 0.6,
		browMid: 0.4,
		browOut: -0.2,
		shut: 1,
		smile: -0.25,
		open: 0.34,
		tongue: 0.5,
		skew: -0.5,
	}),
	wink: face({ browIn: 0.2, browMid: 0.3, browTilt: -0.5, wink: 1, smile: 0.6, wide: 0.15, skew: 0.5 }),
};

export function isExpression(value: unknown): value is ExpressionId {
	return typeIs(value, "string") && value in EXPRESSIONS;
}

/** With these the eyes stay shut, whatever there is to see, and nobody blinks. */
export function seesNothing(id: ExpressionId): boolean {
	return EXPRESSIONS[id].shut >= 1;
}
