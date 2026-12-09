import { createFalClient, type ManagedRealtimeSession } from "@fal-ai/client";
import { wma, type WmaRealtimeSession } from "@fal-ai/client/realtime";
import { directorPrompt, type Chip, type Scenario } from "./scenarios";

const fal = createFalClient({ proxyUrl: "/api/fal/proxy" });

export type StreamStatus = "idle" | "connecting" | "live" | "ended" | "error";
export type ShownChip = Chip & { id: string };
export type Bubble = { id: number; text: string };
export type StreamStats = {
  startedAt: number | null;
  configuredAt: number | null;
  firstChunkAt: number | null;
  chunks: number;
  generatedSeconds: number;
  buffer: number;
  deadlineMisses: number;
  lastAnswerMs: number | null;
};

type Beat = { line: string; move: string | null; action: string; chips: Chip[]; prompt: string; question: string | null; askedAt: number | null; ms?: number; typing?: boolean; clear?: boolean; covered?: boolean; bubble?: number };
type SentBeat = Beat & { version: number; heard: boolean; playsAt: number | null };
type Options = { resolution: "480p" | "768p" | "1080p"; maxSeconds: number; chunkDuration?: number; imageUrl: string; record?: boolean; recordVideo?: boolean };
type LogEvent = { t: number; type: string } & Record<string, unknown>;

// A chip is up from this long before its line plays (the line opens by saying it, so a tap gets
// the host saying it back within this time) until shortly after the line starts.
const CHIP_LEAD_MS = 4000;
const CHIP_AFTER_MS = 1000;
// How long a viewer's question stays up once the line answering it has started.
const BUBBLE_AFTER_MS = 4000;

// Dev only (?rec): the fal client keeps its RTCPeerConnection private, so note each one as it is
// created, to log per-track playout stats for diagnosing audio/video drift.
const peers: RTCPeerConnection[] = [];
function watchPeers() {
  if (typeof window === "undefined" || (window as { __peersWatched?: boolean }).__peersWatched) return;
  (window as { __peersWatched?: boolean }).__peersWatched = true;
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Native {
    constructor(config?: RTCConfiguration) {
      super(config);
      peers.push(this);
    }
  } as typeof RTCPeerConnection;
}

/*
 * Director starts generating the next chunk when the current chunk starts playing, and uses the
 * newest prompt at that moment. Each chunk-playing window therefore gets exactly one prompt: two
 * would skip the first, none would stretch the previous line over two chunks (silence or babble).
 */
export class LiveStream {
  rev = 0;
  status: StreamStatus = "idle";
  stream: MediaStream | null = null;
  chips: ShownChip[] = [];
  bubbles: Bubble[] = [];
  error: string | null = null;
  // Why the last session ended. Only "away" (scrolled off or tab hidden) may restart without a tap.
  endReason: string | null = null;
  stats: StreamStats = this.freshStats();

  private session: ManagedRealtimeSession<WmaRealtimeSession> | null = null;
  private run = 0;
  private version = 1;
  private sent = new Map<number, SentBeat>();
  private nextBeat: Beat | null = null;
  private prefetching = false;
  // The line sent that Director has not yet taken for a chunk; at most one at a time (see trySend).
  private waiting: number | null = 1;
  private configured = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private listeners = new Set<() => void>();
  private bubbleId = 0;
  private chipsShownFor = new Set<number>();
  private playbackSeconds = 8.5;
  private timeline: LogEvent[] = [];
  private recorder: MediaRecorder | null = null;
  private recName: string | null = null;
  // Answer-while-typing (see draft()): the viewer's text so far, the last draft answer sent, the
  // one being written, and a count of sends so a draft answer written before a send isn't sent after it.
  private draftText = "";
  private pre: { draft: string; version: number } | null = null;
  private preFetch: { draft: string; beat: Promise<Beat | null> } | null = null;
  private asks = 0;

  constructor(readonly scenario: Scenario, private opts: Options) {
    this.reset();
  }

  private freshStats(): StreamStats {
    return { startedAt: null, configuredAt: null, firstChunkAt: null, chunks: 0, generatedSeconds: 0, buffer: 0, deadlineMisses: 0, lastAnswerMs: null };
  }

  // Everything that belongs to one Director session, so a restarted stream configures afresh.
  private reset() {
    const s = this.scenario;
    this.version = 1;
    this.sent = new Map([[1, { version: 1, line: s.opening.line, move: "opening", action: s.opening.action, chips: [], prompt: "", question: null, askedAt: null, heard: false, playsAt: null }]]);
    this.chipsShownFor = new Set();
    this.nextBeat = null;
    this.prefetching = false;
    this.waiting = 1; // the opening, sent with configure
    this.draftText = "";
    this.pre = null;
    this.preFetch = null;
    this.configured = false;
    this.bubbles = [];
    this.error = null;
    this.chips = [];
    this.stats = this.freshStats();
    this.timeline = [];
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private emit() {
    this.rev++;
    this.listeners.forEach((fn) => fn());
  }
  private later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, Math.max(0, ms));
    this.timers.add(t);
  }
  private log(type: string, data: Record<string, unknown> = {}) {
    if (!this.opts.record || this.stats.startedAt === null) return;
    const event = { t: Math.round(performance.now() - this.stats.startedAt), type, ...data };
    this.timeline.push(event);
    // Each event is also saved as it happens: a page that is closed or hidden mid-run never gets to
    // upload the whole timeline at the end, and keepalive lets this last one out as the page goes.
    if (this.recName) void fetch(`/api/dev/rec?name=${this.recName}.ndjson&append`, { method: "POST", body: JSON.stringify(event) + "\n", keepalive: true }).catch(() => {});
  }

  // Marks a moment from the UI (such as the ask box opening the keyboard) on the recorded timeline.
  note(type: string) {
    this.log(type);
  }

  start() {
    if (this.status === "connecting" || this.status === "live") return;
    this.reset();
    this.status = "connecting";
    this.stats.startedAt = performance.now();
    this.recName = this.opts.record ? `${this.scenario.id}-${this.opts.resolution}-${new Date().toISOString().replace(/[:.]/g, "-")}` : null;
    this.emit();
    const s = this.scenario;
    const run = ++this.run;
    const mine = () => run === this.run && this.session !== null;
    if (this.opts.record) {
      watchPeers();
      const before = peers.length;
      const poll = () => {
        if (!mine()) return;
        const pc = peers[before];
        if (pc) void this.logStats(pc);
        this.later(poll, 2000);
      };
      this.later(poll, 2000);
    }
    this.session = fal.realtime.open(wma("minimax/h3-max/director"), {
      receive: ["video", "audio"],
      onState: (state) => {
        if (!mine()) return;
        if (state === "live" && !this.configured) {
          this.configured = true;
          this.log("configure", { line: s.opening.line });
          this.session?.send({
            type: "configure",
            protocol_version: 1,
            prompt_version: 1,
            prompt: directorPrompt(s, s.opening.action, s.opening.line, true),
            image_url: this.opts.imageUrl,
            resolution: this.opts.resolution,
            aspect_ratio: "9:16",
            memory: 2,
            ...(this.opts.chunkDuration ? { chunk_duration: this.opts.chunkDuration } : {}),
          });
          this.later(() => this.stop("time limit"), this.opts.maxSeconds * 1000);
        }
        if ((state === "failed" || state === "closed") && this.status !== "ended") this.fail(`connection ${state}`);
      },
      onMedia: (stream) => {
        if (!mine()) return;
        this.stream = stream;
        this.emit();
      },
      onData: (raw) => mine() && this.onData(raw),
      onError: (e) => mine() && this.fail(e instanceof Error ? e.message : String(e)),
    });
    void this.prefetch();
  }

  get canAutoStart() {
    return this.status === "idle" || (this.status === "ended" && this.endReason === "away");
  }

  stop(reason = "stopped") {
    if (this.status === "ended" || this.status === "idle") return;
    this.log("stop", { reason });
    this.finishRecording();
    try {
      this.session?.send({ type: "stop" });
    } catch {}
    const session = this.session;
    this.session = null;
    setTimeout(() => void Promise.resolve(session?.close()).catch(() => {}), 500);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.status = "ended";
    this.endReason = reason;
    this.error = reason === "stopped" || reason === "away" ? null : reason;
    this.emit();
  }

  private fail(message: string) {
    if (this.status === "ended" || this.status === "error" || this.status === "idle") return;
    this.stop(message);
    this.status = "error";
    this.emit();
  }

  ask(text: string, chip?: ShownChip) {
    const question = text.trim().slice(0, 140);
    if (!question || this.status !== "live") return;
    const match = chip;
    const id = ++this.bubbleId;
    this.bubbles = [...this.bubbles, { id, text: question }].slice(-2);
    if (match) this.chips = this.chips.filter((c) => c.id !== match.id);
    // The question stays up until the host says the answer (see onChunk), or this long at most.
    this.later(() => this.dropBubble(id), 30000);
    this.emit();
    this.log("ask", { question, chip: !!chip });
    if (match) return; // the line that opens by saying it is about to play
    this.asks++;
    this.draft("");
    void this.answer(question, id);
  }

  private dropBubble(id: number) {
    if (!this.bubbles.some((b) => b.id === id)) return;
    this.bubbles = this.bubbles.filter((b) => b.id !== id);
    this.emit();
  }

  // A question's bubble goes a few seconds after the line answering it starts.
  private attachBubble(beat: SentBeat, id: number) {
    if (beat.heard) this.later(() => this.dropBubble(id), BUBBLE_AFTER_MS);
    else beat.bubble = id;
  }

  // Answer while the viewer types. Director only takes a new line as it starts a chunk, and a line
  // sent just after that waits a whole chunk; so the text typed so far is answered as it grows, one
  // draft at a time, which can catch Director's next take before the viewer presses send. Director
  // keeps only the newest waiting line, so a later draft, or the question as sent, replaces it if untaken.
  draft(text: string) {
    this.draftText = text.trim().slice(0, 140);
    void this.preAnswer();
  }

  // Once Director has taken a draft answer it will be said, so no other draft answer may follow it:
  // the rest waits for the question as sent (see answer()).
  private draftTaken() {
    return this.pre !== null && this.waiting !== this.pre.version;
  }

  private async preAnswer() {
    const draft = this.draftText;
    if (!draft || this.preFetch || draft === this.pre?.draft || this.status !== "live" || this.draftTaken()) return;
    const asks = this.asks;
    const pending = this.fetchBeat(draft, { typing: true });
    this.preFetch = { draft, beat: pending };
    const beat = await pending;
    this.preFetch = null;
    if (!beat || asks !== this.asks || this.status !== "live" || this.draftTaken()) return;
    if (beat.clear === false) {
      this.log("draft_unclear", { draft });
    } else {
      this.sendAnswer(beat, null);
      this.pre = { draft, version: this.version };
    }
    void this.preAnswer(); // the newest text, if they kept typing meanwhile
  }

  // Clips in the order Director will play them, for the showrunner's memory.
  private history() {
    return [...this.sent.values()].sort((a, b) => a.version - b.version).map((b) => ({ line: b.line, move: b.move, action: b.action }));
  }

  private async fetchBeat(question: string | null, extra: { typing?: boolean; answeredDraft?: string | null } = {}): Promise<Beat | null> {
    const run = this.run;
    try {
      const res = await fetch("/api/beat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: this.scenario.id, history: this.history(), question, seconds: this.playbackSeconds, typing: !!extra.typing, answeredDraft: extra.answeredDraft ?? null }),
      });
      const beat = await res.json();
      if (!res.ok) throw new Error(beat.error ?? "showrunner failed");
      if (run !== this.run || !this.session) return null;
      return { line: beat.line, move: beat.move ?? null, action: beat.action, chips: beat.chips ?? [], prompt: beat.prompt, question, askedAt: null, ms: beat.ms, typing: !!extra.typing, clear: beat.clear, covered: beat.covered };
    } catch (e) {
      console.warn("beat failed", e);
      return null;
    }
  }

  private async prefetch() {
    if (this.prefetching || this.nextBeat) return;
    this.prefetching = true;
    const beat = await this.fetchBeat(null);
    this.prefetching = false;
    if (!beat) return;
    this.nextBeat = beat;
    this.trySend();
  }

  private async answer(question: string, bubble: number) {
    const askedAt = performance.now();
    const pre = this.pre;
    this.pre = null;
    // The draft answer already sent is for exactly this question: it stands.
    const sentPre = pre && this.sent.get(pre.version);
    if (pre?.draft === question && sentPre) {
      sentPre.askedAt = askedAt;
      this.attachBubble(sentPre, bubble);
      return;
    }
    // A draft answer Director has taken will be said, so the showrunner answers only what it missed.
    const taken = pre && sentPre && this.waiting !== pre.version ? pre.draft : null;
    // An untaken draft answer is about to be replaced: keep it out of the showrunner's memory.
    if (pre && sentPre && !taken) this.drop(pre.version);
    const writing = this.preFetch?.draft === question ? this.preFetch.beat : null;
    const beat = await (writing ?? this.fetchBeat(question, { answeredDraft: taken }));
    if (!beat || this.status !== "live") return;
    // Answered already by the draft answer Director took: nothing more to say.
    if (beat.covered && sentPre) {
      sentPre.askedAt = askedAt;
      this.attachBubble(sentPre, bubble);
      this.log("covered", { question, by: pre?.version });
      return;
    }
    this.sendAnswer({ ...beat, question, typing: false, bubble }, askedAt);
  }

  // Questions jump the queue: Director keeps only the newest waiting prompt, so an answer replaces
  // the line waiting for the next chunk, and that line is never said.
  private sendAnswer(beat: Beat, askedAt: number | null) {
    if (this.waiting !== null && this.waiting !== 1) this.drop(this.waiting);
    this.send({ ...beat, askedAt });
    if (this.nextBeat) {
      this.nextBeat = null; // written before the question; write a fresh one that knows the answer
      void this.prefetch();
    }
  }

  private send(beat: Beat) {
    if (!this.session) return;
    const version = ++this.version;
    this.sent.set(version, { ...beat, version, heard: false, playsAt: null });
    this.waiting = version;
    this.session.send({ type: "prompt", prompt_version: version, prompt: beat.prompt, replan: true });
    this.log("prompt", { version, move: beat.move, action: beat.action, line: beat.line, chips: beat.chips.map((c) => c.label), question: beat.question, typing: !!beat.typing, llmMs: beat.ms });
  }

  // Director takes the newest waiting prompt each time it starts a chunk and says so with
  // prompt_applied; a newer prompt replaces one still waiting. So exactly one line waits at a time,
  // and the next goes as soon as the last is taken, whatever the resolution's timing.
  private trySend() {
    if (this.waiting !== null || !this.nextBeat || !this.session) return;
    const beat = this.nextBeat;
    this.nextBeat = null;
    this.send(beat);
    void this.prefetch();
  }

  private onData(raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    switch (msg.type) {
      case "configured":
        this.stats.configuredAt = performance.now();
        if (typeof msg.chunk_duration === "number") this.playbackSeconds = Math.max(3, msg.chunk_duration - 39 / 24);
        break;
      case "prompt_pending":
        this.log("pending", { version: Number(msg.prompt_version) });
        break;
      case "prompt_applied": {
        const version = Number(msg.prompt_version);
        this.log("applied", { version });
        if (this.waiting !== null && version >= this.waiting) this.waiting = null;
        this.trySend();
        break;
      }
      case "prompt_rejected": {
        const version = Number(msg.prompt_version);
        this.log("rejected", { version, code: msg.code ?? null });
        if (version === this.waiting) {
          this.waiting = null;
          this.drop(version);
        }
        this.trySend();
        break;
      }
      case "chunk":
        this.onChunk(msg);
        break;
      case "session_info":
        this.log("session_info", msg);
        break;
      case "deadline_missed":
        this.stats.deadlineMisses++;
        this.log("deadline_missed");
        break;
      case "stream_exhausted":
        this.stop("stream ended");
        return;
      case "error":
        if (["configuration_timeout", "initialization_timeout", "invalid_input", "balance_unavailable", "content_policy", "generation_timeout", "generation_failed", "invalid_initial_image"].includes(String(msg.code))) {
          this.fail(`${msg.code}: ${msg.error ?? ""}`);
          return;
        }
        console.warn("director error", msg);
        break;
    }
    this.emit();
  }

  private onChunk(msg: Record<string, unknown>) {
    const version = Number(msg.prompt_version);
    const bufferMs = Number(msg.buffer_depth_seconds ?? 0) * 1000;
    const playbackMs = Number(msg.playback_seconds ?? this.playbackSeconds) * 1000;
    this.stats.chunks++;
    this.stats.generatedSeconds += playbackMs / 1000;
    this.stats.buffer = bufferMs / 1000;
    if (this.stats.firstChunkAt === null) this.stats.firstChunkAt = performance.now();
    if (this.status === "connecting") {
      this.status = "live";
      this.emit(); // the feed lifts its splash once the first hosts are live
    }
    this.log("chunk", { version, buffer: msg.buffer_depth_seconds, playback: msg.playback_seconds, gen: msg.generation_seconds, next: msg.next_generation_estimate_seconds });
    this.startRecording();

    // Lines Director skipped never get said; drop them from the showrunner's memory.
    this.sent.forEach((b) => b.version < version && !b.heard && this.drop(b.version));
    const beat = this.sent.get(version);
    const firstTime = !!beat && !beat.heard;
    if (beat && firstTime) {
      beat.heard = true;
      beat.playsAt = performance.now() + bufferMs;
    }

    if (beat && firstTime && beat.question && beat.askedAt !== null) {
      const askedAt = beat.askedAt;
      this.later(() => {
        this.stats.lastAnswerMs = performance.now() - askedAt;
        this.emit();
      }, bufferMs);
    }
    // This line has started: its chip has been said aloud, so it goes shortly.
    if (beat && firstTime) this.later(() => this.hideChips(version), bufferMs + CHIP_AFTER_MS);
    if (beat && firstTime && beat.bubble !== undefined) {
      const id = beat.bubble;
      this.later(() => this.dropBubble(id), bufferMs + BUBBLE_AFTER_MS);
    }
    // The next line plays when this chunk ends: put its chip up just before. A host whose viewer
    // questions are written in advance opens every line with one, so its next chip goes up as soon
    // as the last one has been said, and a chip is always there to tap.
    const lead = this.scenario.viewerAsks ? playbackMs - CHIP_AFTER_MS : CHIP_LEAD_MS;
    const next = [...this.sent.values()].filter((b) => b.version > version && !b.heard).sort((a, b) => a.version - b.version)[0];
    if (next && next.chips.length && !this.chipsShownFor.has(next.version)) {
      this.chipsShownFor.add(next.version);
      this.later(() => this.showChips(next.version), Math.max(0, bufferMs + playbackMs - lead));
    }

    void this.prefetch();
  }

  private showChips(version: number) {
    const beat = this.sent.get(version);
    if (!beat || beat.heard) return;
    this.chips = beat.chips.map((c, i) => ({ ...c, id: `v${version}-${i}` }));
    this.log("chips", { version, chips: beat.chips.map((c) => c.label) });
    this.emit();
  }

  private hideChips(version: number) {
    this.chips = this.chips.filter((c) => !c.id.startsWith(`v${version}-`));
    this.emit();
  }

  // A line that will never play: forget it, and take down its chip if it is up.
  private drop(version: number) {
    this.sent.delete(version);
    this.hideChips(version);
  }

  private async logStats(pc: RTCPeerConnection) {
    const report = await pc.getStats().catch(() => null);
    if (!report) return;
    const out: Record<string, unknown> = {};
    report.forEach((r) => {
      if (r.type !== "inbound-rtp") return;
      const k = r.kind as string;
      out[k] = {
        jbDelayMs: r.jitterBufferEmittedCount ? Math.round((r.jitterBufferDelay / r.jitterBufferEmittedCount) * 1000) : null,
        jbTargetMs: r.jitterBufferEmittedCount ? Math.round(((r.jitterBufferTargetDelay ?? 0) / r.jitterBufferEmittedCount) * 1000) : null,
        jbDelayTotal: r.jitterBufferDelay,
        jbEmitted: r.jitterBufferEmittedCount,
        lost: r.packetsLost,
        ...(k === "video"
          ? { decoded: r.framesDecoded, dropped: r.framesDropped, freezes: r.freezeCount, freezeS: r.totalFreezesDuration, fps: r.framesPerSecond }
          : { concealed: r.concealedSamples, inserted: r.insertedSamplesForDeceleration, removed: r.removedSamplesForAcceleration, samples: r.totalSamplesReceived }),
      };
    });
    report.forEach((r) => {
      if (r.type === "remote-outbound-rtp") out[`sr_${r.kind}`] = { remoteTs: r.remoteTimestamp, reports: r.reportsSent };
    });
    this.log("stats", out);
  }

  private startRecording() {
    if (!this.opts.recordVideo || this.recorder || !this.stream || typeof MediaRecorder === "undefined") return;
    const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(this.stream, type ? { mimeType: type, videoBitsPerSecond: 8_000_000 } : undefined);
    const parts: Blob[] = [];
    const timeline = this.timeline;
    const name = this.recName;
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => {
      const ext = recorder.mimeType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(parts, { type: recorder.mimeType });
      void fetch(`/api/dev/rec?name=${name}.${ext}`, { method: "POST", body: blob }).catch(() => {});
      void fetch(`/api/dev/rec?name=${name}.json`, { method: "POST", body: JSON.stringify({ resolution: this.opts.resolution, events: timeline }, null, 1) }).catch(() => {});
    };
    recorder.start(1000);
    this.recorder = recorder;
    this.log("rec_start", { mimeType: recorder.mimeType });
  }

  private finishRecording() {
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }
}
