# RELAYSHIFT — One Puzzle. Infinite Handoffs.

**Solve it. Twist it. Pass it on.**

[![Release candidate](https://img.shields.io/badge/release-v0.5.0--rc1-238636)](https://github.com/guelmbaye/relayshift/tree/v0.5.0-rc1)
[![Devvit](https://img.shields.io/badge/Devvit-0.0.1.46-FF4500)](https://developers.reddit.com/apps/relayshift-game26)
![Tests](https://img.shields.io/badge/tests-40%2F40-brightgreen)
[![Demo](https://img.shields.io/badge/YouTube-gameplay%20demo-FF0000)](https://youtu.be/ZSyWJqhA9Qo)

**Your victory is someone else's next puzzle.**

RELAYSHIFT is a living daily railway puzzle built directly into Reddit. Connect the tracks, deliver your train, and choose a twist that turns your victory into a new playable challenge for another Redditor. Every official handoff extends a persistent community railway.

Created for [Reddit's Game of the Day Hackathon 2026](https://redditgameofday2026.devpost.com/).

[![RELAYSHIFT gameplay](docs/media/01-cover.jpg)](https://youtu.be/ZSyWJqhA9Qo)

## Play and watch

| Resource | Link |
| --- | --- |
| Play on Reddit | [r/RelayShiftGame26](https://www.reddit.com/r/RelayShiftGame26/comments/1xzqq2v/relayshift_one_daily_puzzle_endless_handoffs/) — open the RELAYSHIFT interactive game post |
| Gameplay video | [Watch the jury demo](https://youtu.be/ZSyWJqhA9Qo) |
| Hackathon submission | [RELAYSHIFT on Devpost](https://devpost.com/software/relayshift-one-puzzle-infinite-handoffs) |
| Developer listing | [relayshift-game26](https://developers.reddit.com/apps/relayshift-game26) |
| Frozen source | [v0.5.0-rc1](https://github.com/guelmbaye/relayshift/tree/v0.5.0-rc1) |

No external game installation is required to play from the Reddit post. Sign in with a Reddit account to make an official contribution. The app was installed for hackathon testing; this is not a claim that it has passed general Devvit App Review.

## How to play

1. Open the RELAYSHIFT interactive post and start the daily relay. Use the tutorial if needed.
2. Rotate the tiles on the 5 × 5 board. Follow the glowing route from **START** to **FINISH**.
3. Select **Test route**, then **Deliver** to send the train along the completed route.
4. On an eligible official run, choose **Detour** (a longer minimum route) or **Switch** (a required junction). Your choice creates a new challenge for another player.
5. Explore the **Community railway** to see the ancestry, other branches and longest chain. Select a station to play its challenge.
6. Return for a new puzzle each UTC day, or replay in Practice or the recent archives.

Official handoffs are server-validated and limited to one per signed-in account, per UTC day, per post. Practice and archives do not create official handoffs. Other players can extend the same parent without replacing existing branches.

## A game that belongs on Reddit

Most daily puzzles end with a solution or a score. RELAYSHIFT makes that moment the beginning of another player's game. The shared railway grows because Redditors pass challenges to one another.

The December 7, 2026 demonstration shows the following real, controlled two-account playtest:

```text
Daily Root (#0)
    └── Switch (#1)   — Player A's official handoff
          └── Detour (#2) — Player B's official handoff
```

Two official handoffs, three connected stations, depth two. This is observed gameplay, not a simulated adoption metric. The engine also supports sibling branches from the same parent; the concurrency tests exercise this behavior with controlled fixtures.

![Living Railway Network in the actual game](docs/media/05-living-railway.jpg)

## Features

- Deterministic daily puzzles with exact route-quality analysis: minimum route length, minimum rotations and required junctions.
- Live rail connectivity, animated train delivery and optimal-turn recognition.
- Detour and Switch transformations with persistent challenge ancestry.
- Interactive railway map, branch list, longest chain, contribution cards and shareable invitations.
- Community goals, personal records, streaks, recent archives and repeatable practice.
- Seven themed worlds: Ocean Link, Midnight Express, Desert Crossing, Arctic Line, Forest Junction, Golden Valley and Neon Metro.
- Interactive tutorial, responsive layout, Classic and Immersive modes, keyboard navigation and opt-in audio.

![Immersive worlds](docs/media/07-immersive-worlds.jpg)

![Responsive mobile viewport](docs/media/08-mobile-gameplay.jpg)

The mobile image shows the responsive Reddit test viewport, not an independently certified native mobile release.

## Architecture

```mermaid
flowchart TD
    A[Reddit interactive post] --> B[React + TypeScript WebView]
    B --> C[Hono API on Devvit]
    C --> D[Deterministic puzzle generator and exact route analyzer]
    C --> E[Authoritative relay validation]
    E --> F[Devvit Redis persistence]
    F --> C
    C --> B
```

The server supplies the authoritative board and validates official completions. Deterministic generation and exact quality evaluation prevent intended transformations from relying on unverified routes. Redis transaction logic protects shared ancestry and duplicate/concurrent submissions. The quality cache is limited to deterministic puzzle metrics; it does not cache player authorization or progress. Historical reads use bounded concurrency.

**Stack:** Devvit Web, React, TypeScript, Hono, Devvit Redis, Vite, Node.js, SVG, CSS and Web Audio API.

## Run locally and validate

The submitted release was built on Windows with Node.js 24.22.1, npm 11.19.1 and Devvit CLI 0.15.4. Use the repository lockfile rather than upgrading dependencies during release reproduction.

```bash
git clone https://github.com/guelmbaye/relayshift.git
cd relayshift
git checkout v0.5.0-rc1
npm ci
npm run test:types
npm run build
```

Run the seven automated test suites from the repository root:

```bash
node tests/run-core-tests.cjs
node tests/run-audio-tests.cjs
node tests/run-tutorial-tests.cjs
node tests/run-network-tests.cjs
node tests/run-engagement-tests.cjs
node tests/run-accessibility-tests.cjs
node tests/run-performance-tests.cjs
```

For Devvit development, use your own authorized app and test subreddit with the [official Devvit documentation](https://developers.reddit.com/docs/). Do not attempt to upload to or modify the contest installation. The commands above build and test locally; they do not deploy the app.

## Release candidate evidence

| Validation suite | Passed |
| --- | ---: |
| Core engine | 19/19 |
| Audio | 1/1 |
| Tutorial | 4/4 |
| Railway network | 5/5 |
| Community engagement | 4/4 |
| Accessibility | 4/4 |
| Performance | 3/3 |
| **Total** | **40/40** |

On December 7, 2026, all nine local RC1 checks (seven test suites, TypeScript compilation and production build) passed. The submitted Devvit installation was confirmed as version `0.0.1.46`.

- Source tag: `v0.5.0-rc1`
- Source commit: `a2cc1b27f6b6f6e0eaa2997c0dea495609f6862c`
- Installed Devvit version: `0.0.1.46`
- Devpost submission: December 7, 2026

The source tag records the frozen local baseline; the deployment association is based on the observed build, upload and installation logs, not an independent cryptographic verification of the remote bundle. The test totals describe automated checks, not real-world player counts. This README may receive documentation-only updates after the tag.

## Known limitations and next steps

- Official play depends on Reddit connectivity and service availability. A previous playtest observed an intermittent HTTP 500; its root cause was not conclusively established. The app includes retry/recovery UI. No uptime guarantee is claimed.
- Client-side HTTP timing is not a measurement of visual rendering latency. Cold loads and platform/network variability may affect responsiveness.
- The live demonstration is a controlled two-account playtest, not a broad public user study or a production-scale load test.
- Seasonal worlds, community-specific relays and monetization are future directions, not features of this release.

## Author and license

Built by Firmin DJIKOLOUM (Reddit: [u/guelmbaye](https://www.reddit.com/user/guelmbaye/)) for Reddit's Game of the Day Hackathon 2026.

See [LICENSE](LICENSE) for the repository's license terms.

**RELAYSHIFT — One puzzle. Infinite handoffs.**
