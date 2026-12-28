/** Last Pickup: a car with two spaces, for cases or for people who can't walk. People always come first. */

export const CAR_SPACES = 2;

export function isFull(cases: number, people: number): boolean {
	return cases + people >= CAR_SPACES;
}

/** Who and what is in the car, and what that leaves you to do. Nothing while it is empty. */
export function carTask(cases: number, people: number): string | undefined {
	if (cases + people === 0) return undefined;
	if (people >= CAR_SPACES) return "Both of them are in the car. Drive off";
	if (cases >= CAR_SPACES) return "Two cases in the car. Drive off";
	if (cases > 0 && people > 0) return "One case and one wounded. Drive off";
	if (cases > 0) return "One more case, or drive off now";
	return "They're safe. One space left for a case";
}

export const TAKE_OUT = "Take a case out of the car";
/** Beside the car, clear of where it is loaded and left. */
export const TAKE_OUT_REACH = 4.5;
