"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LiveStream } from "@/lib/live-stream";
import { BRAND } from "@/lib/scenarios";
import { Bell, Bookmark, Chevron, Hand, Leaf, Lock, More, Pin, Send, Share, Shield, Spark, Truck } from "./icons";

type Props = {
  stream: LiveStream;
  poster: string;
  thumb: string;
  active: boolean;
  debug: boolean;
};

function useStream(stream: LiveStream) {
  return useSyncExternalStore(stream.subscribe, () => stream.rev, () => 0);
}

function Countdown() {
  const [left, setLeft] = useState(59);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => (s <= 1 ? 59 : s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="countdown">0:{String(left).padStart(2, "0")}</span>;
}

function Price({ value }: { value: number }) {
  const [dollars, cents] = value.toFixed(2).split(".");
  return (
    <span className="price">
      <span className="price-cur">$</span>
      {dollars}
      <sup>{cents}</sup>
    </span>
  );
}

export function StreamCard({ stream, poster, thumb, active, debug }: Props) {
  useStream(stream);
  const video = useRef<HTMLVideoElement>(null);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const s = stream.scenario;
  const p = s.product;
  const off = Math.round((1 - p.price / p.compareAt) * 100);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (stream.stream && v.srcObject !== stream.stream) {
      v.srcObject = stream.stream;
      v.play().catch(() => {});
    }
    if (!stream.stream && v.srcObject) v.srcObject = null;
  });

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !active;
    if (active) v.play().catch(() => {});
  }, [active, stream.stream]);

  const submit = () => {
    if (!draft.trim()) return;
    stream.ask(draft);
    setDraft("");
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const st = stream.stats;
  const elapsed = st.startedAt ? (performance.now() - st.startedAt) / 1000 : 0;

  return (
    <section className="card">
      <video ref={video} className="feed-video" poster={poster} playsInline autoPlay muted />
      {!stream.stream && <img className="feed-video" src={poster} alt="" />}
      <div className="shade-top" />
      <div className="shade-bottom" />

      <header className="topbar">
        <div>
          <div className="wordmark">{BRAND}</div>
          <button className="buyer-info">
            <Pin size={12} /> Buyer info <Chevron size={11} />
          </button>
        </div>
        <div className="top-actions">
          <span className="coin">$</span>
          <Bell size={20} />
        </div>
      </header>

      <nav className="rail">
        <button><Bookmark /><span>Save</span></button>
        <button onClick={() => navigator.share?.({ title: p.title, url: location.href }).catch(() => {})}><Share /><span>Share</span></button>
        <button><More /><span>More</span></button>
      </nav>

      <div className="bubbles">
        {stream.bubbles.map((b) => (
          <div key={b.id} className="bubble">{b.text}</div>
        ))}
      </div>

      <div className="bottom">
        <div className="chips">
          {stream.chips.map((c) => (
            <button key={c.id} className="chip" onClick={() => stream.ask(c.label, c)}>
              {c.kind === "action" ? <Hand size={13} /> : <Spark size={13} />}
              {c.label}
            </button>
          ))}
        </div>

        <form className="ask" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input value={draft} onChange={(e) => { setDraft(e.target.value); stream.draft(e.target.value); }} onFocus={() => stream.note("input_focus")} onBlur={() => stream.note("input_blur")} placeholder="Ask anything..." enterKeyHint="send" maxLength={140} />
          {draft && <button type="submit" className="ask-send" aria-label="Send"><Send size={16} /></button>}
        </form>

        <div className="benefits">
          <div className="benefits-track">
            {[...p.benefits, ...p.benefits].map((b, i) => (
              <span key={i}><Leaf size={11} />{b}</span>
            ))}
          </div>
        </div>

        <div className="product">
          <img className="thumb" src={thumb} alt="" />
          <div className="product-text">
            <div className="product-title">{p.title}</div>
            <div className="product-from">from {p.brand}</div>
          </div>
          <div className="product-price">
            <Price value={p.price} />
            <div className="price-row">
              <s>${p.compareAt.toFixed(2)}</s>
              <span className="off">-{off}%</span>
            </div>
            <Countdown />
          </div>
        </div>

        <button className="buy" onClick={() => { setToast("Demo only – nothing was charged"); setTimeout(() => setToast(null), 1800); }}>Buy Now</button>
        <div className="trust">
          <span><Lock size={12} />Secure checkout</span>
          <span><Truck size={12} />Free shipping</span>
          <span><Shield size={12} />Money-back guarantee</span>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
      {(stream.status === "error" || (stream.status === "ended" && stream.endReason !== "away")) && (
        <button className="reconnect" onClick={() => stream.start()}>{stream.status === "error" ? "Reconnect" : "Go live again"}</button>
      )}
      {debug && (
        <pre className="debug">
          {`${s.id} ${stream.status}${stream.error ? ` (${stream.error})` : ""}
t ${elapsed.toFixed(0)}s  chunks ${st.chunks}  gen ${st.generatedSeconds.toFixed(0)}s  ~$${(Math.max(60, st.generatedSeconds) * 0.08).toFixed(2)}
first chunk ${st.firstChunkAt && st.startedAt ? ((st.firstChunkAt - st.startedAt) / 1000).toFixed(1) + "s" : "-"}  buffer ${st.buffer.toFixed(1)}s  misses ${st.deadlineMisses}
last answer ${st.lastAnswerMs ? (st.lastAnswerMs / 1000).toFixed(1) + "s" : "-"}`}
        </pre>
      )}
    </section>
  );
}
