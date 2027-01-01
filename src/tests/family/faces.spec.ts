import { describe, expect, it } from "../framework";
import { ExpressionId, EXPRESSIONS, isExpression, seesNothing } from "shared/face/expressions";
import { feelingInFight, feelingOf } from "shared/face/feelings";
import { FaceMotion, FaceWants } from "shared/face/motion";
import { facsOf } from "shared/face/ownHead";
import { AT_REST, bonesOf, CHANNELS, face, FacePose, mixFaces, shapeOf } from "shared/face/pose";
import { isLifted, MOUTHS, soundAt, speechFor } from "shared/face/talk";
import { FACES } from "shared/family/wardrobe/items";
import { Rng } from "shared/rng";

const IDS = new Array<ExpressionId>();
for (const [id] of pairs(EXPRESSIONS)) IDS.push(id);
const QUIET = {
	...{ fights: false, down: false, hurt: false, strikes: undefined, guards: false },
	...{ open: false, aims: false, gloats: false },
};

describe("Faces", () => {
	it("keep every bone where it was born when nothing is going on", () => {
		for (const { id } of FACES)
			for (const [, [left, up]] of pairs(bonesOf(AT_REST, shapeOf(id)))) expect([left, up]).toEqual([0, 0]);
	});

	it("never turn an eye or a mouth inside out", () => {
		for (const { id } of FACES) {
			const shape = shapeOf(id);
			for (const name of IDS) {
				const moved = bonesOf(EXPRESSIONS[name], shape);
				for (const side of ["L", "R"] as const) {
					const gap = shape.eye + moved[`LidUp${side}`][1] - moved[`LidLow${side}`][1];
					expect(gap).toBeGreaterThan(0.01);
				}
				expect(moved.LipLow[1]).toBeLessThanOrEqual(moved.LipUp[1] + 1e-6);
				expect(moved.Teeth[1]).toBeLessThanOrEqual(moved.LipUp[1] + 1e-6);
				expect(moved.Tongue[1]).toBeGreaterThanOrEqual(moved.LipLow[1] - 1e-6);
				// The corners of a mouth never pass each other.
				expect(shape.mouth * 2 + moved.MouthL[0] - moved.MouthR[0]).toBeGreaterThan(0.05);
			}
		}
	});

	it("do the same on both sides, unless one of them is meant to be different", () => {
		const { BrowInL, BrowInR, LidUpL, LidUpR, MouthL, MouthR } = bonesOf(EXPRESSIONS.angry, shapeOf("boss"));
		expect([BrowInL[1], LidUpL[1], MouthL[1]]).toEqual([BrowInR[1], LidUpR[1], MouthR[1]]);
		expect(BrowInL[0]).toBe(-BrowInR[0]);
		const wink = bonesOf(EXPRESSIONS.wink, shapeOf("boss"));
		expect(wink.LidUpL[1]).toBeLessThan(wink.LidUpR[1] - 0.05);
	});

	it("can be halfway between two expressions", () => {
		const half = mixFaces(AT_REST, face({ open: 1, smile: -1 }), 0.5);
		expect([half.open, half.smile, half.shut]).toEqual([0.5, -0.5, 0]);
	});

	it("know their own names", () => {
		expect(isExpression("smirk")).toBe(true);
		expect(isExpression("smug")).toBe(false);
		expect(IDS.filter((id) => seesNothing(id)).size()).toBe(2);
	});

	it("show the worst thing first in a fight", () => {
		expect(feelingInFight({ ...QUIET })).toBeUndefined();
		expect(feelingInFight({ ...QUIET, fights: true })).toBe("angry");
		expect(feelingInFight({ ...QUIET, fights: true, strikes: "heavy" })).toBe("straining");
		expect(feelingInFight({ ...QUIET, fights: true, strikes: "heavy", hurt: true })).toBe("hurt");
		expect(feelingInFight({ ...QUIET, hurt: true, down: true, gloats: true })).toBe("knocked out");
		expect(feelingOf("dozing")).toBe("asleep");
		expect(feelingOf("drum")).toBeUndefined();
	});

	it("only use a player's own muscles within what they can do", () => {
		for (const id of IDS)
			for (const [, value] of pairs(facsOf(EXPRESSIONS[id]))) expect(value >= 0 && value <= 1).toBe(true);
		const wink = facsOf(EXPRESSIONS.wink);
		expect([wink.LeftEyeClosed, wink.RightEyeClosed]).toEqual([1, 0]);
	});
});

describe("Talking", () => {
	it("follows the letters, shuts for an m and rests at a comma", () => {
		const { sounds } = speechFor("Mo, me");
		expect(sounds.map(({ sound }) => sound)).toEqual(["shut", "oh", "rest", "shut", "eh"]);
		expect(sounds[2].seconds).toBeGreaterThan(sounds[1].seconds);
	});

	it("is over before the words are gone, however many there are", () => {
		const long = "You walk in here, you touch my table, and you ask me who I am? Get out of my hall!";
		const quick = speechFor(long, 2.5);
		expect(quick.seconds).toBeLessThanOrEqual(2.5 + 1e-6);
		expect(speechFor("No.", 2.5).seconds).toBeLessThan(0.5);
		expect(speechFor(long).seconds).toBeGreaterThan(3);
		expect(soundAt(quick, 99)).toBe("rest");
	});

	it("says nothing when there is nothing to say", () => {
		for (const text of ["", "...", " ?! "]) expect(speechFor(text).seconds).toBe(0);
	});

	it("lifts the brows for a question, at its end", () => {
		const speech = speechFor("You did what?");
		expect(isLifted(speech, 0.05)).toBe(false);
		expect(isLifted(speech, speech.seconds - 0.05)).toBe(true);
	});
});

describe("A living face", () => {
	const run = (wants: FaceWants, seconds: number, seed = 3): Array<FacePose> => {
		const motion = new FaceMotion(new Rng(seed), 0);
		const out = new Array<FacePose>();
		for (let t = 0; t < seconds; t += 1 / 60) out.push(motion.step(t, wants));
		return out;
	};
	const blinks = (poses: ReadonlyArray<FacePose>) =>
		poses.filter((each, index) => index > 0 && each.shut > 0.8 && poses[index - 1].shut <= 0.8).size();

	it("blinks a few times in half a minute, and not while asleep", () => {
		const awake = blinks(run({ feels: "calm" }, 30));
		expect(awake).toBeGreaterThan(4);
		expect(awake).toBeLessThan(20);
		const asleep = run({ feels: "asleep" }, 10);
		expect(asleep.filter((each, index) => index > 30 && each.shut < 0.95).size()).toBe(0);
	});

	it("eases into an expression and gets there within half a second", () => {
		const motion = new FaceMotion(new Rng(1), 0);
		motion.step(0, { feels: "calm" });
		const first = motion.step(1 / 60, { feels: "laugh" }).smile;
		expect(first).toBeLessThan(EXPRESSIONS.laugh.smile * 0.4);
		let last = first;
		for (let t = 2; t < 30; t++) last = motion.step(t / 60, { feels: "laugh" }).smile;
		expect(last).toBeGreaterThan(EXPRESSIONS.laugh.smile * 0.95);
	});

	it("looks where it is asked to, and keeps its eyes in its head", () => {
		const at = run({ feels: "calm", looks: [1, -1] }, 1);
		expect(at[at.size() - 1].lookX).toBeGreaterThan(0.98);
		for (const pose of run({ feels: "thinking" }, 20)) expect(math.abs(pose.lookX)).toBeLessThan(2);
	});

	it("moves its mouth while it speaks, and is done when the words are", () => {
		const speech = speechFor("Nobody touches the table.");
		const motion = new FaceMotion(new Rng(2), 0);
		let widest = 0;
		let shut = 0;
		for (let t = 0; t < speech.seconds; t += 1 / 60) {
			const { open } = motion.step(t, { feels: "calm", says: { speech, elapsed: t } });
			widest = math.max(widest, open);
			if (t > 0.2 && open < 0.12) shut += 1;
		}
		expect(widest).toBeGreaterThan(MOUTHS.eh.open * 0.7);
		expect(shut).toBeGreaterThan(0);
		let after = 1;
		for (let t = speech.seconds; t < speech.seconds + 0.6; t += 1 / 60)
			after = motion.step(t, { feels: "calm", says: { speech, elapsed: t } }).open;
		expect(after).toBeLessThan(0.02);
	});

	it("never produces a number that is none, however long a screen hangs", () => {
		const motion = new FaceMotion(new Rng(9), 0);
		for (const t of [0, 0, 5, 5.001, 900, 900])
			for (const channel of CHANNELS) {
				const value = motion.step(t, { feels: "hurt" })[channel];
				expect(value === value && math.abs(value) < 3).toBe(true);
			}
	});
});
