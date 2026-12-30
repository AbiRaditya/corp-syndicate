/** What somebody says when the Boss stops to talk. One thing at a time, the one that matters most first. */

import { FamilyState, Recruit, TraitId } from "shared/family/familyTypes";
import { bondLine, bondOf, closestTo } from "shared/family/home/bonds";
import { isReady, offerOf, settleGoal } from "shared/family/home/goals";
import { Answer, answerConcern, openConcern } from "shared/family/home/trust";
import { remember } from "shared/family/home/memories";
import { storyOf } from "shared/family/people/stories";
import { Rng } from "shared/rng";

export interface Conversation {
	readonly id: number;
	readonly name: string;
	readonly line: string;
	/** Buttons, when an answer means something. */
	readonly answers: ReadonlyArray<string>;
	/** What the answers are to. */
	readonly about: "concern" | "goal" | "quarrel" | "farewell" | "praise" | "nothing" | "pool" | "throw" | "hand";
	/** What it is about, somewhere in the world. The camera turns to it. */
	readonly look?: Vector3;
}

/** Small things to join in with. Walking away is always an answer, too. */
export function isGame({ about }: Conversation): boolean {
	return about === "pool" || about === "throw" || about === "hand";
}

export const CONCERN_ANSWERS = ["Listen", "Explain", "Give them space"] as const;
export const QUARREL_ANSWERS = ["Hear them both", "Let them settle it over pool"] as const;

function first(name: string): string {
	return name.split(" ")[0];
}

/** Ordinary days, by what they are doing. */
const DUTY: Record<Recruit["assignment"], ReadonlyArray<string>> = {
	field: [
		"Checked my pockets twice. Keys, gloves, list. Say when.",
		"I've walked the route in my head. My feet are getting impatient.",
		"First one out carries. Those are the rules. I just made them up.",
	],
	guard: [
		"Quiet so far. I count that as my doing.",
		"The cat from number four came by. She's been vetted.",
		"If anybody asks, I was standing up the whole time.",
	],
	"pool hall": [
		"Books balance. I checked them with a pencil and then with my heart.",
		"Regulars are asking for you. I said you're busy being important.",
		"We sold four coffees and one opinion. Good morning's work.",
	],
	garage: [
		"Two cars out, one in, and nobody's asked what the noise was.",
		"Mrs. Vega says it runs like new. It isn't. Don't tell her.",
		"Every receipt's in order. Alphabetical. By how nice they were.",
	],
	training: [
		"Again from the top. Chairs are cars, the mop is a wall.",
		"Hands up. No, higher. No, not surrendering. Boxing.",
		"We've been at it since breakfast. Somebody's learning. Maybe me.",
	],
	lead: [
		"I've got a clipboard now. People step aside for a clipboard.",
		"They said Tuesday. I said today. We settled on today.",
		"Measured it twice. The wall moved. Measuring again.",
	],
	reserve: [
		"Resting. It's harder than it looks.",
		"I had a plan for today and then I sat down.",
		"Say the word. Or don't, there's still half a pie.",
	],
};
/** What gives them away, whatever they are doing. */
const LIKE_THEM: Record<TraitId, ReadonlyArray<string>> = {
	cautious: [
		"I like this seat. You can see both doors from it.",
		"Somebody left a window open. I closed it. Then I checked it.",
	],
	quick: [
		"I've played, I've lost, I've won. What else is there to do here?",
		"Sit still? I tried that once. Tuesday, I think.",
	],
	steady: ["This is my spot. It was my spot yesterday, too.", "Nothing new. That's how I like it."],
	hothead: ["Did you see that shot? I want a rematch. With everybody.", "I'm calm. This IS me being calm."],
	loyal: ["You need anything? No? I'll stand here, then.", "Where you go, I go. Within reason. I checked: no limit."],
	copycat: ["Funny, I was just about to say that.", "I wasn't copying you. I was standing here first, just later."],
	loner: ["It's quiet over here. It was, anyway.", "Nothing against people. I just like them over there."],
	grudge: [
		"I'm not angry. I'm keeping a list. It's a different thing.",
		"Somebody took my chair in March. I know who. They know I know.",
	],
	greedy: ["Just looking at the safe. Looking is free.", "I counted the till. Twice. For fun."],
	showoff: [
		"This is my good side. The other one is also my good side.",
		"Stand there. The light's better on me from there.",
	],
	scaredy: ["What was that? Did you hear that? It was the fridge.", "I'm not hiding. I'm standing behind things."],
	prankster: [
		"Don't sit on that chair. No reason.",
		"If somebody asks who put the cue ball in the coffee pot, it was the cat.",
	],
	chatterbox: ["So I'm at the bakery, right, and who walks in? Guess. No, guess.", "Quick story. Well. A story."],
	sleepyhead: ["Mmf. Five more minutes.", "I wasn't asleep. I was resting my whole head."],
};
const RESTING: ReadonlyArray<string> = [
	"It only hurts when I laugh, so be boring for a minute.",
	"Doctor says two more. I said one. We're negotiating.",
	"I'm reading the paper back to front. The ending's better.",
];

function pickFresh(state: FamilyState, lines: ReadonlyArray<string>, rng: Rng): string {
	const fresh = lines.filter((line) => !state.heard.includes(line));
	const list = fresh.size() > 0 ? fresh : lines;
	return list[math.min(list.size() - 1, math.floor(rng.nextNumber() * list.size()))];
}

/** Remember the last things that were said, so the next visits sound different. */
function hear(state: FamilyState, line: string): void {
	state.heard.push(line);
	while (state.heard.size() > HEARD) state.heard.remove(0);
}
const HEARD = 14;

/** Decisions that are still open, for the portrait wall. */
export function hasDecision(state: FamilyState, recruit: Recruit): boolean {
	if (recruit.fellAt !== undefined) return false;
	return openConcern(recruit) !== undefined || (recruit.injury === 0 && isReady(state, recruit));
}

export function talkTo(state: FamilyState, recruit: Recruit, rng: Rng): Conversation | undefined {
	// Nobody talks for someone who might not come back.
	if (recruit.fellAt !== undefined) return undefined;
	const about = (line: string, topic: Conversation["about"], answers: ReadonlyArray<string> = []): Conversation => {
		if (topic === "nothing") hear(state, line);
		return { id: recruit.id, name: recruit.name, line, answers, about: topic };
	};
	const concern = openConcern(recruit);
	if (concern !== undefined) {
		return about(
			concern.mine
				? "You drove off. I heard the engine. I'm not angry, I just want to know if you looked back."
				: `We left without ${concern.about}. I was there. I keep hearing the car door.`,
			"concern",
			CONCERN_ANSWERS,
		);
	}
	if (recruit.injury === 0 && isReady(state, recruit)) {
		const { line, choices } = offerOf(state, recruit);
		return about(line, "goal", choices);
	}
	const others = state.recruits.filter((each) => each.fellAt === undefined && each.id !== recruit.id);
	const rival = others.find((each) => bondOf(state, recruit.id, each.id)?.quarrel !== undefined);
	if (rival !== undefined) {
		return about(bondOf(state, recruit.id, rival.id)!.quarrel!, "quarrel", QUARREL_ANSWERS);
	}
	const story = storyOf(recruit.story);
	const lines = new Array<string>();
	const { carriedFrom, broughtBack } = recruit.trust;
	if (carriedFrom !== undefined)
		lines.push(`${carriedFrom}. That's where you came back for me. I haven't forgotten.`);
	if (broughtBack === true) lines.push("They'd set my chair aside. You kept it warm. That's all I'll say about it.");
	const friend = closestTo(state, recruit.id, others);
	const tie = friend !== undefined ? bondLine(state, recruit, friend) : undefined;
	if (tie !== undefined) lines.push(tie);
	lines.push(story.voice);
	for (const line of recruit.injury > 0 ? RESTING : DUTY[recruit.assignment]) lines.push(line);
	for (const line of LIKE_THEM[recruit.trait]) lines.push(line);
	if (recruit.goalDone === undefined) lines.push(`One day I'm going to ${story.wants}. You'll see.`);
	return about(pickFresh(state, lines, rng), "nothing");
}

/** Say it with a button. Returns what they answer, or nothing when there was nothing to decide. */
export function answerTo(
	state: FamilyState,
	recruit: Recruit,
	about: Conversation["about"],
	choice: number,
	now: number,
): string | undefined {
	if (recruit.fellAt !== undefined) return undefined;
	if (about === "concern") {
		const answers: ReadonlyArray<Answer> = ["listen", "explain", "space"];
		const answer = answers[choice];
		return answer !== undefined ? answerConcern(recruit, answer) : undefined;
	}
	if (about === "goal") {
		const reply = recruit.injury === 0 ? settleGoal(state, recruit, choice, now) : undefined;
		if (reply !== undefined) {
			remember(recruit, {
				kind: "home",
				text: `Saw it through: ${storyOf(recruit.story).mark}`,
				at: now,
				from: "goal",
			});
		}
		return reply;
	}
	if (about !== "quarrel" || QUARREL_ANSWERS[choice] === undefined) return undefined;
	for (const other of state.recruits) {
		const bond = other.id !== recruit.id ? bondOf(state, recruit.id, other.id) : undefined;
		if (bond?.quarrel === undefined) continue;
		bond.quarrel = undefined;
		bond.settled = true;
		return choice === 0
			? `Fine. ${first(other.name)} has a point. Half a point. Tell them I said a quarter.`
			: `Best of three, then. Loser makes the coffee. ${first(other.name)} makes terrible coffee.`;
	}
	return undefined;
}
