# Cognex Typing Combat — Full Starter

React + Vite + Express + Socket.IO multiplayer typing competition.

## Included
- Host lobby with join-code room creation and approval/rejection.
- Host access is saved to the host browser and can reconnect to the same in-memory room after navigating away, reloading, or reopening the browser. The host console and pending requests are sent only to the authenticated host socket.
- Player portal with real-time waiting/approved status and selectable emoji fighter avatars shown in host requests and leaderboards.
- Players can request entry after the competition starts. If approved during an active round, they receive that round's current state and original end time; between rounds, they are ready for the next round.
- Player sessions reconnect after refreshes and temporary network interruptions, restoring the participant and current round rather than creating a duplicate request.
- Every round begins with server-broadcast 3–2–1–GO countdown stages for the host and connected players, independent of device clock settings; the round timer starts after the cue.
- Random group assignment with configurable group size.
- Four sequential host-controlled rounds: team typing, C-code typing, an accelerating moving-character challenge, and the final race.
- Server-side group-average score assignment for Round 1 when players submit results.
- Live character feedback, WPM (correct characters divided by five per minute), accuracy, errors, and normalized score calculation.
- Active typing rounds block clipboard copy, cut, paste, and dropped text. The server accepts single-character edits at the cursor (plus four-space Tab indentation in Code Rush) and scores only the server-verified draft.
- Live leaderboard with round scores and totals.
- Round 3 sends a continuous single-lane stream of mixed letters and numbers from left to right; each character takes 10 seconds to cross initially, gradually reaching 6 seconds, while new characters arrive every 1.8 to 1.35 seconds.
- Round 3 scores characters typed in order, adds combo bonuses, deducts points for wrong keys and missed characters, and advances to the next active character after a miss.
- Hosts can end and delete their arena from the host console; connected players are notified and the host can create a new room immediately.
- Top-10 qualification for the final; the host race track moves with each finalist's typed-character progress and records who completes the passage first.
- Round controls enforce the sequence and only unlock the next round after the active round timer has finished. Final leaderboard shows the champion and runner-up.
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
- Round 1 scores are aggregated per assigned group once all approved members of that group have submitted a result or the round ends. The group average is the mean of each member's normalized score; that average is assigned to every member of that group.
- WPM = correctly typed characters divided by five and server-measured elapsed minutes. Accuracy = correctly typed characters / typed characters. Round score is a normalized weighted combination of speed and accuracy.
- Final qualification uses total score from rounds 1–3 and selects up to 10 players. If fewer than 10 approved players exist, all are eligible.
- The final race board displays live completion progress and finish order. Finalists must type the complete passage to record a finish; partial submissions do not finish the race.
- Round 1 now uses a longer team passage so there is more text to type throughout the round.
- Round 3 is Letter Rush: a glowing next character leads one continuous line of mixed letters and numbers moving left-to-right at a deliberately slower pace. Type the highlighted characters in order, one at a time; missed characters pass without penalty, correct hits earn points and build combos, and wrong keys deduct points (scores never drop below zero). The pace increases gradually during the round.
- Round order stays locked: a host cannot skip, repeat, or start a round before the preceding round finishes. Players approved after Round 1 starts enter a separate group and can join the live round and later rounds.
- Monkeytype was used as a reference for in-place character feedback and live speed/accuracy/error displays. Its API is for account and statistics integrations; the game does not require an API key or depend on its service.
- Room data is held in server memory. Restarting the server clears rooms and scores. Use a persistent database if records must survive server restarts.
- Host recovery uses a private token in browser local storage; players do not receive pending join requests. Do not clear this browser's local storage during a competition. If the server process restarts, the in-memory room is lost and cannot be recovered from the token alone.
- The host's player link includes the room code. Share that link with participants; the host must still approve each join request. Players approved after Round 1 are placed in a separate group and can compete from the current or next round, depending on when they are approved.
- Before a live event, rehearse from multiple devices on the actual event network and confirm that the host and player pages remain connected through all four timed rounds.
