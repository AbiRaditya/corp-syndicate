/**
 * Everything that moves on a screen, in one place and to one beat: a dial opens, a pointer moves a station, a latch
 * closes. Whoever asked for calm gets every change at once.
 */

import { isCalm } from "client/combat/comfort";

const TweenService = game.GetService("TweenService");

const { Quad, Quart, Back, Linear } = Enum.EasingStyle;
const { In, Out } = Enum.EasingDirection;

/** The beats. Nothing else decides how long something takes. */
export const BEATS = {
	/** A panel opens sideways from its middle. */
	open: new TweenInfo(0.2, Quart, Out),
	/** The pointer moves one station. */
	switch: new TweenInfo(0.12, Quad, Out),
	/** The ignition button goes down and comes back up. */
	press: new TweenInfo(0.05, Quad, Out),
	release: new TweenInfo(0.16, Back, Out),
	/** A number on a scale, and a bar. */
	fill: new TweenInfo(0.22, Quad, Out),
	/** A big word comes in hard and stays. */
	hit: new TweenInfo(0.14, Back, Out),
	/** Whatever has been said goes away. */
	fade: new TweenInfo(0.28, Quad, In),
	drift: new TweenInfo(0.7, Linear),
} satisfies Record<string, TweenInfo>;
export type Beat = keyof typeof BEATS;
/** How far the ignition button sinks. */
export const SINK = 3;
/** Seconds from one dot of a route to the next. */
const DOT = 0.016;
/** How much of its width a dial has before it opens. */
const SLIT = 0.3;

type Goal<T extends Instance> = Partial<ExtractMembers<T, Tweenable>>;

/** Change something to the beat, or at once for anyone who asked for calm. */
export function move<T extends Instance>(what: T, beat: Beat, goal: Goal<T>): void {
	if (isCalm()) {
		for (const [name, value] of pairs(goal as Record<string, unknown>))
			(what as never)[name as never] = value as never;
		return;
	}
	TweenService.Create(what, BEATS[beat], goal as never).Play();
}

/** A scale of its own, so nothing that is laid out by others is pushed around. */
export function scaleOf(what: GuiObject): UIScale {
	// Only one of them counts, so whatever is there already is used.
	const known = what.FindFirstChildOfClass("UIScale");
	if (known !== undefined) return known;
	const scale = new Instance("UIScale");
	scale.Name = "Beat";
	scale.Parent = what;
	return scale;
}

/** Open sideways from the middle, as a dial lights up. */
export function unfold(what: GuiObject): void {
	if (isCalm()) return;
	const { Size: size } = what;
	what.Size = new UDim2(size.X.Scale * SLIT, size.X.Offset * SLIT, size.Y.Scale, size.Y.Offset);
	move(what, "open", { Size: size });
}

/** Slide in from a little way off. */
export function arrive(what: GuiObject, from = new Vector2(0, 14)): void {
	if (isCalm()) return;
	const { Position: place } = what;
	what.Position = place.add(UDim2.fromOffset(from.X, from.Y));
	move(what, "open", { Position: place });
}

/** Lands a little too large and settles. For the moments that should be felt. */
export function strike(what: GuiObject, from = 1.45): void {
	const scale = scaleOf(what);
	if (!isCalm()) scale.Scale = from;
	move(scale, "hit", { Scale: 1 });
}

/** The face of a button goes down over its plate, and comes back. */
export function sink(face: GuiObject): void {
	if (isCalm()) return;
	face.Position = UDim2.fromOffset(0, 0);
	move(face, "press", { Position: UDim2.fromOffset(0, SINK) });
	task.delay(BEATS.press.Time, () => move(face, "release", { Position: UDim2.fromOffset(0, 0) }));
}

/** Dot by dot, from the garage to wherever it goes. Returns how to stop early. */
export function inTurn(count: number, show: (index: number) => void): () => void {
	if (isCalm()) {
		for (let index = 0; index < count; index++) show(index);
		return () => {};
	}
	const thread = task.spawn(() => {
		for (let index = 0; index < count; index++) {
			show(index);
			task.wait(DOT);
		}
	});
	return () => {
		if (coroutine.status(thread) !== "dead") task.cancel(thread);
	};
}
