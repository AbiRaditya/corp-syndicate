/** What the server writes down for every screen on the train, and nothing else. */

/** On the folder of the train: seed, when it left (server time), and how long the ride was planned for. */
export const TRAIN_TAG = "TrainRide";
export const RIDE_SEED = "RideSeed";
export const RIDE_SECONDS = "RideSeconds";
export const RIDE_STARTED = "RideStarted";
/** On each wagon as it is seen: which one it is. Screens rock it a little. Nobody stands on it. */
export const WAGON_TAG = "TrainWagon";
export const WAGON_INDEX = "WagonIndex";
/** One context under each player who rides, made by the server. */
export const TRAIN_CONTEXT = "TrainInput";
export const DUCK = "Duck";
/** On a fighter's record: lying flat right now. */
export const FLAT = "Flat";
/** On the folder: the last wagon is off. When, in server time. */
export const LET_GO = "LetGo";
/** Backwards, in studs a second for every second. */
const FALLS_BACK = 7;
const MOST_BACK = 46;

/** How far behind a wagon is that was let go this long ago. */
export function behindBy(seconds: number): number {
	if (seconds <= 0) return 0;
	const fastest = MOST_BACK / FALLS_BACK;
	const pulling = math.min(seconds, fastest);
	return (FALLS_BACK * pulling * pulling) / 2 + math.max(0, seconds - fastest) * MOST_BACK;
}
