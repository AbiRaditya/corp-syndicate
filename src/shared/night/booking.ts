/** Home again. A whole night counts as one operation, however many things were done in it. */

import { fall } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { applyOutcome, Report } from "shared/family/operations";
import { Clipping, plainClipping } from "shared/jobs/deeds";
import { raidNews } from "shared/night/ledger";
import { afterCaught, DoneStop, Night } from "shared/night/night";
import { RIVALS } from "shared/night/rivals";
import { STOPS } from "shared/night/stops";
import { Goods } from "shared/raid/raidRules";
import { Rng } from "shared/rng";

/** "home" is any drive home of their own choosing, with or without a raid. */
export type NightEnding = "home" | "caught";

export interface NightReport extends Report {
	readonly rival: string;
	readonly ending: NightEnding;
	/** Whether tonight's rival was raided, and beaten. */
	readonly raided: boolean;
	readonly beaten: boolean;
	/** What was in the car when they were caught, and is not any more. */
	readonly missing: Goods;
}

/** Listed minutes only decide what the businesses made meanwhile. */
const MINUTES_A_STOP = 2;
const MINUTES_A_RAID = 4;

/** The Ledger has room for one thing. Without a raid that is the last stop that went well. */
function clippingOf(worked: ReadonlyArray<DoneStop>, won: boolean, hurt: boolean): Clipping {
	for (let index = worked.size() - 1; index >= 0; index--) {
		const clipping = worked[index].aftermath?.clipping;
		if (won && clipping !== undefined) return clipping;
	}
	return plainClipping(won, hurt);
}

/** Books it all and clears the night away. Returns undefined when it had been booked already. */
export function bookNight(
	state: FamilyState,
	night: Night,
	ending: NightEnding,
	{ raided, beaten, now }: { readonly raided: boolean; readonly beaten: boolean; readonly now: number },
	rng: Rng,
): NightReport | undefined {
	state.night = undefined;
	const { abandoned, car, done, lineup, lost, notes, out, rival } = night;
	const kept = ending === "caught" ? afterCaught(car) : car;
	const worked = done.filter((each) => each.paid);
	const won = ending === "home" && (beaten || worked.size() > 0);
	// A night that has been booked must not cost anybody twice.
	if (state.paid.includes(night.id)) return undefined;
	for (const id of lost) fall(state, id, now);
	const report = applyOutcome(
		state,
		{
			id: night.id,
			title: raided ? RIVALS[rival].title : worked.size() > 0 ? STOPS[worked[0].stop].title : "A short night",
			progress: won ? "paid" : "none",
			lineup,
			minutes: won ? worked.size() * MINUTES_A_STOP + (raided ? MINUTES_A_RAID : 0) : 0,
			pay: { cash: kept.cash, crates: kept.crates },
			hurt: out.map((id) => ({ id, misses: 1 })),
			rescuers: notes.rescuers,
			rescues: notes.rescues,
			abandoned,
			clean: out.size() === 0 && lost.size() === 0,
			practiced: notes.practiced,
			proofs: notes.proofs,
			heavy: notes.heavy.filter((each) => !lost.includes(each.id)),
			fired: notes.fired,
			attempt: true,
			stops: worked.map((each) => ({ job: each.stop, aftermath: each.aftermath })),
			now,
		},
		rng,
	);
	if (report === undefined) return undefined;
	if (raided) {
		const record = state.rivals[rival] ?? { tried: 0, beaten: 0 };
		record.tried += 1;
		if (beaten) record.beaten += 1;
		state.rivals[rival] = record;
	}
	return {
		...report,
		rival: RIVALS[rival].title,
		clipping: raided
			? raidNews(rival, beaten ? "beaten" : ending === "caught" ? "caught" : "short")
			: clippingOf(worked, won, out.size() + lost.size() > 0),
		ending,
		raided,
		beaten,
		missing: { cash: car.cash - kept.cash, crates: car.crates - kept.crates },
	};
}
