/** Which scene belongs to which step of which chapter. */

import { ChapterScene } from "server/campaign/chapterScene";
import { LastCarScene } from "server/campaign/garage/lastCar";
import { RoutineScene } from "server/campaign/garage/routine";
import { ShiftScene } from "server/campaign/garage/shift";
import { CraneScene } from "server/campaign/freight/crane";
import { DispatchScene } from "server/campaign/freight/dispatch";
import { ManifestScene } from "server/campaign/freight/manifest";
import { CanopyScene } from "server/campaign/market/canopies";
import { CartsScene } from "server/campaign/market/carts";
import { CrossingScene } from "server/campaign/market/crossing";
import { ChalkScene } from "server/campaign/viaduct/chalk";
import { LightsScene } from "server/campaign/viaduct/lights";
import { RaceScene } from "server/campaign/viaduct/race";
import { Scene } from "server/jobs/scene";
import { Target } from "shared/campaign/chapters";

export type SafeStep = "scout" | "favor" | "disrupt";
type Scenes = Record<SafeStep, new (scene: Scene) => ChapterScene>;

const SCENES: Record<Target, Scenes> = {
	"garage row": { scout: ShiftScene, favor: LastCarScene, disrupt: RoutineScene },
	"market square": { scout: CrossingScene, favor: CanopyScene, disrupt: CartsScene },
	"freight yard": { scout: ManifestScene, favor: CraneScene, disrupt: DispatchScene },
	"viaduct crossing": { scout: RaceScene, favor: LightsScene, disrupt: ChalkScene },
};

export function makeChapterScene(area: Target, step: SafeStep, scene: Scene): ChapterScene {
	return new SCENES[area][step](scene);
}
