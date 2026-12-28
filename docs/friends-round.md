# The friends round

## Before inviting anyone

1. In Studio, `File > Publish` the place to your own account. Leave it on **Playtest**, not Public.
2. In the Creator Hub, turn on **Studio Access to API Services** only if you want Studio itself to save.
3. On the Creator Hub, under **Places > Access**, keep the maximum at **6** players. The game is ready for 12, but
   try that only once 6 run smoothly on a real phone.
4. Join once yourself, from Roblox and not Studio. The Family screen must **not** say "This place can't save".
5. Do one Payroll Run, leave, join again: your money and crew should still be there.
6. `File > Invite early testers`, up to 10 people. An adult account can invite friends aged 16 or over, or
   trusted friends of any age.

Draft page, for you to change:

- **Name:** Mafia Districts (friends test)
- **Description:** Run a family in Ironvale. Take the district block by block, plan how it defends itself, then
  raid your friends while they raid you. This is an early test: things will change, and progress may be reset.
- **Genre:** Strategy

## What to ask, right after they play

1. When did you first think "one more go"? When did you first want to stop?
2. Which recruit would you save first, and why?
3. When can other players raid you? What happens to your guards if you join in, and if you don't?
4. After you lost something, could you tell where they got through? What did you change?
5. Did paying for the van and crew feel like a choice, or like a fine?
6. Was anything hard to tap, read or find on your phone?
7. Would you play again tomorrow? What for?
8. Which job did you play twice? What did you do differently the second time?

## What to watch for yourself

| Watch | Worry when |
|---|---|
| The first job to the first upgrade | It takes more than five minutes, or they ask for help |
| The four areas before the first raid | They stop at the same area as someone else |
| The alarm | Owners never join, because staying away is safer for their guards |
| Small raids | They win, lose money, and call it unfair |
| Payroll Run after the first time | Fewer than 6 of 10 pick another version when the pay is the same |
| Last Fare and the diner | They can't say what gave the answer away, so they were guessing |
| Nobody left to raid | They sit out shields and waits instead of doing something |

How far everyone gets is also counted on the Creator Hub, under **Analytics > Funnels** (onboarding) and
**Custom events**.

## During the test

**Family > History > Tester shortcuts** clears waits, adds cash, hands over the whole district, opens every job or
starts a family over. To wipe everyone's progress between rounds, change `SAVE_ROUND` in `src/shared/family/testRound.ts`. Turn
`TEST_ROUND` off there before the game opens to anyone else.
