/**
 * Tutorial service gates: server-gated progression, event mapping,
 * persistence resume, and skip/restart semantics.
 */

import { TUTORIAL_BEATS } from "shared/tutorial";
import { NodeKind } from "shared/types";
import { describe, expect, it } from "../framework";
import { TutorialService } from "server/services/TutorialService";

function harness(resume = 0): { svc: TutorialService; syncs: Array<number> } {
	const syncs: Array<number> = [];
	const svc = new TutorialService((userId, view) => {
		if (userId === 1) syncs.push(view.currentIndex);
	});
	svc.ensurePlayer(1, resume);
	return { svc, syncs };
}

describe("TutorialService", () => {
	it("manual beats advance only via requestNext", () => {
		const { svc } = harness();
		expect(svc.viewOf(1)!.beatId).toBe("welcome");
		svc.notifyEvent(1, "collect"); // wrong mechanism: ignored
		expect(svc.viewOf(1)!.currentIndex).toBe(0);
		svc.requestNext(1);
		expect(svc.viewOf(1)!.beatId).toBe("your_plot");
	});

	it("place_kind advances only on the exact kind", () => {
		const { svc } = harness(7); // build_extractor is index 7
		expect(TUTORIAL_BEATS[svc.viewOf(1)!.currentIndex].objective.type).toBe("place_kind");
		svc.notifyEvent(1, "place_kind", NodeKind.Conveyor);
		expect(svc.viewOf(1)!.currentIndex).toBe(7); // wrong kind: held
		svc.notifyEvent(1, "place_kind", NodeKind.Extractor);
		expect(svc.viewOf(1)!.currentIndex).toBe(8);
	});

	it("skipped players ignore all events until restart", () => {
		const { svc } = harness();
		svc.skip(1);
		expect(svc.viewOf(1)!.done).toBe(true);
		svc.requestNext(1);
		expect(svc.viewOf(1)!.done).toBe(true);
		svc.restart(1);
		expect(svc.viewOf(1)!.currentIndex).toBe(0);
		expect(svc.viewOf(1)!.skipped).toBe(false);
	});

	it("resumes at a persisted index without re-emitting on bare ensure", () => {
		const svc = new TutorialService(() => {});
		svc.ensurePlayer(5, 12);
		expect(svc.viewOf(5)!.currentIndex).toBe(12);
		svc.ensurePlayer(5, 0); // idempotent per session
		expect(svc.viewOf(5)!.currentIndex).toBe(12);
	});

	it("emits exactly one sync per advancement", () => {
		const { svc, syncs } = harness();
		svc.requestNext(1);
		svc.requestNext(1); // your_plot is manual too
		expect(syncs).toEqual([0, 1, 2]);
	});

	it("contract_complete objective advances on that event alone", () => {
		const { svc } = harness(15); // audits beat uses contract_complete
		expect(TUTORIAL_BEATS[svc.viewOf(1)!.currentIndex].objective.type).toBe("contract_complete");
		svc.notifyEvent(1, "tech_buy");
		expect(svc.viewOf(1)!.currentIndex).toBe(15);
		svc.notifyEvent(1, "contract_complete");
		expect(svc.viewOf(1)!.currentIndex).toBe(16);
	});
});
