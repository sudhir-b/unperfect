# ;Unperfect

A slop clone of a demo, not of a product.

The teaser demo for an AI live shopping app shows AI hosts selling things live and answering viewers' questions as they're typed. This copies what that demo shows, to see how hard that part is. It isn't a serious attempt to build the product, and it isn't meant to become one.

There's no catalogue, no checkout, no recommendations, no sellers and no accounts. There are four hard-coded hosts, four made-up products, and a Buy Now button that tells you nothing was charged. It isn't affiliated with, or endorsed by, the company behind that demo.

## What it does

Swipe through four hosts selling four made-up products. Every host is AI video, streamed live. Type a question, or tap one of the suggested ones, and the host reads it out and answers it on camera.

The hosts are [MiniMax H3 Max Director](https://fal.ai/models/minimax/h3-max/director) sessions on fal: a real-time video model that keeps a person talking from one photo and a running script. A showrunner on OpenAI writes each host's next few seconds as the stream goes.

The brands, products, prices and hosts are all invented, and the hosts' faces are generated images.

## How it works

- Each host is one Director session. The browser connects to fal directly over WebRTC for the video and audio. The server only proxies the session handshake, so the fal key never reaches the browser (`src/app/api/fal/proxy/route.ts`).
- Director makes the stream in chunks: 10 s for the first, then about 8.5 s each. Each chunk follows one prompt: what the host does and the exact line they say. The showrunner (`src/app/api/beat/route.ts`) writes each one a chunk ahead, from the product's facts, the host's look and voice, and everything said so far.
- Director takes a new prompt only as it starts a chunk, and says so (`prompt_applied`). A newer prompt replaces one still waiting, so the app keeps exactly one line waiting at a time (`src/lib/live-stream.ts`).
- A typed question jumps the queue: its answer replaces the waiting line. The app also answers while you type. Once what you've typed pins the question down, the answer is written and queued before you press send.
- Some lines open by saying a viewer's question aloud. The app shows that question as a chip just before, so a tap on it is answered within seconds. A host can have these questions written in advance (`viewerAsks` in `src/lib/scenarios.ts`).
- The hosts below the one on screen are already live, so a swipe lands on someone talking. A host you swipe past is stopped.

## Running it

You need [bun](https://bun.sh), a fal key with access to `minimax/h3-max/director`, and an OpenAI key.

```bash
bun install
cp .env.example .env.local   # then fill in the three values
bun run dev
```

Open http://localhost:3000 and enter your passcode. Swipe up from the splash, then tap to go live.

Installed as an app, it goes live as soon as it opens. The splash lifts by itself once the first two hosts are talking.

### On a phone

An installed web app needs HTTPS. One way, with no deploy, is a production build on your computer behind a Cloudflare quick tunnel:

```bash
bun run build && bun run start -- -H 0.0.0.0 -p 3013
cloudflared tunnel --no-autoupdate --url http://localhost:3013
```

Open the tunnel's address in Chrome on the phone and enter the passcode. Then choose Install from the menu. The installed app is tied to that address, so keep the tunnel running: restarting it gives a new address, which means installing again.

### Options

Add these to the address as URL parameters:

- `res=480p`, `768p` or `1080p` – the video resolution (default 1080p)
- `only=toothpaste,matcha` – just these hosts
- `warm=n` – keep only the next n hosts live, instead of every host below the one on screen
- `max=seconds` – stop each host after this long (60–900, default 90)
- `chunk=seconds` – Director's chunk length (5–15)
- `debug` – show each stream's timing on screen
- `rec` – in development, save each host's video and timeline to `.recordings/`. The installed app always saves timelines there.

## Costs

Director costs $0.08 a second, with a 60 s minimum per session. So every host that goes live costs at least $4.80, and a run through all four costs about $20. Swiping past a host or closing the app stops its session. Every route that spends money sits behind the passcode.

## Timing at 1080p

- A host's first frame arrives 10–16 s after connecting. That's what the splash covers.
- Director takes about as long to make a chunk as to play it, so now and then a host freezes for under a second. 768p is about a second faster per chunk, and 480p runs two to three times faster than real time.
- A typed answer plays about 10 s after Director takes it, and Director takes it at the start of its next chunk. Before the app answered while you typed, answers came 15–17 s after send. Writing the answer while you type can catch an earlier chunk.
- A tapped chip is said within about 4 s, or about 7 s for a host with questions written in advance.

More measurements, and what they changed, are in [docs/notes.md](docs/notes.md).

## Your own hosts

Add a scenario to `src/lib/scenarios.ts`: the product and its facts, the host's look and voice, an opening line and action, and optionally the viewer questions their chips should ask. Then make the product shot and the host's first frame:

```bash
bun scripts/make-stills.ts <scenario id>
```

This uses Nano Banana 3 on fal, and writes the images to `public/stills/` and their addresses to `src/data/stills.json`.

## Licence

MIT – see [LICENSE](LICENSE).
