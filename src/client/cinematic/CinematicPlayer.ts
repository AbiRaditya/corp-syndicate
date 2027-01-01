/**
 * Plays a cinematic on this screen. It borrows the camera, the controls and
 * whatever is on screen, and gives all of it back however it is over: seen to
 * the end, skipped, cut off, or broken.
 */

import { CinematicScreen } from "client/cinematic/CinematicScreen";
import { takeCamera, takeControls, takeNameplates } from "client/cinematic/handover";
import { showClearly } from "client/camera/view";
import { BodyPoser } from "client/combat/BodyPoser";
import { isCalm } from "client/combat/comfort";
import { bind } from "client/input";
import { drawCurtain, raiseCurtain } from "client/ui/curtain";
import { allFighters, myRaid } from "client/world";
import { FacePlayer } from "client/face/FacePlayer";
import { Speech, speechFor } from "shared/face/talk";
import { Cinematic, SoundCue } from "shared/cinematic/cinematic";
import { CINEMATICS } from "shared/cinematic/library";
import { Answer, Show } from "shared/cinematic/showing";
import {
	Anchor,
	cameraAt,
	facesAt,
	filled,
	gesturesAt,
	happened,
	lengthOf,
	onScreenAt,
	secondsOfLine,
} from "shared/cinematic/timeline";
import { writeGesture } from "shared/family/home/gestures";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const SoundService = game.GetService("SoundService");
const Workspace = game.GetService("Workspace");

const STEP = "Cinematic";
/** From the street into the dark, and from the dark into the first picture. */
const DIP_SECONDS = 0.35;
const BARS_SECONDS = 0.5;
/** Whatever they were pressing a moment ago was not meant for this. */
const SKIP_AFTER = 0.8;
/** Somebody who comes in late does not hear everything they have missed at once. */
const STALE_SECONDS = 0.5;
/** Without a moving camera, a picture of somebody who walks is only taken again this often. */
const HOLD_SECONDS = 3;
const LOOKS_EVERY = 0.1;
/** Somebody is done talking a little before their words are gone. */
const SPOKEN = 0.9;
const LEVEL = new Vector3(1, 0, 1);
const NORTH = new Vector3(0, 0, -1);

/** What a cinematic has to make way for. */
interface Situation {
	readonly body: Model | undefined;
	readonly down: boolean;
	/** Somebody is raiding their block, and they can still join in. */
	readonly alarm: boolean;
}

interface Playing {
	readonly show: Show;
	readonly plot: Cinematic;
	readonly seconds: number;
	readonly over: (how: Answer) => void;
	readonly giveBack: Array<() => void>;
	/** Which way everybody faced when a shot began. */
	readonly held: Map<string, Anchor>;
	/** Where everybody was when this screen last saw them. */
	readonly seen: Map<string, CFrame>;
	readonly start: Situation;
	/** What mouths do for each line, once it has come up. */
	readonly speeches: Map<string, Speech>;
	hasCamera: boolean;
	/** Sounds and events are done up to here. */
	doneUntil: number;
	lookedAt: number;
}

function situation(): Situation {
	const me = allFighters().find((each) => each.mine && each.slot === 0);
	const raid = myRaid();
	return {
		body: Players.LocalPlayer.Character,
		down: me?.down === true,
		alarm: raid?.role === "away" && raid.phase === "prepare",
	};
}

function anchorOf(frame: CFrame): Anchor {
	const flat = frame.LookVector.mul(LEVEL);
	return { at: frame.Position, ahead: flat.Magnitude > 0.05 ? flat.Unit : NORTH };
}

/** Missing while none of it is loaded here. */
function frameOf(who: PVInstance | undefined): CFrame | undefined {
	if (who === undefined || !who.IsDescendantOf(Workspace)) return undefined;
	const loaded = who.IsA("BasePart") || who.FindFirstChildWhichIsA("BasePart", true) !== undefined;
	return loaded ? who.GetPivot() : undefined;
}

export class CinematicPlayer {
	private readonly screen = new CinematicScreen();
	private readonly context = new Instance("InputContext");
	private readonly events = new Map<string, () => void>();
	private playing: Playing | undefined;

	constructor(
		private readonly poser: BodyPoser,
		private readonly faces: FacePlayer,
	) {
		this.context.Name = "CinematicInput";
		this.context.Enabled = false;
		this.context.Parent = Players.LocalPlayer;
		bind({ name: "SkipCinematic", key: Enum.KeyCode.X, button: this.screen.skip, context: this.context }, () => {
			if (this.elapsed() >= SKIP_AFTER) this.finish("skipped");
		});
	}

	/** What an event in a cinematic does on this screen. A cinematic that is skipped never gets to it. */
	public when(event: string, run: () => void): void {
		this.events.set(event, run);
	}

	/** The one before it is cut off. `over` is told once, whatever happens. */
	public play(show: Show, over: (how: Answer) => void): void {
		this.finish("interrupted");
		const plot = CINEMATICS[show.id] as Cinematic;
		const playing: Playing = {
			show,
			plot,
			seconds: lengthOf(plot),
			over,
			giveBack: [],
			held: new Map(),
			seen: new Map(),
			start: situation(),
			speeches: new Map(),
			hasCamera: false,
			doneUntil: -1,
			lookedAt: os.clock(),
		};
		this.playing = playing;
		this.guarded(() => {
			playing.giveBack.push(raiseCurtain);
			drawCurtain(this.screen.guis);
			playing.giveBack.push(takeControls(this.context));
			playing.giveBack.push(takeNameplates());
			this.context.Enabled = true;
			this.screen.begin();
			// After everything else that has an opinion about the camera.
			RunService.BindToRenderStep(STEP, Enum.RenderPriority.Last.Value, () =>
				this.guarded(() => this.step(playing)),
			);
		});
	}

	/** Cut it off, if this is the one. */
	public stop(run: number): void {
		if (this.playing?.show.run === run) this.finish("interrupted");
	}

	public isPlaying(): boolean {
		return this.playing !== undefined;
	}

	/** A mistake in here may spoil the picture, but never the game after it. */
	private guarded(run: () => void): void {
		const [ok, problem] = pcall(run);
		if (ok) return;
		warn(`[Cinematic] ${this.playing?.show.id}: ${problem}`);
		this.finish("interrupted");
	}

	private elapsed(): number {
		return this.playing !== undefined ? Workspace.GetServerTimeNow() - this.playing.show.startsAt : 0;
	}

	private finish(how: Answer): void {
		const { playing } = this;
		if (playing === undefined) return;
		this.playing = undefined;
		RunService.UnbindFromRenderStep(STEP);
		this.context.Enabled = false;
		for (const { who } of this.castOf(playing)) {
			if (who === undefined) continue;
			this.poser.staged.delete(who);
			this.faces.staged.delete(who);
		}
		for (const back of playing.giveBack) {
			const [ok, problem] = pcall(back);
			if (!ok) warn(`[Cinematic] ${problem}`);
		}
		this.screen.leave(how !== "interrupted");
		playing.over(how);
	}

	private castOf({ plot, show }: Playing): Array<{ readonly role: string; readonly who: Instance | undefined }> {
		return plot.roles.map((role) => ({ role, who: show.cast[role].who }));
	}

	// ── Every frame ────────────────────────────────────────────────────────

	private step(playing: Playing): void {
		const { plot, seconds, show } = playing;
		if (this.isCalledAway(playing)) {
			this.finish("interrupted");
			return;
		}
		const elapsed = this.elapsed();
		if (elapsed >= seconds) {
			this.finish("ended");
			return;
		}
		const calm = isCalm();
		const onScreen = onScreenAt(plot, elapsed);
		const dip = 1 - math.min(1, math.abs(elapsed) / DIP_SECONDS);
		this.screen.show(
			{
				...onScreen,
				line: elapsed >= 0 ? onScreen.line : undefined,
				dark: math.max(onScreen.dark, dip),
				bars: calm ? 1 : math.clamp((elapsed + DIP_SECONDS) / BARS_SECONDS, 0, 1),
				canSkip: elapsed >= SKIP_AFTER,
			},
			show.words,
		);
		// Until it is dark the street goes on, seen by its own camera.
		if (elapsed < 0) return;
		this.turnCamera(playing, elapsed, calm);
		this.direct(playing, elapsed);
		for (const cue of happened(plot, playing.doneUntil, elapsed)) {
			if (cue.kind === "event") this.events.get(cue.name)?.();
			else if (elapsed - cue.at < STALE_SECONDS) this.sound(playing, cue);
		}
		playing.doneUntil = elapsed;
	}

	/** They have fallen, got a new body, or are needed at home. Whatever was already so when it began is fine. */
	private isCalledAway(playing: Playing): boolean {
		const { start } = playing;
		if (Players.LocalPlayer.Character !== start.body) return true;
		if (os.clock() - playing.lookedAt < LOOKS_EVERY) return false;
		playing.lookedAt = os.clock();
		const now = situation();
		return (now.down && !start.down) || (now.alarm && !start.alarm);
	}

	private turnCamera(playing: Playing, elapsed: number, calm: boolean): void {
		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		if (!playing.hasCamera) {
			playing.hasCamera = true;
			playing.giveBack.push(takeCamera());
		}
		const hold = calm ? math.floor(elapsed / HOLD_SECONDS) : 0;
		const { eye, aim, view } = cameraAt(
			playing.plot,
			elapsed,
			(subject, shot) => this.anchor(playing, subject, `${shot} ${hold} ${subject}`, calm),
			calm,
		);
		// Being moved to another place hands the camera back to Roblox.
		camera.CameraType = Enum.CameraType.Scriptable;
		camera.FieldOfView = view;
		if (aim.sub(eye).Magnitude > 0.05) camera.CFrame = CFrame.lookAt(eye, aim);
		camera.Focus = new CFrame(aim);
		// Nobody who has a part in it makes way, only whoever walks into the picture.
		const keep = new Array<Instance>();
		for (const { who } of this.castOf(playing)) if (who !== undefined) keep.push(who);
		showClearly({ eye, ends: [aim], keep, first: true });
	}

	/** The camera goes along with somebody, but keeps to the side it began on. */
	private anchor({ show, held, seen }: Playing, subject: string, key: string, calm: boolean): Anchor {
		const place = show.places[subject] as CFrame | undefined;
		if (place !== undefined) return anchorOf(place);
		const { who, at } = show.cast[subject];
		const frame = frameOf(who);
		if (frame !== undefined) seen.set(subject, frame);
		const now = anchorOf(frame ?? seen.get(subject) ?? at);
		const began = held.get(key);
		if (began === undefined) {
			held.set(key, now);
			return now;
		}
		return calm ? began : { at: now.at, ahead: began.ahead };
	}

	private direct(playing: Playing, elapsed: number): void {
		const gestures = gesturesAt(playing.plot, elapsed);
		for (const { role, who } of this.castOf(playing)) {
			if (who === undefined) continue;
			const now = gestures.get(role);
			if (now === undefined) this.poser.staged.delete(who);
			else this.poser.staged.set(who, writeGesture(now.cue.gesture, now.index));
		}
		this.directFaces(playing, elapsed);
	}

	/** Everybody looks at whoever speaks, unless they were told to look somewhere else. */
	private directFaces(playing: Playing, elapsed: number): void {
		const { plot, show } = playing;
		const told = facesAt(plot, elapsed);
		const { line } = onScreenAt(plot, elapsed);
		for (const { role, who } of this.castOf(playing)) {
			if (who === undefined) continue;
			const { feels, looks } = told.get(role) ?? {};
			const speaks = line !== undefined && line.by === role;
			const at = looks ?? (speaks ? undefined : line?.by);
			this.faces.staged.set(who, {
				feels,
				looksAt: at !== undefined ? this.faceOf(playing, at) : undefined,
				speech: speaks ? this.speechOf(playing, filled(line.text, show.words), secondsOfLine(line)) : undefined,
				elapsed: speaks ? elapsed - line.at : undefined,
			});
		}
	}

	private speechOf({ speeches }: Playing, text: string, seconds: number): Speech {
		const known = speeches.get(text);
		if (known !== undefined) return known;
		const speech = speechFor(text, seconds * SPOKEN);
		speeches.set(text, speech);
		return speech;
	}

	/** Where somebody's eyes are, or about that high in a place. */
	private faceOf({ show }: Playing, subject: string): Vector3 | undefined {
		const place = show.places[subject] as CFrame | undefined;
		if (place !== undefined) return place.Position.add(new Vector3(0, 4.5, 0));
		const { who } = show.cast[subject];
		const head = who?.FindFirstChild("Head");
		if (head !== undefined && head.IsA("BasePart")) return head.Position;
		return frameOf(who)?.Position;
	}

	private sound({ giveBack }: Playing, { id, volume = 0.5 }: SoundCue): void {
		if (id === "") return;
		const sound = new Instance("Sound");
		sound.Name = "CinematicSound";
		sound.SoundId = id;
		sound.Volume = volume;
		sound.Parent = SoundService;
		sound.Play();
		giveBack.push(() => sound.Destroy());
	}
}
