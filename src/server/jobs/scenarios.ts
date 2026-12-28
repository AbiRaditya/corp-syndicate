/** Which file plays which version of which job. */

import { DoubleJob } from "server/jobs/chair/double";
import { RollingJob } from "server/jobs/chair/rolling";
import { WheelsJob } from "server/jobs/chair/wheels";
import { CornerJob } from "server/jobs/benefit/corner";
import { PurseJob } from "server/jobs/benefit/purse";
import { RingJob } from "server/jobs/benefit/ring";
import { CounterJob as OfferJob } from "server/jobs/cross/counter";
import { DownJob } from "server/jobs/cross/down";
import { PlacesJob } from "server/jobs/cross/places";
import { MeterJob } from "server/jobs/fare/meter";
import { ExtraJob } from "server/jobs/paid/extra";
import { LiveJob } from "server/jobs/paid/live";
import { PressJob } from "server/jobs/paid/press";
import { BackseatJob } from "server/jobs/fare/backseat";
import { RadioJob } from "server/jobs/fare/radio";
import { CaseJob } from "server/jobs/pickup/case";
import { FloorJob } from "server/jobs/pickup/floor";
import { WayJob } from "server/jobs/pickup/way";
import { LineJob } from "server/jobs/payroll/line";
import { ShiftJob } from "server/jobs/payroll/shift";
import { TruckJob } from "server/jobs/payroll/truck";
import { Scenario, Scene } from "server/jobs/scene";
import { TableJob } from "server/jobs/seat/table";
import { ToastJob } from "server/jobs/seat/toast";
import { TwoJob } from "server/jobs/seat/two";
import { DecoyJob } from "server/jobs/tow/decoy";
import { HookJob } from "server/jobs/tow/hook";
import { SideJob } from "server/jobs/tow/side";
import { CounterJob } from "server/jobs/tuesday/counter";
import { RegularsJob } from "server/jobs/tuesday/regulars";
import { StingJob } from "server/jobs/tuesday/sting";
import { AirJob } from "server/jobs/voice/air";
import { DeadJob } from "server/jobs/voice/dead";
import { TapeJob } from "server/jobs/voice/tape";
import { BalanceJob } from "server/jobs/weight/balance";
import { CraneJob } from "server/jobs/weight/crane";
import { StockJob } from "server/jobs/weight/stock";
import { CabooseJob } from "server/jobs/whistle/caboose";
import { PointsJob } from "server/jobs/whistle/points";
import { SignalJob } from "server/jobs/whistle/signal";
import { JobId } from "shared/jobs/catalog";

type Maker = (scene: Scene) => Scenario;

const MAKERS: Partial<Record<JobId, Record<string, Maker>>> = {
	payroll: {
		line: (scene) => new LineJob(scene),
		shift: (scene) => new ShiftJob(scene),
		truck: (scene) => new TruckJob(scene),
	},
	"tow yard": {
		side: (scene) => new SideJob(scene),
		hook: (scene) => new HookJob(scene),
		decoy: (scene) => new DecoyJob(scene),
	},
	"double cross": {
		places: (scene) => new PlacesJob(scene),
		down: (scene) => new DownJob(scene),
		counter: (scene) => new OfferJob(scene),
	},
	"house cut": {
		ring: (scene) => new RingJob(scene),
		purse: (scene) => new PurseJob(scene),
		corner: (scene) => new CornerJob(scene),
	},
	"seat for sal": {
		table: (scene) => new TableJob(scene),
		toast: (scene) => new ToastJob(scene),
		two: (scene) => new TwoJob(scene),
	},
	"familiar voice": {
		tape: (scene) => new TapeJob(scene),
		air: (scene) => new AirJob(scene),
		dead: (scene) => new DeadJob(scene),
	},
	"empty chair": {
		rolling: (scene) => new RollingJob(scene),
		double: (scene) => new DoubleJob(scene),
		wheels: (scene) => new WheelsJob(scene),
	},
	"paid in full": {
		press: (scene) => new PressJob(scene),
		extra: (scene) => new ExtraJob(scene),
		live: (scene) => new LiveJob(scene),
	},
	tuesday: {
		sting: (scene) => new StingJob(scene),
		counter: (scene) => new CounterJob(scene),
		regulars: (scene) => new RegularsJob(scene),
	},
	"last fare": {
		meter: (scene) => new MeterJob(scene),
		radio: (scene) => new RadioJob(scene),
		backseat: (scene) => new BackseatJob(scene),
	},
	pickup: {
		case: (scene) => new CaseJob(scene),
		floor: (scene) => new FloorJob(scene),
		way: (scene) => new WayJob(scene),
	},
	"short weight": {
		crane: (scene) => new CraneJob(scene),
		balance: (scene) => new BalanceJob(scene),
		stock: (scene) => new StockJob(scene),
	},
	"night whistle": {
		line: (scene) => new PointsJob(scene),
		caboose: (scene) => new CabooseJob(scene),
		signal: (scene) => new SignalJob(scene),
	},
};

export function makeScenario(job: JobId, version: string, scene: Scene): Scenario | undefined {
	return MAKERS[job]?.[version]?.(scene);
}

export function hasScenario(job: JobId, version: string): boolean {
	return MAKERS[job]?.[version] !== undefined;
}
