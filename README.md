# Cognex Typing Combat — Full Starter

React + Vite + Express + Socket.IO multiplayer typing competition.

## Included
- Host lobby with join-code room creation and approval/rejection.
- Host access is saved to the host browser and can reconnect to the same in-memory room after navigating away, reloading, or reopening the browser. The host console and pending requests are sent only to the authenticated host socket.
- Player portal with real-time waiting/approved status and selectable emoji fighter avatars shown in host requests and leaderboards.
- Players can request entry after the competition starts. Approvals are paused during the Round 1 relay; during later rounds, approved players receive the current state and original end time.
- Player sessions reconnect after refreshes and temporary network interruptions, restoring the participant and current round rather than creating a duplicate request.
- Every round begins with server-broadcast 3–2–1–GO countdown stages for the host and connected players, independent of device clock settings. Timed rounds begin their timer after the cue; Round 1 has no timer.
- Random group assignment with configurable team sizes from 2 to 6.
- Four sequential host-controlled rounds: word-balanced team relay, C-code typing, Arena Combat, and the final race.
- Each round contributes up to 100 points, for a 400-point maximum. Round 1 has no timer and ends only after every team completes its relay. Team pace is total relay characters divided by the time from the first runner's start to the final runner's finish. Every teammate gets the same score: the fastest pace gets 100 and other teams receive a proportional score. This accounts for small differences in team passage length while still measuring the whole relay.
- Live character feedback, gross WPM (all typed characters divided by five per minute), accuracy, errors, and normalized score calculation.
- Active typing rounds block clipboard copy, cut, paste, and dropped text. The server accepts single-character edits at the cursor (plus four-space Tab indentation in Code Rush) and scores only the server-verified draft.
- Live leaderboard with round scores and totals.
- Round 2 and Round 4 use the same weighted speed-and-accuracy score relative to the best result in that round; the top performer receives 100 and other scores scale proportionally. Scores are recalculated as new results arrive, so every round uses the full 0–100 range consistently.
- Round 3 is Arena Combat: approved players and 20 roaming rivals share a server-simulated arena. Players type a visible nearby rival word to score a hit; streaks increase live combat points. At round end, human tournament scores are scaled proportionally to the top human combat score, capped at 100; bots do not affect tournament scoring. Clients receive only nearby fighter positions plus the top-five ranking, while the host receives ranking summaries.
- Hosts can end and delete their arena from the host console; connected players are notified and the host can create a new room immediately.
- Top-10 qualification for the final; the host race track moves with each finalist's typed-character progress and records who completes the passage first.
- Round controls enforce the sequence and unlock the next round after the active round finishes; Round 1 ends early when every team completes its relay. Final leaderboard shows the champion and runner-up.
- Responsive samurai-themed UI.

## Requirements
Node.js 20+ recommended.

## Start locally
Terminal 1:
```bash
cd server
npm install
cp .env.example .env
npm run dev
```
Terminal 2:
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`. Host: `/host`; players: `/play`.

## Network setup for an in-person event
Run both processes on the host laptop. Find its LAN IPv4 address (Windows: `ipconfig`), then let players open `http://HOST-LAN-IP:5173/play`. The frontend's socket URL uses the page host and the Vite proxy forwards Socket.IO to port 7001. Make sure Windows Firewall allows Node.js on the private network. All devices must be on the same Wi-Fi. Test from several actual phones/laptops before the event.

## Cloud deployment (Vercel + Render)
The root `vercel.json` builds the React/Vite frontend and rewrites `/host` and `/play` to the SPA. The `client/vercel.json` supports importing the frontend alone with `client` as the Vercel root directory. The root `render.yaml` creates one Render web service for Express/Socket.IO. Keep the backend at one instance: competition rooms and scores are stored in memory and are not shared between instances.

1. Push this project to a **private GitHub repository**. No Git remote is configured in this workspace yet.
2. In Render, create a Blueprint from that repository and apply `render.yaml`. Set `CLIENT_ORIGIN` to the exact Vercel production origin, for example `https://cognex-typing-combat.vercel.app` (no path or trailing slash). If that domain is not known yet, temporarily use `https://pending.invalid`, deploy, then replace it with the actual Vercel origin and redeploy.
3. Copy the Render service URL, such as `https://cognex-typing-combat-server.onrender.com`.
4. In Vercel, import the same repository from its root. Set the production environment variable `VITE_SERVER_URL` to the Render service URL (origin only, no trailing slash), then deploy. The client uses this URL for Socket.IO in production and retains the Vite proxy for local development.
5. If you used the temporary origin in step 2, update `CLIENT_ORIGIN` in Render to the exact Vercel origin and redeploy. Do not use `*`; the production server rejects missing or wildcard origins and checks the browser origin on Socket.IO connections.
6. Open the deployed `/host` and `/play` pages on several devices. Create a room, join and approve players, play every round, and verify the final leaderboard before the competition.

The Render URL is the game API backend, not the player-facing website. Opening its root URL returns API service information; play through the Vercel frontend URL instead. `/api/health` is the backend health check.

The Render Blueprint uses its free plan. Free services can spin down after inactivity and may take about a minute to wake; start and test the service well before the event. For the most dependable event experience, use an always-on Render plan. A server restart, redeploy, or spin-down can erase in-memory rooms and scores, so do not deploy updates during the competition. Internet/device performance and 50–100-player capacity must be rehearsed; this starter has not been load-tested for 100 concurrent players. Browser WebSocket connections require HTTPS/WSS, which the hosted URLs provide.

## Competition behavior
- The host approves each player. Only approved players can participate.
- Typing inputs focus automatically when a round appears, and keyboard input is accepted during gameplay even if the input box loses focus.
- Round 1 starts all teams together and automatically passes the baton after each active runner completes their leg. Team pace is total relay characters divided by the time from the first runner's start through the final runner's finish. Every teammate receives the same score: the fastest pace gets 100, with other team scores scaled proportionally.
- Each round contributes up to 100 points (400 maximum). WPM = typed characters divided by five and server-measured elapsed minutes. Accuracy = correctly typed characters / typed characters. Rounds 2 and 4 compute `round(WPM × (0.7 + 0.3 × accuracy / 100))`, then scale results against the best performance in that round, so the best gets 100 and others are proportional. Round 3 scales each human's combat-hit points against the top human score; bots do not affect tournament scoring.
- The champion is the player with the highest total from Rounds 1–4. If totals tie, compare Round 4, then Round 3, Round 2, Round 1, then final finish order. Final qualification uses Rounds 1–3 totals and selects up to 10 players.
- Round 1 gives each runner in a two-player team a 19-word leg. Teams of 3–6 give each runner a 14-word leg. All legs in a team have equal word counts, and the round finishes when every team's last runner completes.
- If fewer than 10 approved players exist, all are eligible for the final.
- The final race board displays live completion progress and finish order. Finalists must type the complete passage to record a finish; partial submissions do not finish the race.
- Short relay prompts stay on one line and are distributed in consecutive legs across each balanced team; only the runner holding the baton can type. Live typing progress updates each runner's track. Late approvals are queued until the relay finishes to preserve a fair start.
- Round 3 Arena Combat runs for 3 minutes by default. Its compact arena keeps the typing control sticky and visible. An unmatched prefix stays in the input; when a rival's word changes or moves out of range, the draft is preserved and the player gets clear feedback. Backspace or Space clears the whole draft at once. Players type a visible nearby rival word to hit it. A hit starts at 12 combat points, streaks add 2 points per hit up to 30, and rivals change words after a hit. The server validates target visibility and awards official points; at the end, human scores scale to the top human combat score, with bots excluded.
- Arena simulation runs at 20 updates per second and broadcasts personalized nearby-fighter snapshots 8 times per second. A spatial index limits nearby-player searches, rankings are cached until scores change, and unused room-wide hit messages are omitted. Fighter positions use GPU-friendly transforms, and hit-score updates are batched.
- The final race sends progress snapshots once per second from each finalist instead of broadcasting on every keystroke. The arena view is memoized so unrelated UI updates do not redraw the field.
- Each Round 1 relay leg includes 10 additional words, regardless of team size, so every teammate has a longer typing segment.
- Round order stays locked: a host cannot skip, repeat, or start a round before the preceding round finishes. Requests arriving during Round 1 can be approved after the relay ends, then enter a separate group for later rounds.
- Monkeytype was used as a reference for in-place character feedback and live speed/accuracy/error displays. Its API is for account and statistics integrations; the game does not require an API key or depend on its service.
- Room data is held in server memory. Restarting the server clears rooms and scores. Use a persistent database if records must survive server restarts.
- Host recovery uses a private token in browser local storage; players do not receive pending join requests. Do not clear this browser's local storage during a competition. If the server process restarts, the in-memory room is lost and cannot be recovered from the token alone.
- The host's player link includes the room code. Share that link with participants; the host must still approve each join request. Players approved after Round 1 are placed in a separate group for subsequent rounds.
- Before a live event, rehearse from multiple devices on the actual event network and confirm that the host and player pages remain connected through all four timed rounds.
