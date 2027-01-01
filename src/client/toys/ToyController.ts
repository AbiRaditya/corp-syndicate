/** The things at home, as this player sees, hears and uses them. The server decides; this makes them feel like something. */

import { BodyPoser } from "client/combat/BodyPoser";
import { Impact } from "client/combat/Impact";
import { CombatController } from "client/controllers/CombatController";
import { Bags } from "client/toys/Bags";
import { startCat } from "client/toys/Cat";
import { Flash } from "client/toys/Flash";
import { LedgerSheet } from "client/toys/LedgerSheet";
import { startPhotoWall } from "client/toys/PhotoWall";
import { PianoScreen } from "client/toys/PianoScreen";
import { Splashes } from "client/toys/Splashes";
import { Hud } from "client/ui/Hud";
import { FighterView } from "client/world";
import { ToyNews } from "shared/family/home/toyNews";
import { RemoteName, waitForRemote } from "shared/remotes";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");
/** Nobody hears a piano from the next block. */
const EARSHOT = 90;

export class ToyController {
	private readonly remote = waitForRemote(RemoteName.Toy);
	private readonly piano: PianoScreen;
	private readonly bags: Bags;
	private readonly ledger: LedgerSheet;
	private readonly flash = new Flash();
	private readonly splashes = new Splashes();

	constructor(hud: Hud, combat: CombatController, impact: Impact, poser: BodyPoser) {
		this.piano = new PianoScreen(hud, (ask) => this.remote.FireServer(ask));
		this.bags = new Bags(impact, poser);
		this.ledger = new LedgerSheet(hud);
		combat.meets = (root) => this.bags.wouldMeet(root);
		startCat();
		startPhotoWall();
		this.remote.OnClientEvent.Connect((news) => this.hear(news as ToyNews));
	}

	private hear(news: ToyNews): void {
		if (news.kind === "piano") this.piano.show(news.open);
		else if (news.kind === "key") {
			const own = news.by === `boss:${Players.LocalPlayer.UserId}`;
			const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
			if (!own && news.at.sub(eye).Magnitude < EARSHOT) this.piano.sound(news.key, news.at);
		} else if (news.kind === "bag") this.bags.hit(news);
		else if (news.kind === "count") this.flash.count(news.left, news.at);
		else if (news.kind === "flash") this.flash.go(news.at);
		else this.ledger.read(news.cuttings);
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.splashes.refresh(fighters);
	}
}
