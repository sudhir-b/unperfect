# Notes

What we measured while building this, and what it changed. Every number is from 1080p unless it says otherwise.

## How Director takes prompts

- Each `chunk` message reports `buffer_depth_seconds`. The chunk starts playing at receipt plus that buffer.
- Director starts generating the next chunk as the current one arrives, using the newest waiting prompt. It reports this with `prompt_applied`.
- A newer prompt replaces one still waiting. So exactly one line should wait at a time:
  - If two are sent in one window, the first is never said.
  - If none is sent, the previous line stretches over two chunks, which comes out as silence or invented speech.
- The app sends the next line as soon as `prompt_applied` reports the last one taken, whatever the resolution's timing.

## Generation speed

Median time to generate an 8.5 s chunk:

| Resolution | Generation | Notes |
| --- | --- | --- |
| 480p | 3.7 s | well ahead of real time |
| 768p | 7.1 s | |
| 1080p | 8.1 s | about real time: the buffer sits near 0 s, and a deadline miss freezes the host for 0.2–1.2 s |

Shorter chunks don't help at 1080p. Every chunk carries the same 39 frames of overlap, so shorter chunks fall behind, and earlier tests with 5 s chunks froze more.

## Answer latency

- An answer plays about 10 s after Director takes it, and Director takes it at its next chunk start, up to 8.5 s away. Before the app answered while you typed, two typed questions were answered 14.8 s and 16.7 s after send.
- The app writes an answer to the text typed so far, one draft at a time.
  - The showrunner first says whether the draft is clear: could the rest of the message still change the answer? Unclear drafts are thrown away.
  - A clear one replaces the waiting line, so Director can take it before send.
  - Once Director has taken a draft answer, no other draft answer may follow it.
  - On send, the showrunner says whether that answer already covered the question. If it didn't, it answers just the part it missed.
- In text tests:
  - "Tastes like soap" became clear at "Tastes like s".
  - "minty" followed by "minty?" wasn't answered twice.
  - "is it vegan" followed by "is it vegan and cruelty free" was answered for the cruelty-free part only.
- A question's bubble stays up until the line answering it starts, because the answer can come after a natural reading pause.

## Dead air

- Early runs were 31 % silence (pauses of 0.8 s or more). Every clip started with 1.0–1.6 s before the first word, and lines sized at 2.4 words a second ended early: Director actually speaks about 3 words a second.
- After these changes, a 51 s run had 1.0 s of silence in total, all at one deadline miss:
  - Lines are sized at 3.1 words a second.
  - The Director prompt says the host is already mid-sentence when a clip starts and talks to the end without pausing.
  - Actions are things done while talking.
  - The scripted openings are fuller.
- The showrunner's playbook comes from live shopping practice:
  - no dead air, and specifics over hype
  - a recap for new joiners about every six clips
  - how to buy, and an invitation to ask questions, every few clips
  - the price at most every third clip, and honest urgency only
  - a viewer's question said aloud, then back to selling

  Each clip names its move, and the showrunner sees its recent moves, lines and actions, so it varies them itself.
- Trolls get a quick, good-natured comeback that plays along, never agreeing to anything untrue about the product.

## Showrunner model

- Background clips use gpt-5.4 at reasoning "none". They take about 2.5–3.5 s and are written a window ahead.
- Answers, and the clear and covered decisions, use gpt-5.4-mini at "none", which takes about 1 s.
- gpt-5.4-mini at "none" repeated itself on background clips: one flavour phrase in 7 of 10 lines, and the same action every clip.
- At "low", it once leaked its drafting notes into a spoken line, so nothing runs above "none".
- Replies use a strict JSON schema, so nothing but the clip reaches Director.
- "Keep this back for a viewer to ask" only holds when it's in each clip's own message, not in the system rules.

## Open issues

- Audio and video can drift apart later in a stream, with the video behind. In the stream's own recording, the audio is continuous while the video stalls at each deadline miss and then arrives in bursts. The browser's jitter buffers stayed flat (28–40 ms video, 58–60 ms audio), so the lag comes from the sender's side.
- A line the content filter rejects ends the session (`content_policy`).
