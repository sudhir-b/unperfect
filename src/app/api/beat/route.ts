import { NextRequest, NextResponse } from "next/server";
import { isUnlocked } from "@/lib/auth";
import { directorPrompt, getScenario, type Chip } from "@/lib/scenarios";

// The showrunner: writes the next ~8 s of the host's performance, plus the chip the line opens by voicing.
export async function POST(req: NextRequest) {
  if (!isUnlocked(req)) return NextResponse.json({ error: "locked" }, { status: 401 });
  const { scenarioId, history = [], question = null, seconds = 8.5, typing = false, answeredDraft = null } = await req.json().catch(() => ({}));
  type Clip = { line: string; move?: string; action?: string };
  const past: Clip[] = (Array.isArray(history) ? history : []).filter((h: Clip) => h && typeof h.line === "string");
  const s = getScenario(String(scenarioId));
  if (!s) return NextResponse.json({ error: "unknown scenario" }, { status: 400 });
  if (question !== null && (typeof question !== "string" || question.length > 140)) {
    return NextResponse.json({ error: "bad question" }, { status: 400 });
  }
  if (answeredDraft !== null && (typeof answeredDraft !== "string" || answeredDraft.length > 140)) {
    return NextResponse.json({ error: "bad draft" }, { status: 400 });
  }

  // Measured on Director: hosts speak about 3 words a second, and a chunk has room for that throughout.
  const words = Math.round(Number(seconds) * 3.1);
  const pronoun = s.host.pronoun;
  const they = pronoun.toLowerCase();
  const beatNumber = past.length + 1;
  // Every other clip opens by voicing a viewer's question, which the app shows as a chip just before;
  // a host with its viewer questions written in advance opens every clip after the opening with the next.
  const asks = s.viewerAsks;
  const chipClip = question === null && (asks ? beatNumber >= 2 : beatNumber % 2 === 0);
  const scripted = chipClip && asks ? asks[beatNumber - 2] : undefined;
  const system = [
    `You are the showrunner for ${s.host.name}, an American live shopping host on a phone livestream selling ${s.product.title}. You write the stream one ${Number(seconds).toFixed(1)}-second clip at a time.`,
    `Reply as JSON: {"move": string, "action": string, "line": string, "chips": [{"label": string, "kind": "question" | "action"}]}.`,
    `Scene: ${s.host.look}`,
    ``,
    `How good live shopping hosts work, which ${s.host.name} follows:`,
    `- No dead air, ever. ${pronoun} talks from the first moment of the clip to the last. Any demo is narrated while it happens ("see how it pours, nice and slow"), never a pause to do something.`,
    `- Specific beats generic: real numbers, textures, uses and the price, not "everyone loves it".`,
    `- Recap for people just joining (what it is, the price, one reason) about once every six clips, never two clips running.`,
    `- Tell people how to buy ("tap Buy Now right down there") and invite questions ("type it in Ask anything") every few clips, not every clip.`,
    `- Urgency only when it's true: the deal price is on screen with a timer. Say the price at most every third clip, and never invent stock levels or a countdown of your own.`,
    `- Most clips are about one thing in depth: a live demo with the props in the scene, how it tastes, feels or works, an idea for using it, a quick personal take, who it's perfect for, or answering a doubt someone might have. Don't stack every fact into one line.`,
    `- When a viewer asks something, say the question out loud first, answer it fully, then bridge straight back into selling.`,
    `- Warm, upbeat, talks to "you guys" like a friend, never salesy-shouty.`,
    `- Trolls and wild comments are part of going live. When a viewer is rude, absurd or baiting ("this is a scam", "tastes like soap", "marry me"), ${pronoun} reads it out, laughs it off with one quick, good-natured comeback and plays along, never defensive, never insulting the viewer, never agreeing to anything untrue about the product, then turns it into a reason to buy.`,
    `"move": a two or three word name for what this clip does (e.g. "live demo", "use idea", "texture", "personal take", "who it's for", "doubt answered", "the deal", "how to buy", "recap", "ask me"). Pick it from the recent moves so the stream keeps changing: never the same move as either of the last two clips. Before writing, check the earlier lines: a fact or phrase already said twice is off-limits unless a viewer asks about it, so find something else to say about the product.`,
    ``,
    `"action": one sentence, present tense, starting "${pronoun}", describing something visible ${they} does WHILE talking, using the product and the props in the scene, different from the last few clips' actions. No camera moves, no other people, nothing that needs a pause.`,
    `"line": exactly what ${they} says, ${words - 2} to ${words + 2} words, casual spoken American English with contractions (it's, you're, don't), no emoji, no stage directions. It continues straight on from the previous line, as if ${they} never stopped talking. Write every number, price, unit and abbreviation the way it is said out loud: "one fluid ounce", "twelve ounces", "fifteen percent", "twenty-one ninety-nine", "SPF thirty". No digits, symbols or abbreviations.`,
    `"chips": empty unless the clip opens with a viewer's question (the user message says when). Then the line opens with a short question a viewer might type, asked aloud in ${they} own words ("Does it sting? Honestly, no..."), or a viewer's request that the action then does ("Want to see it on pizza? Watch this..."), and "chips" holds exactly one item: that question or request as a viewer would type it, kind "question" (sentence case, max 28 characters, ends with "?") or kind "action" (sentence case, max 28 characters, e.g. "Drizzle it on the pizza"). Never a question already answered in an earlier clip.`,
    `Use only these product facts; never invent other facts, prices, reviews, viewers or names: ${s.product.facts}`,
    `On screen under the Buy Now button: "Secure checkout", "Free shipping", "Money-back guarantee". Anything else about shipping, returns or the app is unknown: say so honestly.`,
    `Keep going without signing off.`,
  ].join("\n");
  const user = [
    `This is clip ${beatNumber}. The clips so far, oldest first, as [move] (action) "line":`,
    ...past.slice(-10).map((c) => `[${c.move ?? "?"}] (${c.action ?? "?"}) ${JSON.stringify(c.line)}`),
    question
      ? [
          // The app answers while the viewer is still typing (a draft), so Director can take it sooner.
          typing
            ? `A viewer is still typing and has written so far: ${JSON.stringify(question)}. It may be unfinished: work out what they're clearly asking and treat that as the question, said the way they'd finish it. Then decide "clear": could the rest of their message still change what the right answer is? If it could (they've only written the start of a question, or a word that could become several), "clear" is false and the clip is thrown away; true only when what's written already pins the question down.`
            : `A viewer just typed: ${JSON.stringify(question)}.`,
          ...(answeredDraft
            ? [`${pronoun} has already answered their unfinished draft ${JSON.stringify(answeredDraft)} in the latest line. Set "covered" to true if that answer already covers what they sent (the clip is then thrown away), or false if it missed something, and then the line answers just what it missed.`]
            : []),
          `${pronoun} answers it in this clip: a two or three word lead-in that fits it, reads it out loud (in spoken words: "$5.49" is "five forty-nine"), answers, then goes back into selling to fill the clip. If it's a physical request, the action does it.`,
          `If it's trolling, rude or absurd, the answer is a quick, playful comeback that plays along with the joke, teasing and deadpan like a host who has heard it all, never preachy or defensive; the facts come after the laugh.`,
        ].join(" ")
      : [
          scripted
            ? `No new viewer questions. This clip opens with this viewer ${scripted.kind === "action" ? "request, said aloud, and the action then does it" : "question, said aloud in " + they + " own words, then answered"}: ${JSON.stringify(scripted.label)}. Its chip is exactly that text.`
            : chipClip
            ? `No new viewer questions. This clip opens with a viewer's question or request, said aloud, with its chip.`
            : `No new viewer questions. Keep presenting; "chips" is empty.`,
          // Kept for a typed question to land fresh; only an answer to a real viewer may bring it up.
          ...(s.saveForViewers ? [`Leave out ${s.saveForViewers} entirely, in the line and the chip: that's for real viewers to ask about.`] : []),
        ].join(" "),
  ].join("\n");

  // A strict schema: the reply can only be these fields, so nothing but the clip reaches Director.
  // An answer to a draft first says whether the draft is clear enough to answer; an answer sent after
  // a draft answer first says whether that one already covered it. Both come first, so the model
  // decides before it writes the line, and the app drops the clip when it shouldn't be said.
  const decide = question && typing ? "clear" : question && answeredDraft ? "covered" : null;
  const schema = {
    type: "object",
    additionalProperties: false,
    required: [...(decide ? [decide] : []), "move", "action", "line", "chips"],
    properties: {
      ...(decide ? { [decide]: { type: "boolean" } } : {}),
      move: { type: "string" },
      action: { type: "string" },
      line: { type: "string" },
      chips: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label", "kind"],
          properties: { label: { type: "string" }, kind: { type: "string", enum: ["question", "action"] } },
        },
      },
    },
  };

  const started = Date.now();
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // Background clips are written a window ahead, so they get the stronger model (more varied,
      // ~2.5 s); a viewer is waiting on an answer, so that goes to the faster one (~1 s).
      model: question ? "gpt-5.4-mini" : "gpt-5.4",
      // "low" leaked its drafting notes into a spoken line; "none" never has.
      reasoning_effort: "none",
      response_format: { type: "json_schema", json_schema: { name: "clip", strict: true, schema } },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  const json = await res.json().catch(() => null);
  const text = json?.choices?.[0]?.message?.content;
  let beat: { move?: string; action?: string; line?: string; chips?: Chip[]; clear?: boolean; covered?: boolean } = {};
  try {
    beat = JSON.parse(text);
  } catch {}
  if (!res.ok || !beat.action || !beat.line) {
    return NextResponse.json({ error: "showrunner failed", detail: JSON.stringify(json).slice(0, 300) }, { status: 502 });
  }
  const chips = scripted ? [scripted] : (question === null && Array.isArray(beat.chips) ? beat.chips : [])
    .filter((c) => c && typeof c.label === "string" && c.label.length <= 40)
    .slice(0, 1)
    .map((c) => ({ label: c.label, kind: c.kind === "action" ? "action" : "question" }) as Chip);

  return NextResponse.json({
    ...(decide === "clear" ? { clear: beat.clear === true } : {}),
    ...(decide === "covered" ? { covered: beat.covered === true } : {}),
    move: beat.move ?? null,
    action: beat.action,
    line: beat.line,
    chips,
    prompt: directorPrompt(s, beat.action, beat.line),
    ms: Date.now() - started,
  });
}
