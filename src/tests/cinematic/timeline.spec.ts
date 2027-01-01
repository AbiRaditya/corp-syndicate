import { Cinematic, Cue, Shot } from "shared/cinematic/cinematic";
import {
	Anchor,
	cameraAt,
	eased,
	facesAt,
	filled,
	gesturesAt,
	happened,
	lengthOf,
	momentAt,
	onScreenAt,
	PLAIN_VIEW,
	secondsToRead,
} from "shared/cinematic/timeline";
import { describe, expect, it } from "../framework";

/** Facing the way the camera of a new place does: ahead is towards smaller z, right is towards larger x. */
const HERE: Anchor = { at: new Vector3(100, 0, 50), ahead: new Vector3(0, 0, -1) };
const THERE: Anchor = { at: new Vector3(120, 0, 50), ahead: new Vector3(1, 0, 0) };
const find = (subject: string) => (subject === "here" ? HERE : THERE);

function plotOf(shots: ReadonlyArray<Shot>, cues: ReadonlyArray<Cue> = []): Cinematic {
	return { roles: ["someone"], places: ["here", "there"], words: [], shots, cues };
}

function expectAt(actual: Vector3, x: number, y: number, z: number): void {
	expect(actual.X).toBeCloseTo(x, 3);
	expect(actual.Y).toBeCloseTo(y, 3);
	expect(actual.Z).toBeCloseTo(z, 3);
}

describe("the shots of a cinematic", () => {
	const shots: ReadonlyArray<Shot> = [
		{ on: "here", eye: [0, 5, 10], seconds: 2 },
		{ on: "there", eye: [0, 5, 10], seconds: 3 },
	];

	it("follow each other, and the last one stays", () => {
		expect(lengthOf({ shots })).toBe(5);
		expect(momentAt(shots, -1)).toEqual({ shot: 0, since: 0 });
		expect(momentAt(shots, 1.5)).toEqual({ shot: 0, since: 1.5 });
		expect(momentAt(shots, 2)).toEqual({ shot: 1, since: 0 });
		expect(momentAt(shots, 4)).toEqual({ shot: 1, since: 2 });
		expect(momentAt(shots, 60)).toEqual({ shot: 1, since: 3 });
	});

	it("ease from 0 to 1, and never past it", () => {
		for (const ease of ["linear", "in", "out", "in out"] as const) {
			expect(eased(ease, 0)).toBe(0);
			expect(eased(ease, 1)).toBe(1);
			expect(eased(ease, 1.4)).toBe(1);
			expect(eased(ease, -1)).toBe(0);
		}
		expect(eased("in", 0.5)).toBeLessThan(0.5);
		expect(eased("out", 0.5)).toBeGreaterThan(0.5);
		expect(eased("in out", 0.5)).toBeCloseTo(0.5);
	});
});

describe("the camera of a cinematic", () => {
	it("is measured from the way somebody faces", () => {
		const plot = plotOf([
			{ on: "here", eye: [2, 5, 10], aim: [0, 1, 0], seconds: 1 },
			{ on: "there", eye: [2, 5, 10], aim: [0, 1, 0], view: 30, seconds: 1 },
		]);
		const first = cameraAt(plot, 0, find);
		expectAt(first.eye, 102, 5, 40);
		expectAt(first.aim, 100, 1, 50);
		expect(first.view).toBe(PLAIN_VIEW);
		// They face larger x, so their right is larger z.
		const second = cameraAt(plot, 1.5, find);
		expectAt(second.eye, 130, 5, 52);
		expect(second.view).toBe(30);
	});

	it("can stand by one and look at another", () => {
		const plot = plotOf([{ on: "here", eye: [0, 3, 0], look: "there", aim: [0, 2, 1], seconds: 1 }]);
		const { eye, aim } = cameraAt(plot, 0, find);
		expectAt(eye, 100, 3, 50);
		expectAt(aim, 121, 2, 50);
	});

	it("looks at a face by itself, from the ground of a place or the middle of a body", () => {
		const plot = plotOf([
			{ on: "here", eye: [0, 5, 10], seconds: 1 },
			{ on: "someone", eye: [0, 1, 6], seconds: 1 },
		]);
		expect(cameraAt(plot, 0, find).aim.Y).toBeCloseTo(4.5);
		expect(cameraAt(plot, 1, find).aim.Y).toBeCloseTo(1.5);
	});

	it("moves to where the shot ends, and keeps what was left out", () => {
		const plot = plotOf([
			{ on: "here", eye: [0, 4, 10], aim: [0, 2, 0], view: 60, to: { eye: [0, 4, 6], view: 40 }, seconds: 2 },
		]);
		const half = cameraAt(plot, 1, find);
		expectAt(half.eye, 100, 4, 42);
		expectAt(half.aim, 100, 2, 50);
		expect(half.view).toBeCloseTo(50);
		const last = cameraAt(plot, 2, find);
		expectAt(last.eye, 100, 4, 44);
		expect(last.view).toBeCloseTo(40);
	});

	it("goes round towards their right, at the same distance all the way", () => {
		const plot = plotOf([{ on: "here", eye: [0, 5, 10], orbit: 90, seconds: 4 }]);
		expectAt(cameraAt(plot, 0, find).eye, 100, 5, 40);
		expectAt(cameraAt(plot, 4, find).eye, 110, 5, 50);
		for (const seconds of [0.7, 1.6, 2.9]) {
			const { eye } = cameraAt(plot, seconds, find);
			expect(eye.sub(new Vector3(100, 5, 50)).Magnitude).toBeCloseTo(10, 3);
		}
	});

	it("cuts, unless it glides over from where the shot before ended", () => {
		const first: Shot = { on: "here", eye: [0, 5, 10], to: { eye: [0, 5, 20] }, seconds: 2 };
		const cut = plotOf([first, { on: "there", eye: [0, 5, 10], seconds: 4 }]);
		expectAt(cameraAt(cut, 2, find).eye, 130, 5, 50);
		const glide = plotOf([first, { on: "there", eye: [0, 5, 10], seconds: 4, glide: 1 }]);
		expectAt(cameraAt(glide, 2, find).eye, 100, 5, 30);
		expectAt(cameraAt(glide, 2.5, find).eye, 115, 5, 40);
		expectAt(cameraAt(glide, 3, find).eye, 130, 5, 50);
	});

	it("never moves for whoever wants it calm, and shows what each shot ends on", () => {
		const plot = plotOf([
			{ on: "here", eye: [0, 5, 10], to: { eye: [0, 5, 6] }, seconds: 2 },
			{ on: "there", eye: [0, 5, 10], orbit: 90, seconds: 2, glide: 1 },
		]);
		for (const seconds of [0, 0.9, 1.9]) expectAt(cameraAt(plot, seconds, find, true).eye, 100, 5, 44);
		for (const seconds of [2, 2.4, 3.9]) expectAt(cameraAt(plot, seconds, find, true).eye, 120, 5, 60);
	});

	it("asks where somebody was in the shot it glides from", () => {
		const asked = new Array<string>();
		const plot = plotOf([
			{ on: "here", eye: [0, 5, 10], seconds: 1 },
			{ on: "here", eye: [0, 5, 6], seconds: 2, glide: 1 },
		]);
		cameraAt(plot, 1.5, (subject, shot) => {
			asked.push(`${subject} ${shot}`);
			return HERE;
		});
		expect(asked.includes("here 0")).toBe(true);
		expect(asked.includes("here 1")).toBe(true);
	});
});

describe("what a cinematic shows", () => {
	const plot = plotOf(
		[{ on: "here", eye: [0, 5, 10], seconds: 20 }],
		[
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "sound", at: 0, id: "" },
			{ kind: "fade", at: 1, to: "clear", seconds: 2 },
			{ kind: "title", at: 2, text: "Ironvale", seconds: 4 },
			{ kind: "gesture", at: 3, who: "someone", gesture: "wave" },
			{ kind: "line", at: 5, who: "Rosa", text: "Evening, Boss" },
			{ kind: "event", at: 5, name: "lamp" },
			{ kind: "gesture", at: 6, who: "someone", gesture: "clap", seconds: 2 },
			{ kind: "fade", at: 18, to: "black", seconds: 2 },
		],
	);

	it("stays dark until a fade clears it", () => {
		expect(onScreenAt(plot, 0).dark).toBe(1);
		expect(onScreenAt(plot, 0.9).dark).toBe(1);
		expect(onScreenAt(plot, 2).dark).toBeCloseTo(0.5);
		expect(onScreenAt(plot, 10).dark).toBe(0);
		expect(onScreenAt(plot, 19).dark).toBeCloseTo(0.5);
		expect(onScreenAt(plot, 25).dark).toBe(1);
	});

	it("lets a title come and go", () => {
		expect(onScreenAt(plot, 1.9).title).toBeUndefined();
		expect(onScreenAt(plot, 2.25).titleShows).toBeCloseTo(0.5);
		expect(onScreenAt(plot, 4).titleShows).toBe(1);
		expect(onScreenAt(plot, 5.75).titleShows).toBeCloseTo(0.5);
		expect(onScreenAt(plot, 6).title).toBeUndefined();
	});

	it("leaves a line up for as long as it takes to read", () => {
		expect(onScreenAt(plot, 4.9).line).toBeUndefined();
		expect(onScreenAt(plot, 5).line?.who).toBe("Rosa");
		const over = 5 + secondsToRead("Evening, Boss");
		expect(onScreenAt(plot, over - 0.01).line).toBeDefined();
		expect(onScreenAt(plot, over).line).toBeUndefined();
	});

	it("has one gesture for everybody at a time", () => {
		expect(gesturesAt(plot, 2).size()).toBe(0);
		expect(gesturesAt(plot, 4).get("someone")?.cue.gesture).toBe("wave");
		expect(gesturesAt(plot, 6).get("someone")?.cue.gesture).toBe("clap");
		expect(gesturesAt(plot, 8).size()).toBe(0);
	});

	it("changes only what a cue for a face names, and lets go of it in time", () => {
		const told = plotOf(
			[{ on: "here", eye: [0, 0, 5], seconds: 9 }],
			[
				{ kind: "face", at: 1, who: "someone", feels: "angry" },
				{ kind: "face", at: 2, who: "someone", looks: "there" },
				{ kind: "face", at: 3, who: "someone", feels: "laugh", seconds: 2 },
			],
		);
		expect(facesAt(told, 0.5).size()).toBe(0);
		expect(facesAt(told, 2).get("someone")).toEqual({ feels: "angry", looks: "there" });
		expect(facesAt(told, 4).get("someone")).toEqual({ feels: "laugh", looks: "there" });
		expect(facesAt(told, 5).get("someone")).toEqual({ feels: "angry", looks: "there" });
	});

	it("lets every sound and event happen once, whatever the frames are", () => {
		let count = 0;
		let before = -1;
		for (let now = 0; now < 20; now += 0.37) {
			count += happened(plot, before, now).size();
			before = now;
		}
		expect(count).toBe(2);
		expect(happened(plot, 4.9, 5).size()).toBe(1);
		expect(happened(plot, 5, 5.1).size()).toBe(0);
	});

	it("fills in the words it was given", () => {
		expect(filled("{friend}, meet {other}.", { friend: "Rosa", other: "Bruno" })).toBe("Rosa, meet Bruno.");
		expect(filled("100% done", {})).toBe("100% done");
		expect(filled("{friend}", { friend: "%1 {friend}" })).toBe("%1 {friend}");
	});
});
