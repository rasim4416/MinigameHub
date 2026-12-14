# Minigame Collection

A React-based minigame hub with a 4x4 grid menu. Each game is a self-contained component wired through a shared routing and store system.

## Architecture

- **Frontend**: React + TypeScript + Vite, Tailwind CSS, shadcn/ui
- **State**: Zustand stores per game
- **Routing**: React Router v6 at `/minigames` and `/minigames/:id`

## Key Files

| File | Purpose |
|------|---------|
| `client/src/lib/stores/useMinigames.tsx` | Central game registry (available games and "In the oven" entries) |
| `client/src/components/minigames/GameArea.tsx` | Routes each game ID to its component |
| `client/src/pages/MinigamePage.tsx` | Page wrapper for individual games |
| `client/src/components/minigames/GameMenu.tsx` | 4x4 grid menu |

## Games

### Speed Typer (`speed-typer`) — COMPLETE
- Three modes: Falling Words, Linear Train, Level Mode
- Level Mode: 10 levels with score thresholds (500 → 9000)
- Language toggle: English / Türkçe
- Word spawn rate slider (0.25x – 3x, falling mode only)
- Time bonus on correct word in level mode
- Stores: `useSimplifiedGame`, `useLevelMode`
- Component: `client/src/components/minigames/SpeedTyper/SimplifiedSpeedTyper.tsx`

### Chess (`chess`) — COMPLETE (base game; roguelike augments planned for Phase 2)
- Language toggle (augments/events only): English / Türkçe — edit `client/src/locales/chess/*.tr.ts`
- Full 2-player local chess engine (pure TypeScript, no libraries)
- All piece moves: King, Queen, Rook, Bishop, Knight, Pawn
- Special moves: castling (both sides), en passant, pawn promotion (dialog)
- Check / checkmate / stalemate detection
- Visual: classic chess.com-style board (#f0d9b5 / #b58863), Unicode pieces, selected/last-move/check highlights
- Captured pieces shown per player; material advantage indicator
- Engine file (`engine.ts`) is pure logic — ready for roguelike augment hooks in Phase 2
- Files: `client/src/components/minigames/Chess/ChessGame.tsx`, `client/src/components/minigames/Chess/engine.ts`

### Barricade (`barricade`) — IN PROGRESS
- Local 2-player game on an 11×11 grid
- Red player (top-center, WASD) vs Blue player (bottom-center, Arrow keys)
- Players leave permanent trails behind them
- Goal: reach the opponent's starting side
- Win condition: reach the opposite end row OR opponent has no valid moves
- Component: `client/src/components/minigames/Barricade/BarricadeGame.tsx`

### Online Multiplayer Chess (`chess` — online mode)
- Room-based WebSocket multiplayer at `/chess-ws`
- Server: `server/ws.ts` — room creation, join, relay, heartbeat
- Client entry: `client/src/components/minigames/Chess/ChessHub.tsx` — mode select (Local / Online)
- Lobby: `client/src/components/minigames/Chess/MultiplayerChess.tsx` — create/join room, augment selection
- Sync: full state snapshot sent after every turn-ending action via `onSnapshot` → WebSocket relay → `applySnapshot` on opponent
- `MpConfig` interface exported from `ChessGame.tsx`; includes `myColor`, initial augments, `onSnapshot`, `incomingSnapshot`, `opponentLeft`

### Sıçmık (`sicmik`) — Parts 1–3 COMPLETE
- Online-only Turkish bluffing party game for 2–6 players: each round everyone privately writes a fake answer to a trivia question, then tries to pick the real answer among the shuffled fakes
- Scoring: +1 for finding the truth, +2 for every player fooled by your fake (`SICMIK_POINTS` in `shared/sicmik.ts`)
- Server-authoritative WebSocket at `/sicmik-ws` (`server/sicmik/index.ts`): 5-letter room codes, host-only settings (rounds 3–20 on a slider, write/vote seconds, category), ready check, phase timers that end early once everyone is done, host migration, reconnect via a session token kept in `sessionStorage` (per tab). The answer and other players' fakes never reach the browser before the reveal.
- Every answer (fakes and the real one) is stored and shown in lowercase with Turkish rules (`lowercaseTr` in `shared/sicmik.ts`), so capitals can't give the truth away
- Answer checks (`server/sicmik/game.ts`): a fake that is the real answer give or take typos, spacing, word order, spelled-out numbers ("üç" = "3", "10.900 m" = "10900 metre"), or that contains / is part of it, is refused with "Cevabı buldun ;) Başka bir cevapla diğerlerini sıçırt". Numbers, single letters and roman numerals must match exactly (1920 ≠ 1921, Protein C ≠ Protein S), short names get no typo allowance (Gambiya ≠ Zambiya), and "Güney/Kuzey/Yeni/Küçük…" make a different place. A fake that matches another player's fake is refused with "Bunu yazamazsın". Options are the truth plus one per fake (no filler); a round where nobody wrote a fake skips voting.
- Question picking keeps questions that share an answer, or whose prompt names another's answer, out of the same game
- Characters: players pick an emoji avatar on the entry screen (`SICMIK_AVATARS`, remembered in `localStorage`); a missing or unknown pick gets a random character nobody in the room has. Two players may choose the same one; the seat colour still tells them apart.
- Reveal show: the reveal phase plays as a show synced to the server's phase clock. The fakes someone fell for come first (fewest victims first): the players who picked one drop in, a "SIÇTI!" stamp lands, its author is unmasked and their points reach the scoreboard; then the truth gets its "GERÇEK!" stamp, the fakes nobody picked are shown, and the round summary comes last. `SICMIK_REVEAL_TIMING` / `sicmikRevealMs()` in `shared/sicmik.ts` size the server's reveal phase to the show; `Sicmik/reveal.ts` is the matching pure timeline (beats, stage at a given time, points shown so far). "Atla" skips to the summary for that player only. Your own moments get an effect: 💩 rain when the fake you picked is stamped, confetti when the truth you picked is, a burst when your fake's points land.
- Animations: the live scoreboard counts up and slides rows to their new place as points land, the question card deals in each round, answers lock with a clunk, the last five seconds glow when you still have to act, and the final screen raises the podium third → second → first with a crown drop, confetti and score count-up. Everything respects `prefers-reduced-motion` (no confetti or rain, no motion).
- Protocol types and limits shared by client and server: `shared/sicmik.ts`
- Client: `client/src/components/minigames/Sicmik/` — `SicmikGame.tsx` (socket, session, screen switching), `EntryScreen`, `LobbyScreen`, `RoundScreen` (writing, voting and the reveal show), `reveal.ts` (reveal timeline), `effects.tsx` (confetti and 💩 rain), `Leaderboard` (live scores), `FinalScreen`
- **Questions**: `server/sicmik/questions/` — `index.ts` lists the categories (Genel Kültür, Coğrafya, Spor, Tıp; "Karışık" is added by the server) and builds ids; one file per category (`genel-kultur.ts`, `cografya.ts`, `spor.ts`, `tip.ts`) holds `{ prompt, answer, alternatives? }` entries. `alternatives` are other ways to write the real answer (players can't submit those either). Write foreign words with a capital I in lowercase ("isaac newton", "faktör viii"), since Turkish lowercasing turns I into ı.
- Tests: `npx tsx scripts/test-sicmik.mts` (rules, answer matching, question bank checks, the reveal timeline, plus a full multi-client protocol run)

### Football (`football`) — Phases 0–3a (skeleton, world, calendar, match engine) COMPLETE
- Single-player, data-driven club management game in Turkish: the player is both chairman and head coach of a small club and climbs a fictional country's 5-tier pyramid (Bölgesel Amatör Lig → 3. Lig → 2. Lig → 1. Lig → Süper Lig) towards the Champions League
- Runs fully in the browser; `GameArea.tsx` loads it with `React.lazy`, so its code is a separate chunk fetched only when the game is opened
- `engine/` is pure TypeScript (no React) so seasons can be simulated headless:
  - `rng.ts`: seeded mulberry32 `Rng` whose whole state is one uint32 (stored in the save as `rngState`); `fork(label)` gives independent child streams
  - `types.ts`: `CareerSave`, `World`, `Club`, `Player`, `Division`, `Country`, stat ids
  - `data/countries.ts`: countries as data. Only `ANADOLU` for now: its `pyramid` (Süper Lig 18, 1. Lig 18, 2. Lig 2×18, 3. Lig 4×16, Bölgesel Amatör Lig 1×14 — 150 clubs) with a typical player `level` per tier, and `nationalityWeights` (Turkish 60%, Italian/Spanish/French/English 10% each)
  - `data/names.ts`: first/last name pools per nationality (TR, IT, ES, FR, EN)
  - `data/clubStyle.ts`: colours, crest patterns and club-name templates. The templates avoid the patterns real pro clubs use ("<City>spor", "<City> FK", "Gücü", "Belediyespor", "İdmanyurdu"), so generated clubs never copy a real name
  - `stats.ts`: five stat groups with sub-stats, every value 1–100 (Teknik, Savunma, Fiziksel, Mental, Kalecilik). A player's overall is the plain average of his sub-stats, leaving out Kalecilik for outfield players and Teknik/Savunma for goalkeepers
  - `players.ts`: player generation (position stat profiles, age curve, potential) and `retirementChance` (from 33, rising every year: 10%, 18%, 28%, 42%, 60%, 80%, certain from 39)
  - `world.ts`: `generateWorld` builds every division, club and 22-man squad; the user's club takes a slot in the bottom tier. Helpers: `squadOf`, `divisionOf`, `teamStrength` (best keeper + ten best outfielders), `userClubOf`
  - `lifecycle.ts`: `processSeasonEnd` retires players and replaces each with a 16-year-old of the same position at the same club, so the pool size stays constant. The calendar calls it when a season rolls
  - `dates.ts`, `fixtures.ts`, `calendar.ts`: the clock. A season day is an index from 1 August. `advanceDay` moves the date one day, lets fitness recover, runs that day's events, stores match scores, rebuilds standings and marks the events done. Seasons roll on a `season_end` event (promotion, relegation, retirements, next calendar). The desk only talks about the user's club
  - `form.ts`: tactics, cohesion, pitch, condition, fatigue, morale, injuries and bans. A day of rest is silent. A red card is a one-match ban
  - `match/play.ts`: the match. Possession, a choice (pass, dribble, long ball, cross, shot), the opponent's reaction, then a roll on `attack / (attack + defend)`. Ratings include the attributes, position, tactic, cohesion, fitness, morale, the opponent's plan, home advantage, pitch and weather. A goal keeps the move that led to it and the keeper contest
  - `match/commentary.ts`: Turkish templates. Several wordings per event, player names, and nothing that did not happen. Goals, penalties, red cards and serious injuries are marked major. Only the user's match is stored
  - `standings.ts`: tables with last-5 form, home and away records, title race (Şampiyon / Lider / Yarışta / Elendi) and promotion/relegation zones. Tie-break is points, goal difference, goals scored, then name. Movement rules on each tier keep every division the same size
  - `newCareer.ts`: new-career validation, difficulties (starting balance; the user's club starts 3 above/below its tier level on easy/hard), random club identity, `createCareer`
  - `saveFormat.ts`: `SAVE_VERSION` (4), `migrateSave` (v1 → v2 generates the world; v2 → v3 adds the calendar; v3 → v4 adds fitness, tactics and pitch without touching the career rng), `toMeta`
- Saves live in IndexedDB (`store/db.ts`, database `football`): `saves` holds full careers (the world plus one season of fixtures), `meta` holds the small summaries the career list reads
- UI: `FootballGame.tsx` (HUD, screen switching, overlay root), `ui/TitleScreen` (career list), `ui/NewCareerWizard` (club, colours/crest, difficulty/seed), `ui/CareerDashboard` (the day clock, Genel Bakış, Kadro, Lig, Takvim), `ui/MatchPlayback` (the user's match, line by line, with skip), `ui/SquadView`, `ui/PlayerModal`, `ui/LeagueView` (pyramid and standings), `ui/CalendarView`, `ui/SeasonRecap`, `ui/Crest`, `ui/Overlay`; styles in `football.css` (`fb-` prefix)
- Roadmap: 2D pitch → in-match changes (tactics and substitutions) → squad/tactics/training → finances and facilities → transfers and youth → domestic cup and Champions League → polish and balance
- Tests: `npx tsx scripts/test-football.mts`

## Adding a New Game

1. Update `useMinigames.tsx` — set `isAvailable: true` and update the description
2. Create a component at `client/src/components/minigames/<GameName>/<GameName>.tsx`
3. Add a `if (game.id === "<id>") return <YourComponent />;` block in `GameArea.tsx`
