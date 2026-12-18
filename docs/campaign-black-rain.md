# Himmelsflut · Campaign 01 — Black Rain

First *playable mission slice* on `feature/campaign-black-rain-coop`.

## Player flow

1. From the home screen select **Kampagne Solo** or **Kampagne Koop** (2–4 people). Every player can fight; the entire team shares the same objectives.
2. Follow the temporary blue beacon to the field hospital (coordinates 31, 1).
3. Activate the three orange generators in any order by standing within 2.8 m and pressing **G**. Each turns green for the whole party.
4. Defend the station against a twelve-enemy wave (one new enemy every two seconds, max six concurrently).
5. Defeat the spawned hammer boss. The mission ends for everyone.
6. Replay with a ready vote. Survival mode is unchanged.

## Current limitations

This is an alpha **vertical slice**, not a complete cinematic campaign. The current environment is reused from Aschenstadt; the field hospital is a temporary beacon, not yet a unique hospital building. There are no cutscenes, checkpoint persistence, rescue interactions, campaign rewards, or dedicated matchmaking. Existing 10-character private room codes are reused. Only progress within the live room is synchronized and reset on rematch. There is no late join during active play.

## Technical design

- `shared/campaign.ts` defines mission data, stages and positions; `Snapshot.campaign` replicates stage, generator flags and boss ID.
- `server/campaign.ts` owns transitions and validation. Clients cannot fake activation from a distance.
- `server/simulation.ts` runs the mission instead of timed survival and uses the existing enemies, combat, physics and networking.
- `client/campaignWorld.ts` renders temporary generator props, and `client/campaignHud.ts` displays objectives and distance.
- `test/campaign.test.ts` exercises shared progression, validation and mission end.

Next: replace the hospital beacon with a unique, navigable hospital environment; add markers and story audio; introduce defend-zone damage, party revive and checkpoints before expanding to Chapter 02.
