# Mafia Districts

A Roblox game for phone and PC. You run a mafia family in Ironvale, a late-1990s industrial
city: hire a crew, build a district, and raid the other families on your server.

Built with [roblox-ts](https://roblox-ts.com/) (TypeScript compiled to Luau) and
[Rojo](https://rojo.space/). "Mafia Districts" is a working title.

## Where it stands

A greybox street with six districts, carrying and delivery, melee and gun fighting, and two crew
members who take orders. Two practice rivals guard each occupied district. There are no raids between
players and no saving yet.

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
| Take, load, lift or put down | `E` | Red button |
| Run | Hold `Shift` | Run |
| Order a recruit | `1` or `2`, then click | Tap a portrait, then the street |
| Call everyone back | `G` | Regroup |
| Change weapon | Click its name | Tap its name |

## Where things are

- `src/shared/config/balance.ts`: every tuning number.
- `src/shared/world/`: the district as plain data, and where the six districts sit.
- `src/shared/carry/`, `combat/`, `crew/`: the rules for carrying, fighting and crew decisions.
- `src/server/`: builds the world and decides everything.
- `src/client/`: controls and on-screen buttons only.
- `src/tests/`: tests that run without Studio, using Lune.
