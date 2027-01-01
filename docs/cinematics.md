# Cinematics

A cinematic is a short scene that a Boss watches: a few camera shots with something said, shown and done meanwhile. It
is plain data in `src/shared/cinematic/library.ts`, and one call on the server plays it. Nobody has to write camera code.

It is only something to look at. It never decides, pays or saves anything, and a player may skip it at any time. So do
what matters before it starts or in `over`, never in an event halfway.

## One from start to end

**1. Write it** in `CINEMATICS`. Roles, places and words are what the caller hands in.

```ts
"rosa says goodbye": cinematic({
	roles: ["friend"],
	places: ["door"],
	words: ["friend"],
	shots: [
		// From inside the hall, slowly closer.
		{ on: "door", eye: [3, 5, 18], to: { eye: [2, 5, 12] }, seconds: 4 },
		// Her face. The camera goes along if she walks.
		{ on: "friend", eye: [1.5, 1.5, 6], view: 42, seconds: 4 },
		// Glide off to the side, and look at the door past her.
		{ on: "friend", eye: [-3, 3, -7], look: "door", orbit: 15, seconds: 4, glide: 1 },
	],
	cues: [
		{ kind: "title", at: 0.6, text: "Last night in town", seconds: 3 },
		{ kind: "face", at: 4, who: "friend", feels: "sad" },
		{ kind: "gesture", at: 4, who: "friend", gesture: "wave" },
		{ kind: "line", at: 4.4, who: "{friend}", by: "friend", text: "Water the plant, Boss. Not the plastic one." },
		{ kind: "fade", at: 11, to: "black", seconds: 1 },
	],
}),
```

**2. Play it** from any service that has `Services`, or from a job or chapter through `this.scene.on`:

```ts
const door = this.scene.place({ x: 34, z: -106 });
const stop = this.scene.on.cinematics.play(
	"rosa says goodbye",
	{ player: family.player },
	{
		places: { door: CFrame.lookAt(door, door.add(new Vector3(1, 0, 0))) },
		cast: { friend: body.model },
		words: { friend: "Rosa" },
	},
	(endings) => print(endings.get(family.id)),
);
```

`play` does not wait. The types ask for exactly the places, bodies and words that the cinematic has.

**3. Run `pnpm test`.** It checks every cinematic in the library and says in words what is wrong with one.

## Who sees it

| Audience                            | Who                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `{ player }`                        | One player. A `Family` can be handed in as it is                                            |
| `{ players: [a.player, b.player] }` | Several, such as both families of a job for two                                             |
| `{ near, within }`                  | Everybody within so many studs of a place. Whoever is watching something else is left alone |

All of them start at the same server time. `over` is told once, with how it was for each user id: `"ended"`,
`"skipped"`, `"interrupted"`, `"left"` or `"no answer"`. It comes at the latest 2 seconds after the end. Before the
start, up to 5 seconds can go by while a place far away is sent to a screen. `play` returns a function that cuts it off.

## Shots

An offset is `[right, up, ahead]` in studs, measured from `on` and the way it faces. So `ahead: 6` stands in front of
somebody and sees their face. A place is measured from the ground, a person from the middle of their body.

| Field         | Meaning                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `on`, `eye`   | What the camera is measured from, and where it is. It goes along with somebody who walks, without swinging round when they turn |
| `look`, `aim` | What it looks at when that is something else, and where exactly. Otherwise a face                                               |
| `view`        | Field of view, 55 when missing. Lower is closer                                                                                 |
| `to`          | Where the shot ends. Whatever is left out stays as it was                                                                       |
| `orbit`       | Degrees round `on` during the shot, towards their right                                                                         |
| `ease`        | `"in out"`, or `"linear"`, `"in"`, `"out"`                                                                                      |
| `glide`       | Seconds to move over from the shot before, instead of a cut                                                                     |

The camera does not know about walls. Pick offsets that are clear, and mind furniture that can be somewhere else.

## Cues

Written in the order they start, with `at` in seconds from the beginning.

| Kind      | What it does                                                                                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `line`    | Somebody speaks, for as long as it takes to read. Give `seconds` for longer. `who` is the name over the words, and `by` the role whose mouth moves                                |
| `title`   | Large words in the middle, with a smaller line `under` them                                                                                                                       |
| `fade`    | To `"black"`, and dark until one to `"clear"`                                                                                                                                     |
| `gesture` | Any gesture of `src/shared/family/home/gestures.ts`. Only bodies that can fight and whoever is about at home can do them                                                          |
| `face`    | What somebody's face does: `feels` is one of `src/shared/face/expressions.ts`, `looks` the role or place they have their eyes on. It stays until their next one, or for `seconds` |
| `sound`   | `rbxassetid://` and a number. Leave it empty until there is one                                                                                                                   |
| `event`   | Something of its own on this screen. `startCinematics` in `main.client.ts` returns the player: `cinematics.when("lamp", () => …)`                                                 |

Faces do a lot by themselves. They blink, everybody looks at whoever speaks, and without a `face` cue they go along with
their gesture: somebody who is `startled` also looks it. A player's own head joins in when Roblox made it to move, and
holds still when it did not.

`{friend}` in a text becomes the word that was handed in. Words that a player typed have to be filtered first.

## What the player gets

- The street, its buttons, chat and name plates step aside, and all controls rest, walking included. Whatever is held
  down counts as let go. So do not start one in the middle of a fight, or where standing still hurts.
- `X`, or the Skip button for a thumb, from 0.8 seconds in.
- Without movement when Roblox's Reduce Motion or the game's own calm setting is on: every shot is a still of what it
  would have ended on, and there are only cuts.
- It ends by itself when they fall, get a new body, or somebody raids their block. Camera, screens and controls are given
  back in every case, also after a mistake in the code. Notices and captions that come in meanwhile are not seen.
- Somebody who is gone or not loaded is filmed where they were last seen.

## Trying one

`"new in the hall"` shows a little of everything, and nothing in the game plays it yet. To see it, put this at the end of
`main.server.ts` for a moment, stand in the pool hall and wait:

```ts
task.delay(20, () => {
	for (const family of families.all()) {
		const boss = fighters.get(bossId(family.id));
		if (boss === undefined) continue;
		const thing = boss.root.CFrame.mul(new CFrame(0, -3, -8)).mul(CFrame.Angles(0, math.pi, 0));
		cinematics.play(
			"new in the hall",
			family,
			{
				places: { thing },
				cast: { boss: boss.model, friend: boss.model },
				words: { thing: "The new table", friend: "Rosa" },
			},
			(endings) => print(endings.get(family.id)),
		);
	}
});
```
