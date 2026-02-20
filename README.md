# Mexican Train Dominoes

A companion scoring and game management app for in-person Mexican Train Dominoes sessions. Tracks players, rounds, scores, and train states in real time across devices on your local or Tailscale network.

---

## Features

- **Game setup** — add up to 8 players, choose starting double, set score limit, configure rule variations
- **Live scoreboard** — round-by-round breakdown with running totals; lowest score is highlighted
- **Round scoring** — fast numeric entry with keyboard navigation, auto-detects the round winner
- **Train tracker** — toggle each player's train public/private and mark trains; synced in real time across all devices
- **Game history** — all past games persisted locally via SQLite
- **CSV export** — download final scores as a spreadsheet
- **Real-time sync** — Socket.io keeps all connected devices in sync instantly
- **Works offline** — no internet required; all data stays on your machine

---

## Tech Stack

| Layer       | Technology                      |
|-------------|----------------------------------|
| Frontend    | Next.js 14 (App Router) + TypeScript |
| Styling     | Tailwind CSS (custom design system) |
| Backend     | Next.js API routes + custom Express-style server |
| Database    | SQLite via Prisma ORM           |
| Real-time   | Socket.io                        |
| State       | Zustand                          |

---

## Setup

### Prerequisites

- Node.js 18 or later
- npm or a compatible package manager

### Install

```bash
git clone https://github.com/yourname/mexican-train.git
cd mexican-train
npm install
```

### Configure

Copy the example env file and (optionally) edit it:

```bash
cp .env.example .env
```

The defaults work out of the box:

```
DATABASE_URL="file:./data/mexican-train.db"
PORT=3070
HOST=0.0.0.0
```

### Create the database

```bash
npm run db:push
```

This creates `data/mexican-train.db` and applies the schema.

### Run

```bash
npm run dev
```

Open [http://localhost:3070](http://localhost:3070) in your browser.

---

## Tailscale Multiplayer

Mexican Train is designed to sync across devices on your local or Tailscale private network with zero configuration.

### How it works

The server binds to `0.0.0.0` (all network interfaces) by default. Any device that can reach your machine — on the same Wi-Fi or via Tailscale — can open the app and join a game in real time.

### Setup

1. Install [Tailscale](https://tailscale.com) on the host machine and all player devices
2. Join the same Tailscale network (tailnet)
3. Start the app on the host:
   ```bash
   npm run dev
   ```
4. Find your Tailscale IP:
   - macOS/Linux: `tailscale ip -4`
   - Windows: check the Tailscale system tray
5. Share the URL with players: `http://<tailscale-ip>:3070`

All players will see score updates, round completions, and train state changes in real time.

### Security note

Tailscale only exposes the app to authenticated members of your tailnet. The app does not implement additional authentication, so anyone with access to the URL can view and modify game state. This is intentional for easy household use.

---

## Deployment (Home Server / Raspberry Pi)

For a permanent self-hosted instance:

```bash
# 1. Build for production
npm run build

# 2. Run in production mode
NODE_ENV=production npm start
```

Or with PM2 for process management:

```bash
npm install -g pm2
pm2 start --name "mexican-train" --interpreter node_modules/.bin/tsx server.ts
pm2 save
pm2 startup
```

### Docker

A multi-stage `Dockerfile` and `docker-compose.yml` are included.

```bash
# Build and start with Docker Compose (recommended)
docker compose up -d

# Or build and run manually
docker build -t mexican-train .
docker run -p 3070:3070 -v $(pwd)/data:/app/data mexican-train
```

The SQLite database is stored in `./data/` on the host via a volume mount, so it persists across container restarts and rebuilds.

---

## Project Structure

```
mexican-train/
├── server.ts                     # Custom HTTP server (Next.js + Socket.io)
├── prisma/
│   └── schema.prisma             # SQLite schema
├── src/
│   ├── app/
│   │   ├── layout.tsx            # Root layout with providers
│   │   ├── page.tsx              # Home page — game list
│   │   ├── globals.css
│   │   ├── game/[id]/
│   │   │   └── page.tsx          # Active game view
│   │   └── api/
│   │       └── games/            # REST API routes
│   ├── components/
│   │   ├── ui/                   # Base design system components
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Toast.tsx
│   │   │   ├── Modal.tsx
│   │   │   └── Tabs.tsx
│   │   ├── game/                 # Game-specific components
│   │   │   ├── GameHeader.tsx
│   │   │   ├── GameSetup.tsx
│   │   │   ├── Scoreboard.tsx
│   │   │   ├── RoundInput.tsx
│   │   │   ├── TrainTracker.tsx
│   │   │   └── GameComplete.tsx
│   │   └── providers/
│   │       └── SocketProvider.tsx
│   ├── lib/
│   │   ├── db.ts                 # Prisma client singleton
│   │   ├── game-logic.ts         # Pure game calculation functions
│   │   ├── socket-server.ts      # Socket.io server setup
│   │   ├── socket-client.ts      # Socket.io client singleton
│   │   └── utils.ts              # cn() helper
│   ├── stores/
│   │   └── game-store.ts         # Zustand store
│   └── types/
│       └── index.ts              # Shared TypeScript types
└── data/
    └── mexican-train.db          # SQLite database (auto-created, gitignored)
```

---

## API Reference

| Method | Endpoint                        | Description                          |
|--------|---------------------------------|--------------------------------------|
| GET    | `/api/games`                    | List all games (summary)             |
| POST   | `/api/games`                    | Create a new game                    |
| GET    | `/api/games/:id`                | Get full game state                  |
| PATCH  | `/api/games/:id`                | Update game metadata                 |
| DELETE | `/api/games/:id`                | Delete a game                        |
| POST   | `/api/games/:id/start`          | Start game (setup → active)          |
| POST   | `/api/games/:id/rounds`         | Submit scores for current round      |
| POST   | `/api/games/:id/players`        | Add player (setup phase only)        |
| DELETE | `/api/games/:id/players`        | Remove player (setup phase only)     |

---

## Socket.io Events

### Client → Server

| Event                   | Payload                                      | Description                       |
|-------------------------|----------------------------------------------|-----------------------------------|
| `join:game`             | `gameId: string`                             | Subscribe to game updates         |
| `leave:game`            | `gameId: string`                             | Unsubscribe from game             |
| `train:update`          | `{ gameId, playerId, isPublic, isMarked }`   | Update a player's train state     |
| `mexican-train:update`  | `{ gameId, isPublic, isMarked }`             | Update Mexican Train state        |
| `trains:reset`          | `gameId: string`                             | Reset all trains for a new round  |

### Server → Client

| Event                   | Payload                                      | Description                       |
|-------------------------|----------------------------------------------|-----------------------------------|
| `game:updated`          | Full `Game` object                           | Any game state change             |
| `trains:sync`           | `{ trains, mexicanTrain }`                   | Full train state sync on join     |
| `train:updated`         | `{ playerId, isPublic, isMarked }`           | Single train state update         |
| `mexican-train:updated` | `{ isPublic, isMarked }`                     | Mexican Train state update        |

---

## Rule Variations

| Rule                    | Default | Description                                              |
|-------------------------|---------|----------------------------------------------------------|
| Double Satisfaction     | Off     | Must play on an uncovered double before playing elsewhere |
| Orphan Doubles          | Off     | An uncovered end-of-train double becomes public           |
| Chicken Foot            | Off     | Three tiles must branch from any played double            |
| Auto-public after N     | Off     | Train goes public after N consecutive failed turns        |

---

## Development Notes

- **Hot reload**: Next.js handles frontend HMR. Restart the server manually if you edit `server.ts` or `socket-server.ts`.
- **Database**: Run `npm run db:studio` to open Prisma Studio for database inspection.
- **Reset**: Run `npm run db:reset` to wipe and recreate the database.
- **Train state** is stored in-memory on the server (resets on restart). Score data is persisted in SQLite.

---

## License

MIT
