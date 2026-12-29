/** The things worth telling again. Each one happened. */

import { Recruit } from "shared/family/familyTypes";

export type MemoryKind =
	| "hired"
	| "job"
	| "takeover"
	| "raid"
	| "rescue"
	| "carried"
	| "lesson"
	| "home"
	| "back"
	| "scar";

export interface Memory {
	readonly kind: MemoryKind;
	readonly text: string;
	/** Server time. */
	readonly at: number;
	/** The operation it comes from, so nothing is ever remembered twice. */
	readonly from?: string;
	/** Somebody got hurt. That is nobody else's business. */
	readonly hurt?: boolean;
}

const KEPT = 12;
/** Never crowded out by ordinary days. */
const PRECIOUS: ReadonlyArray<MemoryKind> = ["hired", "rescue", "carried", "lesson", "back", "scar"];

export function remember(recruit: Recruit, memory: Memory): void {
	const { memories } = recruit;
	const known = (each: Memory) =>
		memory.from !== undefined &&
		each.from === memory.from &&
		each.kind === memory.kind &&
		each.text === memory.text;
	if (memories.some(known)) return;
	memories.push(memory);
	while (memories.size() > KEPT) {
		const plain = memories.findIndex((each) => !PRECIOUS.includes(each.kind));
		memories.remove(plain !== -1 ? plain : 1);
	}
}

const BEST: ReadonlyArray<ReadonlyArray<MemoryKind>> = [
	["rescue"],
	["carried", "back", "lesson"],
	["raid", "takeover", "job"],
];

/** What people would tell a stranger about them. */
export function bestStory(recruit: Recruit): string | undefined {
	for (const kinds of BEST) {
		for (let i = recruit.memories.size() - 1; i >= 0; i--) {
			const memory = recruit.memories[i];
			if (kinds.includes(memory.kind)) return memory.text;
		}
	}
	return undefined;
}
