"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LiveStream } from "@/lib/live-stream";
import { scenarios } from "@/lib/scenarios";
import stills from "@/data/stills.json";
import { StreamCard } from "./StreamCard";
import { Splash } from "./Splash";
import { Home, Search, User } from "./icons";

type Stills = Record<string, { host: string; product: string; hostLocal: string; productLocal: string }>;
const STILLS = stills as Stills;

function params() {
  const q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  const res = q.get("res");
  return {
    resolution: (res === "480p" || res === "768p" ? res : "1080p") as "480p" | "768p" | "1080p",
    // Every host below the current card is live, so a swipe down always lands on a host already talking;
    // one swiped past stops, since a take only ever goes down. `?warm=n` keeps just the next n live.
    warm: q.has("warm") ? Math.max(0, Number(q.get("warm"))) : Infinity,
    // fal bills each session for at least 60 s. The last host in a take is reached about 45 s after it
    // connects and still has a chip and its answer to play, so it may run to 90 s; a host swiped past
    // or a closed app stops sooner.
    maxSeconds: Math.min(900, Math.max(60, Number(q.get("max") ?? 90))),
    chunkDuration: q.get("chunk") ? Number(q.get("chunk")) : undefined,
    only: q.get("only")?.split(",").filter(Boolean) ?? null,
    debug: q.has("debug"),
    // Every take in the installed app saves its timeline to the Mac, so a bad take can be read
    // afterwards; `?rec` also saves each host's video, which is development only.
    record: q.has("rec") || (typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches),
    recordVideo: q.has("rec"),
    // The installed app is the filming setup, so it goes live as it opens, behind the splash.
    autoStart: typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches,
  };
}

export function Feed() {
  const [config] = useState(params);
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState("");
  // The tap that went live belongs to one set of streams; a rebuilt set (a hot reload) needs a new tap.
  const [startedFor, setStartedFor] = useState<unknown>(null);
  const [active, setActive] = useState(0);
  const autoStarted = useRef(false);
  const cards = useRef<(HTMLDivElement | null)[]>([]);

  const list = useMemo(() => scenarios.filter((s) => !config.only || config.only.includes(s.id)), [config]);
  const streams = useMemo(
    () => list.map((s) => new LiveStream(s, { resolution: config.resolution, maxSeconds: config.maxSeconds, chunkDuration: config.chunkDuration, imageUrl: STILLS[s.id].host, record: config.record, recordVideo: config.recordVideo })),
    [list, config],
  );
  const started = startedFor === streams;

  useEffect(() => {
    fetch("/api/unlock").then((r) => r.json()).then((d) => setUnlocked(!!d.unlocked)).catch(() => setUnlocked(false));
  }, []);

  // Once per launch: after the app has been hidden (which stops every host), going live again takes a tap.
  useEffect(() => {
    if (unlocked && config.autoStart && !autoStarted.current) {
      autoStarted.current = true;
      setStartedFor(streams);
    }
  }, [unlocked, streams, config.autoStart]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.index))),
      { threshold: 0.6 },
    );
    cards.current.forEach((c) => c && io.observe(c));
    return () => io.disconnect();
  }, [unlocked, streams]);

  // Card 0 is the splash, so host i sits on card i + 1. Hosts behind the current card stop billing.
  useEffect(() => {
    if (!started) return;
    streams.forEach((s, i) => {
      const card = i + 1;
      const near = card >= active && card - active <= config.warm;
      if (near && s.canAutoStart) s.start();
      if (!near && (s.status === "live" || s.status === "connecting")) s.stop("away");
    });
  }, [active, started, streams, config.warm]);

  // The splash lifts by itself once the host it reveals and the one a swipe below are both talking,
  // so a take's first swipes always land on a live host; waiting for every host would spend the
  // second host's opening line, where the viewer types. Once per launch, and only from the splash.
  const lifted = useRef(false);
  useEffect(() => {
    if (active !== 0) lifted.current = true;
    if (!started || lifted.current) return;
    const first = streams.slice(0, 2);
    const check = () => {
      if (lifted.current || !first.every((s) => s.status === "live")) return;
      lifted.current = true;
      cards.current[1]?.scrollIntoView({ behavior: "smooth" });
    };
    check();
    const offs = first.map((s) => s.subscribe(check));
    return () => offs.forEach((off) => off());
  }, [started, streams, active]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        streams.forEach((s) => s.stop("away"));
        setStartedFor(null);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      streams.forEach((s) => s.stop());
    };
  }, [streams]);

  if (unlocked === null) return <main className="app" />;
  if (!unlocked) {
    return (
      <main className="app gate">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await fetch("/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode }) });
            setUnlocked(r.ok);
          }}
        >
          <input value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Passcode" autoFocus inputMode="text" autoCapitalize="off" />
          <button type="submit">Enter</button>
        </form>
      </main>
    );
  }

  return (
    <main className="app">
      <div className="feed">
        <div className="slot" data-index={0} ref={(el) => { cards.current[0] = el; }}>
          <Splash />
        </div>
        {streams.map((s, i) => (
          <div key={s.scenario.id} className="slot" data-index={i + 1} ref={(el) => { cards.current[i + 1] = el; }}>
            <StreamCard stream={s} poster={STILLS[s.scenario.id].hostLocal} thumb={STILLS[s.scenario.id].productLocal} active={started && i + 1 === active} debug={config.debug} />
          </div>
        ))}
      </div>
      {!started && active > 0 && (
        <button className="go-live" onClick={() => setStartedFor(streams)} aria-label="Go live">
          <span className="go-live-dot" /> Tap to go live
        </button>
      )}
      <footer className="tabbar">
        <button className="on"><Home /></button>
        <button><Search /></button>
        <button><User /></button>
      </footer>
    </main>
  );
}
