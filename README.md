# TOMO

TOMO is an original quiet-care creature game about a tiny signal creature — a **Voltbit** — living in a midnight-blue radio room. You feed it moon-bean snacks, catch sunbeams with it, chase static, hum it calm, and speak to it through a live camera-and-voice signal.

The product, creature concept, names, interface copy and creature artwork are original to this project. TOMO is not affiliated with Tamagotchi, Pokémon, Digimon, Furby or any existing virtual-pet franchise, and it does not use franchise character art, names, catchphrases, silhouettes or interface designs.

> **Frontend adaptation status:** this branch contains the TOMO product-experience layer. The backend is being adapted separately. The frontend therefore remains compatible with the existing backend while also preparing optional UI for the new growth, wish, memory and diary fields.

## The radio room

The whole app is a drivable 3D room rather than a menu-backed pet screen. Move with **WASD / arrow keys**, hold **Shift** to glide faster, or click/tap the floor. Care rituals happen at places in the room:

| Place | Ritual | Signal affected |
|---|---|---|
| Moon-bean nook | Feed / moon-bean snack | Fullness |
| Sunbeam window | Sunbeam charge | Energy |
| Static-chase floor | Static chase | Mood |
| Signal microphone | Wake the Voltbit for live voice + camera interaction | Conversation and object tasting |
| The Listening Sky | Public constellation of happy Voltbits | Community ranking |

A fourth care control, **Hush hum / Soothe**, is visible in the HUD. It is sent to the backend as `soothe`; until the backend branch implements that action, the UI catches rejection and explains that the ritual is still tuning instead of crashing.

Small glowing pickups drift through the room:

- moon-beans support **Fullness**
- sunbeam motes support **Energy**
- static sparks support **Mood**

## Live signal interaction

The existing Gemini Live integration is preserved:

1. Wake the signal at the microphone.
2. Speak to the Voltbit through your microphone.
3. Hold a small object up to the camera and ask whether it would taste it.
4. The backend-powered vision/voice loop decides yum or yuck, records the meal and changes the creature's shape, color and personality.
5. Voice commands can send the Voltbit toward care places in the room.

Voice and camera frames pass through the application server to Gemini only for the live moment. They are not stored by the frontend. No Gemini key is exposed to browser code.

Shake-to-play is also preserved on supported mobile devices and is presented as a static chase.

## Growth, memory and diary UI

The dashboard maps the existing backend stats contract without changing shared types:

| Existing backend field | TOMO presentation |
|---|---|
| `belly` | Fullness |
| `battery` | Energy |
| `mood` | Mood |

When the backend branch is integrated, the UI can additionally render:

- `fullness`, `energy`
- `bond`, `xp`, `stageLevel`, `stageName`, `evolutionForm`
- `careSignature`, `careMix`
- `wish`
- `lastSeenAt`
- memory and field-note collections if supplied

The Voltbit info sheet already contains graceful panels for:

- **Care Signature**
- **Tiny Wish**
- **Memory Jar**
- **Field Notes · Between Visits**

These panels show explanatory empty states or provisional information when backend data is unavailable. They do not assume new endpoints exist and do not require edits to `shared/types.ts`; optional fields are represented by frontend-only intersection types in `web/src/tomo.ts`.

## The Listening Sky

The public leaderboard is presented as **The Listening Sky**, a sky-weather-inspired constellation of the happiest Voltbits. It shows rank, Voltbit name, public username, stage, archetype, mood and earned signal-part colors. It does not expose email addresses or private account data.

## Demo account documentation

Required eventual TOMO demo credentials:

- **Email:** `demo@tomo.app`
- **Password:** `TomoDemo123!`

These are documented demo credentials, not production secrets. The backend branch still needs to create or migrate this account. For compatibility with the currently deployed legacy backend, the frontend demo button first tries the future TOMO credential and then falls back to the legacy demo account if that server is still active.

## Original visual system

The TOMO room uses:

- midnight-blue walls and floor
- warm cream highlights
- mint and apricot signal glows
- soft violet shadows
- stars, antenna lights, waveform-like lines and analogue-radio furniture
- procedural Three.js geometry for the creature and room features

The creature is built in code from simple primitives. The current TOMO scene does not render stock environment props. Older CC0 model files may still exist in the repository for compatibility/history, but the radio-room experience uses the procedural scene.

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Motion, React Three Fiber, drei, Three.js
- **Live sensors:** AudioWorklet microphone capture, Web Audio playback, camera frames, DeviceMotion shake
- **Backend contract currently consumed:** Hono/Node API, session cookies, Postgres-backed pet state, Gemini Live relay
- **Hosting model inherited from the project:** Vercel frontend with `/api/*` rewrites; Render backend and WebSocket relay

## Run locally

Requires Node 22+.

```bash
npm install
cp .env.example .env
npm run dev
```

The development command starts both the existing API and the Vite frontend. `GEMINI_API_KEY` and `DATABASE_URL` are server-side secrets and must never be committed or exposed in browser code. `VITE_LIVE_WS_URL` is the only browser-safe live-socket override documented in `.env.example`.

Useful verification commands:

```bash
npm run typecheck
npm run build
```

## Backend integration still pending

This frontend branch intentionally does **not** edit `server/**`, database logic or `shared/types.ts`. Full TOMO behavior still depends on the backend branch for:

1. accepting the `soothe` care action
2. returning optional growth fields (`bond`, `xp`, `stageLevel`, `stageName`, `evolutionForm`)
3. returning `careSignature` and `careMix`
4. returning `wish` and `lastSeenAt`
5. supplying Memory Jar and Field Notes data or endpoints
6. migrating demo credentials to the documented email/password pair
7. updating deployment hostnames and any remaining server-side branding

Until those land, the frontend degrades gracefully and continues to work against the existing care, leaderboard, chat and Gemini Live API contract.
