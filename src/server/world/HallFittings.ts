/**
 * What the family has put in its own pool hall to pass the time. Real, worn
 * things. They only ever stand at home: where people raid or fight
 * the hall is as bare as it always was, so cover and ways through stay the same.
 */

import { HallGames } from "server/world/HallGames";
import { Workbench } from "server/world/Workbench";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
const rgb = Color3.fromRGB;
const WALNUT = rgb(76, 48, 34);
const OAK = rgb(122, 82, 52);
const BLACK = rgb(28, 26, 28);
const STEEL = rgb(122, 126, 130);
const BRASS = rgb(150, 118, 62);
const IVORY = rgb(212, 204, 184);
const LEATHER = rgb(92, 38, 34);
const SLATE = rgb(38, 46, 44);
const CORK = rgb(132, 98, 66);
const CLAY = rgb(130, 78, 56);
const LEAF = rgb(62, 86, 54);
const AMBER = rgb(118, 72, 34);
const CHALK = rgb(214, 214, 204);
/** Dim when nobody has put anything on. */
const RESTING_GLOW = 0.15;
const PLAYING_GLOW = 0.6;
const MOST_ROWS = 6;

export class HallFittings extends Workbench {
	private readonly wins = new Map<string, number>();
	private readonly glow: PointLight;
	private readonly title: TextLabel;
	private readonly rows: TextLabel;
	private song = 0;
	public readonly games: HallGames;

	/** `place` turns a spot in the hall into one in the world. */
	constructor(
		place: (spot: Spot) => Spot,
		parent: Instance,
		private readonly songs: ReadonlyArray<string>,
		glides: RemoteEvent,
		rolls: RemoteEvent,
		rng: Rng,
	) {
		super(place, new Instance("Folder"));
		this.folder.Name = "Fittings";
		this.glow = this.jukebox();
		this.gameTable();
		this.dartboard();
		this.pie();
		this.plant();
		[this.title, this.rows] = this.board();
		this.games = new HallGames(place, this.folder, glides, rolls, rng);
		this.folder.Parent = parent;
	}

	private jukebox(): PointLight {
		const z = -96.2;
		this.solid([2.2, 5.6, 3], [33.3, 2.8, z]);
		this.block([2, 4.4, 3], [33.2, 2.2, z], WALNUT, M.Wood);
		this.tube(2, 3, [33.2, 4.3, z], WALNUT, M.Wood);
		// The window with the records in it, and the glass in front.
		this.tube(0.1, 2.3, [34.22, 4.25, z], BLACK);
		this.tube(0.12, 1.5, [34.26, 4.3, z], rgb(44, 40, 42));
		this.tube(0.14, 0.44, [34.28, 4.3, z], LEATHER);
		this.block([0.12, 0.5, 2.1], [34.26, 3.1, z], STEEL, M.Metal, [0, 0, -18]);
		for (let i = -4; i <= 4; i++) this.block([0.16, 0.1, 0.13], [34.34, 3.12, z + i * 0.22], IVORY);
		this.block([0.1, 1.7, 1.9], [34.24, 1.6, z], rgb(66, 54, 44), M.Fabric);
		for (const side of [-1, 1]) {
			const lamp = this.block([0.14, 3.3, 0.18], [34.24, 2.3, z + side * 1.26], AMBER, M.Neon);
			lamp.CastShadow = false;
			this.block([0.16, 4.3, 0.1], [34.24, 2.2, z + side * 1.44], BRASS, M.Metal);
		}
		this.block([2.1, 0.34, 3.1], [33.25, 0.17, z], BLACK, M.Metal);
		const light = new Instance("PointLight");
		light.Color = rgb(255, 186, 110);
		light.Range = 13;
		light.Brightness = RESTING_GLOW;
		light.Parent = this.block([0.2, 0.2, 0.2], [35, 3, z], BLACK);
		(light.Parent as BasePart).Transparency = 1;
		return light;
	}

	private gameTable(): void {
		const [x, z] = [64, -113];
		this.solid([3.9, 3, 3.9], [x, 1.5, z]);
		this.block([4, 0.24, 4], [x, 2.9, z], OAK, M.Wood);
		this.block([3.5, 0.06, 3.5], [x, 3.03, z], rgb(58, 72, 60), M.Fabric);
		this.block([0.5, 2.7, 0.5], [x, 1.4, z], WALNUT, M.Wood);
		for (const turn of [0, 90]) this.block([2.7, 0.2, 0.44], [x, 0.12, z], WALNUT, M.Wood, [0, turn, 0]);
		for (const [dx, dz] of [
			[-3, 1.7],
			[3, 1.7],
			[0, 3],
			[1.9, -3],
		] as const) {
			this.tube(0.3, 1.5, [x + dx, 1.8, z + dz], LEATHER, M.Fabric, [0, 0, 90]);
			this.tube(1.7, 0.3, [x + dx, 0.85, z + dz], STEEL, M.Metal, [0, 0, 90]);
			this.tube(0.12, 1.2, [x + dx, 0.08, z + dz], STEEL, M.Metal, [0, 0, 90]);
		}
	}

	private dartboard(): void {
		const [x, y, z] = [83.8, 5.6, -116.6];
		this.block([0.16, 4, 4], [x, y, z], CORK, M.Fabric);
		for (const [wide, color] of [
			[2.7, BLACK],
			[2.24, IVORY],
			[2.08, rgb(104, 40, 36)],
			[1.96, BLACK],
			[1.2, IVORY],
			[1.06, rgb(46, 78, 58)],
			[0.96, BLACK],
			[0.24, rgb(104, 40, 36)],
		] as const)
			this.tube(0.1 + (2.8 - wide) * 0.04, wide, [x - 0.12, y, z], color, M.Fabric);
		for (const side of [-1, 1]) {
			// The doors of its cabinet, open against the wall.
			this.block([0.2, 3.2, 1.5], [x, y, z + side * 2.7], WALNUT, M.Wood);
			this.block([0.08, 2.6, 1], [x - 0.12, y, z + side * 2.7], SLATE);
		}
		this.block([0.24, 0.03, 3], [76.6, 0.1, z], rgb(150, 144, 126), M.Fabric);
	}

	/** A pie on a stand. The coffee beside it belongs to whoever puts it on. */
	private pie(): void {
		const z = -133.5;
		this.tube(0.08, 1.3, [48.4, 3.96, z], IVORY, M.SmoothPlastic, [0, 0, 90]);
		this.tube(0.3, 1.06, [48.4, 4.12, z], rgb(150, 104, 62), M.Sandstone, [0, 0, 90]);
	}

	private plant(): void {
		const [x, z] = [82, -126];
		this.solid([2.2, 3, 2.2], [x, 1.5, z]);
		this.tube(1.7, 1.9, [x, 0.85, z], CLAY, M.Slate, [0, 0, 90]);
		this.tube(0.26, 2.1, [x, 1.66, z], CLAY, M.Slate, [0, 0, 90]);
		this.tube(0.1, 1.7, [x, 1.76, z], rgb(48, 38, 32), M.Ground, [0, 0, 90]);
		this.tube(2.4, 0.24, [x, 2.9, z], OAK, M.Wood, [0, 0, 90]);
		for (let i = 0; i < 11; i++) {
			// Broad leaves on all sides, higher ones shorter and steeper.
			const angle = i * 137;
			const up = 2.6 + i * 0.32;
			const long = 2.3 - i * 0.11;
			const way = math.rad(angle);
			const [dx, dz] = [math.cos(way) * long * 0.42, -math.sin(way) * long * 0.42];
			const color = LEAF.Lerp(rgb(96, 104, 64), (i % 3) * 0.2);
			this.block([long, 0.06, 0.62], [x + dx, up, z + dz], color, M.Fabric, [0, angle, 20 + i * 3]);
		}
	}

	private board(): [TextLabel, TextLabel] {
		const [x, y, z] = [54, 7, -78.3];
		this.block([6.4, 4.4, 0.24], [x, y, z], WALNUT, M.Wood);
		const slate = this.block([5.9, 3.9, 0.1], [x, y, z - 0.14], SLATE, M.Slate);
		this.block([5.9, 0.16, 0.4], [x, y - 2.1, z - 0.3], WALNUT, M.Wood);
		this.block([0.4, 0.1, 0.12], [x + 1.6, y - 1.98, z - 0.34], CHALK);
		const gui = new Instance("SurfaceGui");
		gui.Face = Enum.NormalId.Front;
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		gui.PixelsPerStud = 40;
		gui.LightInfluence = 1;
		gui.MaxDistance = 60;
		const write = (at: number, height: number, size: number): TextLabel => {
			const label = new Instance("TextLabel");
			label.BackgroundTransparency = 1;
			label.Position = UDim2.fromScale(0.05, at);
			label.Size = UDim2.fromScale(0.9, height);
			label.Font = Enum.Font.PatrickHand;
			label.TextColor3 = CHALK;
			label.TextTransparency = 0.12;
			label.TextSize = size;
			label.TextXAlignment = Enum.TextXAlignment.Left;
			label.TextYAlignment = Enum.TextYAlignment.Top;
			label.Parent = gui;
			return label;
		};
		const title = write(0.05, 0.22, 34);
		const rows = write(0.27, 0.7, 21);
		title.Text = "GAMES WON";
		rows.Text = "Nobody yet.";
		gui.Parent = slate;
		return [title, rows];
	}

	// ── What changes ───────────────────────────────────────────────────────

	public scored(name: string): void {
		this.wins.set(name, (this.wins.get(name) ?? 0) + 1);
		const list = [...this.wins].sort(([, a], [, b]) => a > b);
		this.rows.Text = list
			.filter((_, index) => index < MOST_ROWS)
			.map(([who, times]) => `${who}  ${times <= 10 ? "I".rep(times) : tostring(times)}`)
			.join("\n");
	}

	public playSong(): void {
		this.stopSong();
		this.glow.Brightness = PLAYING_GLOW;
		if (this.songs.size() === 0) return;
		this.song = (this.song + 1) % this.songs.size();
		const sound = new Instance("Sound");
		sound.Name = "Song";
		sound.SoundId = this.songs[this.song];
		sound.Volume = 0.35;
		sound.RollOffMaxDistance = 70;
		sound.RollOffMinDistance = 10;
		sound.Parent = this.glow.Parent;
		sound.Ended.Connect(() => this.stopSong());
		sound.Play();
	}

	public stopSong(): void {
		this.glow.Brightness = RESTING_GLOW;
		this.glow.Parent?.FindFirstChild("Song")?.Destroy();
	}
}
