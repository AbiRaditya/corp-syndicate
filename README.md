# Mafia Districts

A Roblox game for phone and PC. You run a mafia family in Ironvale, a late-1990s industrial
city: hire a crew, build a district, and raid the other families on your server.

Built with [roblox-ts](https://roblox-ts.com/) (TypeScript compiled to Luau) and
[Rojo](https://rojo.space/). "Mafia Districts" is a working title.

## Where it stands

The whole loop can be played alone or with others:

- **Fighting:** light and heavy strikes, combos, guard, parry and a sidestep, with joints that give way
  when somebody is hit. Whoever is knocked down is thrown a few steps and sits up where help can reach them. Guns come from Nell's market, one per crew, with bought ammunition.
- **Crew:** recruits share the work by themselves. The Boss starts something, one fetches the case, the other covers.
  Specialty, learned habit and one of fourteen traits decide who does what. A trait also shows in how they guard your
  block and what they do in the pool hall when nobody needs them. A wheel gives orders that always come first, now or
  together on a signal.
- **People:** every recruit is generated once with a face, a past, ten attributes, a talent to discover, friends,
  arguments and a goal that leaves something behind in the pool hall. A dressing room gives them three looks. The work
  leaves habits, healed scars and at most one lasting injury.
- **Jobs:** 14 jobs, listed in `src/shared/jobs/catalog.ts`. They are being rebuilt one by one into places of their own,
  with an arrival, two ways in, three surprises and something that is remembered. Payroll Run is the first. The first
  test shows three of them (`FIRST_TEST`). The rest open with a tester shortcut in Settings.
- **Driving:** gas, brake and a handbrake to slide with. A car that is stuck can be put back where it last had room.
- **Taking the district:** four chapters. Scout, do a favor, spoil a plan and pick one of two tricks for the fight. The
  last one is a stand on the defense you built. Holding all five areas opens raids in both directions.
- **Defense and raids:** place cover, post guards, test it for free and publish it. It defends the block even while
  you are away. Recruits who come along on a raid can die if nobody carries them out in time.
- **Other Bosses:** one shared Strip, visits to each other's blocks, rivalries, friendly practice, a job for two
  families, alliances and a weekend Motor Show.

Raids are fought on a private copy of the district, so an absent family's raid runs exactly like a live one.

Built but switched off: the Robux shelf (`SHOP_OPEN` in `src/shared/shop/offers.ts`, which needs its pass numbers)
and the Ironvale Cup (`CUP_OPEN` in `src/shared/family/community/cup.ts`, for when enough people play).
Finished models are not part of this repository. Without them every place shows its plain blocks.

## Run it

Install the tools with [Rokit](https://github.com/rojo-rbx/rokit) (`rokit install`), then:

```bash
pnpm install
pnpm build
pnpm lint
pnpm test
rojo build -o mafia-districts.rbxlx
```

Open `mafia-districts.rbxlx` in Roblox Studio and press Play.

| Action                                       | PC                                                                    | Phone                                     |
| -------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------- |
| Light strike, heavy strike                   | Click, hold click                                                     | Tap Strike, hold Strike                   |
| Guard, or parry just in time                 | Hold right click                                                      | Hold Guard                                |
| Sidestep                                     | `F` and a direction                                                   | Step                                      |
| Toss something, while nobody knows           | `Z`                                                                   | Toss                                      |
| Draw or holster a gun, reload                | `V`, `R`                                                              | Tap the gun                               |
| Steer, gas                                   | `A` `D`, `W`                                                          | The stick, Gas                            |
| Brake, then press again to reverse           | `S`                                                                   | Brake                                     |
| Handbrake, horn, lights                      | `Space`, `H`, `L`                                                     | Their buttons                             |
| Put a stuck car back                         | Hold `R`                                                              | Hold Recover                              |
| Manage the family                            | `B`                                                                   | Back room                                 |
| Choose a raid                                | `T`                                                                   | Raids                                     |
| Take, load, lift, recover, open or drive off | Hold `E`                                                              | Hold the red button                       |
| Grab, flip, roll or slam what stands about   | `E`                                                                   | Red button                                |
| Throw what you hold                          | `E` in a fight, `Z` while nobody knows                                | Red button, Toss                          |
| Put down                                     | `E`                                                                   | Red button                                |
| Run                                          | Hold `Shift`                                                          | Run                                       |
| Order a recruit                              | `1` or `2`, then click a part of the wheel. Or hold, point and let go | Tap a portrait, then a part of the wheel  |
| Send everyone who is ready                   | `C`                                                                   | Go                                        |
| Call everyone back                           | `G`                                                                   | Regroup                                   |
| Change weapon                                | Click its name                                                        | Tap its name                              |
| Skip a cinematic                             | `X`                                                                   | Skip                                      |
| Play pool                                    | Point to aim, hold, pull back and let go. `V` looks along the cue     | Drag to aim, pull the cue down and let go |
| Play the piano                               | `1` to `8`. `T` shows a tune, `E` gets up                             | Tap the keys                              |

## Where things are

- `src/shared/config/balance.ts`: every tuning number.
- `src/shared/world/`: the Strip, a family's district and the factory as plain data, and where private places are.
- `src/shared/jobs/`: every job, what opens it, which version comes next, and each version's map and rules.
- `src/server/jobs/`: one file or folder per playable version. `JobService` does what all jobs share, and `staged.ts` is
  the base for a job told in stages.
- `src/shared/places/`: whole places as plain data, with their crowds and sounds. `src/server/places/` puts them up and
  `src/client/places/` draws the people, steam and hooks on every screen.
- `src/shared/props/`, `src/server/props/`, `src/client/props/`: chairs, barrels, doors and everything else in a room that a
  fight can use. A place lists its own in a few lines (`places/steelworksThings.ts`, `raid/streetThings.ts`) and a job calls
  `scene.furnish(...)` once. `held.ts` and `kinds.ts` hold the numbers, `tastes.ts` who likes what.
- `src/shared/watch/`, `src/server/watch/`: people on watch who see, hear, search and raise the alarm.
- `src/shared/carry/`, `combat/`, `crew/`: the rules for carrying, fighting and crew decisions. `crew/choose.ts` says who
  does what, `crew/traits.ts` holds what each trait likes, and `src/server/services/crew/TeamMind.ts` feeds both.
- `src/shared/family/home/`: life at the pool hall. `signature.ts` is how each person stands, walks and says hello,
  `solo.ts` what every trait does alone, `scenes.ts` what a few of them do together, `games.ts` darts and "Which hand?"
  with the Boss, and `freeTime.ts` who goes where. What hands and bodies do is in `gestures.ts`, `antics.ts` and `tells.ts`. `people/pasts.ts` holds everybody's object and old habit.
  `src/server/services/home/Hall.ts` acts it all out. None of it is saved, and none of it pays.
- `src/shared/family/home/toys.ts`: everything at home that answers when it is touched, from the piano to the cat. One play
  each in `src/server/services/home/toys/`, and what only a screen can do in `src/client/toys/`. To add one: a `Toy` with a
  place, a label, a noise and who has something to say about it, returned from a maker that is on the list in `ToyBox.ts`.
  They stand at home and nowhere else, so raids and jobs never meet them.
- `src/shared/family/pool/`: eight-ball, for the Boss and for people among themselves. `physics.ts` slides, rolls and
  spins the balls the same way on the server and on every screen, `rules.ts` follows the World Pool-Billiard Association,
  `aim.ts` finds shots, `stance.ts` is where and how to stand for one, `minds.ts` is how well each trait plays, and `style.ts` what that looks like.
  `src/client/combat/Cueing.ts` bends bodies over the table and puts both hands on the cue. `src/server/world/PoolSet.ts` cuts the table and the balls.
  `src/server/services/home/PoolGame.ts` runs it and `src/client/controllers/PoolController.ts` aims and hits.
- The tone: people may be silly, the world is not. Jokes belong in what they do and say. Places and things look real and worn.
- `src/shared/campaign/`, `src/server/campaign/`: the four chapters, their scenes and fights, and what to do next.
- `src/shared/cinematic/`: short scenes as plain data. How to write and play one is in [docs/cinematics.md](docs/cinematics.md).
- `src/shared/sim/`: driving and the sidestep, worked out on the player's screen and the server alike.
- `src/shared/defense/`, `raid/`, `family/`: defense plans, raids and what they change, and the family.
- `src/shared/family/testRound.ts`: shortcuts for testers. Turn `TEST_ROUND` off before opening the game up.
- `src/server/`: builds the world and decides everything.
- `src/client/`: controls and on-screen buttons only.
- `src/tests/`: tests that run without Studio, using Lune.

## Credits

Bodies fall with Roblox's own R15 joints (`src/server/ragdoll/NativeBody.ts`). The fallback for other bodies
(`src/server/ragdoll/Falldown.ts`) is adapted from
[rbxts-falldown](https://github.com/IrishFix/rbxts-falldown) by irishfix, under the MIT License.

Sounds are free ones from the Creator Store, mostly by ProSoundEffects. The engine loop is by SpartanXGeneral and the
car horn by zwierze24.
