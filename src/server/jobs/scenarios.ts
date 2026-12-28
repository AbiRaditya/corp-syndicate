/** Which file plays which version of which job. */

import { MeterJob } from "server/jobs/fare/meter";
import { CaseJob } from "server/jobs/pickup/case";
import { LineJob } from "server/jobs/payroll/line";
import { ShiftJob } from "server/jobs/payroll/shift";
import { TruckJob } from "server/jobs/payroll/truck";
import { Scenario, Scene } from "server/jobs/scene";
import { StingJob } from "server/jobs/tuesday/sting";
import { JobId } from "shared/jobs/catalog";

type Maker = (scene: Scene) => Scenario;

const MAKERS: Partial<Record<JobId, Record<string, Maker>>> = {
	payroll: {
		line: (scene) => new LineJob(scene),
		shift: (scene) => new ShiftJob(scene),
		truck: (scene) => new TruckJob(scene),
	},
	tuesday: { sting: (scene) => new StingJob(scene) },
	"last fare": { meter: (scene) => new MeterJob(scene) },
	pickup: { case: (scene) => new CaseJob(scene) },
};

export function makeScenario(job: JobId, version: string, scene: Scene): Scenario | undefined {
	return MAKERS[job]?.[version]?.(scene);
}

export function hasScenario(job: JobId, version: string): boolean {
	return MAKERS[job]?.[version] !== undefined;
}
