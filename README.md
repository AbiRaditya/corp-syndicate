# Mafia Districts

A Roblox game for phone and PC. You run a mafia family in Ironvale, a late-1990s industrial
city: hire a crew, build a district, and raid the other families on your server.

Built with [roblox-ts](https://roblox-ts.com/) (TypeScript compiled to Luau) and
[Rojo](https://rojo.space/). "Mafia Districts" is a working title.

## Where it stands

The whole loop can be played alone or with others:

- **The Strip:** everyone on a server shares one car meet, with a pool hall, a garage and a gate to each family's
  own private district. Park your car, show off a recruit, look at other families and practice against them.
- **Jobs:** the pool hall phone offers Payroll Run in three versions, then the first two calls of Sal's story,
  Twice on Tuesday and Last Fare. All 14 jobs are listed in `src/shared/jobs/catalog.ts`; a job shows up once a
  version of it is marked as released.
- **Taking the district:** four areas to win, ending in a last stand on the defense you built. Holding all
  five opens raids in both directions.
- **Defense:** place barriers, the freight fence, a loading bay and a lookout, and give two guards a post or
  a patrol. Test it for free, then publish it. It defends the block even while you are away.
- **Raids:** pay for a van and up to two recruits, and steal from another family. Recruits who come along can
  die if nobody carries them out in time. A block that loses nothing gets cash and a gift from the neighbors.
- **Family:** hire people with specialties, traits and perks, promote them, invest in them and put them in
  charge of a business. Everything is saved between sessions.

Raids are fought on a private copy of the district, so an absent family's raid runs exactly like a live one.

Built but switched off until a later round: Last Pickup. Not built yet: the other jobs and return calls, co-op,
district visits, alliances, the shop, and final models, sounds and animations.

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

| Action | PC | Phone |
|---|---|---|
| Fire or strike | Left click | Fire / Strike |
| Aim, swap shoulder | Hold right click, `Q` | Aim, Swap side |
| Shove, reload | `F`, `R` | Shove, Reload |
| Manage the family | `B` | Family |
| Choose a raid | `T` | Raid |
| Take, load, lift, recover, open or drive off | Hold `E` | Hold the red button |
| Put down | `E` | Red button |
| Run | Hold `Shift` | Run |
| Order a recruit | `1` or `2`, then click | Tap a portrait, then the street |
| Call everyone back | `G` | Regroup |
| Change weapon | Click its name | Tap its name |

## Where things are

- `src/shared/config/balance.ts`: every tuning number.
- `src/shared/world/`: the Strip, a family's district and the factory as plain data, and where private places are.
- `src/shared/jobs/`: every job, what opens it, which version comes next, and each version's map and rules.
- `src/server/jobs/`: one file per playable version. `JobService` does what all jobs share.
- `src/shared/carry/`, `combat/`, `crew/`: the rules for carrying, fighting and crew decisions.
- `src/shared/defense/`, `raid/`, `family/`: defense plans, raids and what they change, and the family.
- `src/shared/family/testRound.ts`: shortcuts for testers. Turn `TEST_ROUND` off before opening the game up.
- `src/server/`: builds the world and decides everything.
- `src/client/`: controls and on-screen buttons only.
- `src/tests/`: tests that run without Studio, using Lune.

## Credits

People going limp (`src/server/ragdoll/Falldown.ts`) is adapted from
[rbxts-falldown](https://github.com/IrishFix/rbxts-falldown) by irishfix, under the MIT License.
