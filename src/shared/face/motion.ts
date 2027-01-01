/**
 * Keeps one face moving. It is told what somebody feels, says and looks at, and
 * adds what nobody decides: blinking, glancing round, and the way a brow is
 * quicker than a smile. No engine calls: time comes in as an argument.
 */

import { ExpressionId, EXPRESSIONS, seesNothing } from "shared/face/expressions";
import { AT_REST, Channel, CHANNELS, FacePose } from "shared/face/pose";
import { isLifted, MOUTHS, soundAt, Speech } from "shared/face/talk";
import { Rng } from "shared/rng";

export interface FaceWants {
	readonly feels: ExpressionId;
	/** What they are saying, and for how long already. */
	readonly says?: { readonly speech: Speech; readonly elapsed: number };
	/** Where whatever they look at is: -1 to 1, to their left and up. Without it they look about. */
	readonly looks?: readonly [left: number, up: number];
}

/** How quickly each of them gets where it is going, per second. */
const LIDS = 26;
const EYES = 30;
const BROWS = 13;
const LIPS = 12;
const TALKING_LIPS = 30;
const SPEED: Record<Channel, number> = {
	browIn: BROWS,
	browMid: BROWS,
	browOut: BROWS,
	browTilt: BROWS * 0.8,
	shut: LIDS,
	squint: LIDS * 0.6,
	wink: LIDS,
	lookX: EYES,
	lookY: EYES,
	smile: LIPS,
	wide: LIPS,
	open: LIPS,
	lip: LIPS,
	teeth: LIPS * 1.5,
	tongue: LIPS,
	skew: LIPS * 0.8,
};

/** Seconds from one blink to the next, and how long one takes. Going down is faster than coming up. */
const BLINKS: readonly [number, number] = [2.2, 6];
const DOWN_SECONDS = 0.06;
const BLINK_SECONDS = 0.19;
/** Now and then somebody blinks twice. */
const TWICE = 0.16;
/** Seconds somebody keeps looking at one thing. */
const GLANCES: readonly [number, number] = [0.9, 3.6];
/** Most of the time people look ahead. */
const AHEAD = 0.55;
const LIFT = 0.45;
/** While somebody talks, their mouth keeps this much of what they feel. */
const KEEPS = 0.55;

export class FaceMotion {
	private readonly now = { ...AT_REST } as Record<Channel, number>;
	private blinkAt: number;
	private glanceUntil = 0;
	private glance: readonly [number, number] = [0, 0];
	private feels: ExpressionId = "calm";
	private stepped: number | undefined;

	constructor(
		private readonly rng: Rng,
		start: number,
	) {
		this.blinkAt = start + this.between(BLINKS) * rng.nextNumber();
	}

	/** The face at this time. Calling it less often makes it less smooth, and never wrong. */
	public step(time: number, wants: FaceWants): FacePose {
		const dt = this.stepped !== undefined ? math.clamp(time - this.stepped, 0, 0.25) : 1;
		this.stepped = time;
		const asleep = seesNothing(wants.feels);
		// People blink when something changes.
		if (wants.feels !== this.feels) {
			this.feels = wants.feels;
			if (!asleep && time < this.blinkAt) this.blinkAt = math.min(this.blinkAt, time + 0.12);
		}
		const talks = wants.says !== undefined && wants.says.elapsed < wants.says.speech.seconds;
		const wanted = this.wanted(time, wants, asleep);
		for (const channel of CHANNELS) {
			const onLips = channel in MOUTHS.rest;
			const speed = talks && onLips ? TALKING_LIPS : SPEED[channel];
			this.now[channel] += (wanted[channel] - this.now[channel]) * (1 - math.exp(-speed * dt));
		}
		// Lids are too quick to be eased twice.
		const blink = asleep ? 0 : this.blink(time);
		return { ...(this.now as FacePose), shut: math.max(this.now.shut, blink) };
	}

	private wanted(time: number, { feels, says, looks }: FaceWants, asleep: boolean): Record<Channel, number> {
		const pose = EXPRESSIONS[feels];
		const out = { ...pose } as Record<Channel, number>;
		if (!asleep) {
			const [left, up] = looks ?? this.look(time);
			// A thought or a sulk has its own place to look at, unless somebody asks for their eyes.
			out.lookX = looks !== undefined ? left : pose.lookX + left;
			out.lookY = looks !== undefined ? up : pose.lookY + up;
		}
		if (says === undefined || says.elapsed >= says.speech.seconds) return out;
		const mouth = MOUTHS[soundAt(says.speech, says.elapsed)];
		out.open = mouth.open + pose.open * 0.15;
		out.wide = mouth.wide + pose.wide * KEEPS;
		out.lip = math.max(mouth.lip, pose.lip * KEEPS);
		out.teeth = mouth.teeth;
		out.tongue = mouth.tongue;
		out.smile = pose.smile * KEEPS;
		if (isLifted(says.speech, says.elapsed)) {
			out.browIn += LIFT;
			out.browMid += LIFT;
			out.browOut += LIFT * 0.7;
		}
		return out;
	}

	private look(time: number): readonly [number, number] {
		if (time >= this.glanceUntil) {
			const { rng } = this;
			this.glanceUntil = time + this.between(GLANCES);
			const before = this.glance;
			this.glance =
				rng.nextNumber() < AHEAD ? [0, 0] : [rng.nextNumber() * 1.5 - 0.75, rng.nextNumber() * 0.9 - 0.5];
			// A big move of the eyes often comes with a blink.
			if (math.abs(this.glance[0] - before[0]) > 0.7 && rng.nextNumber() < 0.5) this.blinkAt = time;
		}
		return this.glance;
	}

	/** How far the lids are shut by blinking alone. */
	private blink(time: number): number {
		const since = time - this.blinkAt;
		if (since < 0) return 0;
		if (since >= BLINK_SECONDS) {
			this.blinkAt = time + (this.rng.nextNumber() < TWICE ? 0.08 : this.between(BLINKS));
			return 0;
		}
		return since < DOWN_SECONDS
			? since / DOWN_SECONDS
			: 1 - (since - DOWN_SECONDS) / (BLINK_SECONDS - DOWN_SECONDS);
	}

	private between([least, most]: readonly [number, number]): number {
		return least + (most - least) * this.rng.nextNumber();
	}
}
