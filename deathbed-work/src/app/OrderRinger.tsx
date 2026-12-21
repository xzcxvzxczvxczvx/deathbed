"use client";

// OrderRinger — a top-right control that rings a sound when a new paid order
// arrives, on whichever tab/page of the app the user has open.
//
// How it works:
//   • Every POLL_MS it asks /api/latest-order for the most recent paid order.
//   • It baselines silently on mount, then rings whenever a newer order's
//     timestamp appears.
//   • The sound LOOPS until the user moves the mouse or presses a key (their
//     presence = acknowledgement), at which point it stops everywhere.
//   • Multiple open tabs coordinate over a BroadcastChannel so exactly ONE
//     tab plays (claim + lowest-id arbitration), and activity in ANY tab
//     stops the ring in the tab that's playing.
//   • Settings (on/off, which sound, volume, custom upload) live in
//     localStorage; the custom audio file lives in IndexedDB so it survives
//     reloads.

import { useCallback, useEffect, useRef, useState } from "react";

const POLL_MS = 6000;
const CHANNEL = "deathbed-order-ringer";
const LS = {
  enabled: "ringer.enabled",
  sound: "ringer.sound",
  volume: "ringer.volume",
  customName: "ringer.customName",
  repeat: "ringer.repeat",
};

// Bundled presets live in /public/sounds (generated, seamlessly loopable).
const PRESETS = [
  { value: "preset:ring.wav", label: "Telephone ring", src: "/sounds/ring.wav" },
  { value: "preset:chime.wav", label: "Chime", src: "/sounds/chime.wav" },
  { value: "preset:alarm.wav", label: "Alarm", src: "/sounds/alarm.wav" },
];
const CUSTOM_VALUE = "custom";

// ---- IndexedDB: store the (potentially large) custom audio file -------------
function idbCustom(action: "get" | "put" | "del", blob?: Blob): Promise<Blob | null> {
  return new Promise((resolve) => {
    const open = indexedDB.open("ringer", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const dbi = open.result;
      const store = dbi.transaction("files", action === "get" ? "readonly" : "readwrite").objectStore("files");
      let req: IDBRequest;
      if (action === "get") req = store.get("custom");
      else if (action === "put") req = store.put(blob!, "custom");
      else req = store.delete("custom");
      req.onsuccess = () => resolve(action === "get" ? ((req.result as Blob) ?? null) : null);
      req.onerror = () => resolve(null);
    };
  });
}

type Latest = { id: string; ts: string; productName?: string; amount?: string } | null;

export default function OrderRinger() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [sound, setSound] = useState<string>(PRESETS[0].value);
  const [volume, setVolume] = useState(0.8);
  const [customName, setCustomName] = useState<string | null>(null);
  // repeat = loop until the user moves mouse/keyboard; otherwise play once.
  const [repeat, setRepeat] = useState(true);
  const [ringing, setRinging] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const customUrlRef = useRef<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const tabIdRef = useRef<string>("");
  const lastSeenRef = useRef<string | null>(null);
  const enabledRef = useRef(enabled);
  const repeatRef = useRef(repeat);
  const ringingRef = useRef(false);
  const unlockedRef = useRef(false);
  // claims[ts] = set of tab ids contending to ring for that order timestamp.
  const claimsRef = useRef<Map<string, Set<string>>>(new Map());

  useEffect(() => { enabledRef.current = enabled; }, [enabled]);
  useEffect(() => { repeatRef.current = repeat; }, [repeat]);

  // ---- load persisted settings on mount -------------------------------------
  useEffect(() => {
    // Per-tab id used for cross-tab ring arbitration. Generated here (not at
    // render) to keep render pure and stable across re-renders.
    tabIdRef.current = (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
    try {
      setEnabled(localStorage.getItem(LS.enabled) === "1");
      const s = localStorage.getItem(LS.sound);
      if (s) setSound(s);
      const v = parseFloat(localStorage.getItem(LS.volume) ?? "");
      if (Number.isFinite(v)) setVolume(Math.min(1, Math.max(0, v)));
      setCustomName(localStorage.getItem(LS.customName));
      // Default to repeat unless the user explicitly chose play-once.
      setRepeat(localStorage.getItem(LS.repeat) !== "0");
    } catch {}
  }, []);

  // ---- resolve the active <audio> src ---------------------------------------
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    let cancelled = false;
    (async () => {
      if (sound === CUSTOM_VALUE) {
        const blob = await idbCustom("get");
        if (cancelled) return;
        if (customUrlRef.current) URL.revokeObjectURL(customUrlRef.current);
        if (blob) {
          customUrlRef.current = URL.createObjectURL(blob);
          el.src = customUrlRef.current;
        } else {
          el.removeAttribute("src"); // no custom file uploaded yet
        }
      } else {
        const preset = PRESETS.find((p) => p.value === sound) ?? PRESETS[0];
        el.src = preset.src;
      }
    })();
    return () => { cancelled = true; };
  }, [sound]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // ---- ring control ---------------------------------------------------------
  const stopRinging = useCallback((broadcast = true) => {
    ringingRef.current = false;
    setRinging(false);
    const el = audioRef.current;
    if (el) { el.pause(); el.currentTime = 0; }
    if (broadcast) channelRef.current?.postMessage({ type: "stop" });
  }, []);

  const startRinging = useCallback(() => {
    const el = audioRef.current;
    if (!el || !el.getAttribute("src")) return;
    el.loop = repeatRef.current;
    el.volume = volume;
    el.currentTime = 0;
    el.play().then(() => {
      ringingRef.current = true;
      setRinging(true);
    }).catch(() => {
      // Autoplay blocked because the user hasn't interacted with this tab yet.
      // Nothing we can do until a gesture unlocks audio; stays silent.
    });
  }, [volume]);

  // ---- cross-tab coordination + activity-to-stop ----------------------------
  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    channelRef.current = ch;

    ch.onmessage = (e) => {
      const m = e.data as { type: string; ts?: string; id?: string };
      if (m.type === "stop") {
        if (ringingRef.current) stopRinging(false);
      } else if (m.type === "claim" && m.ts && m.id) {
        // Track a competing tab's claim; whoever has the lowest id wins.
        if (!claimsRef.current.has(m.ts)) claimsRef.current.set(m.ts, new Set());
        claimsRef.current.get(m.ts)!.add(m.id);
        // Sync our baseline so we don't independently re-ring this order.
        if (!lastSeenRef.current || m.ts > lastSeenRef.current) lastSeenRef.current = m.ts;
      }
    };

    // Any pointer/keyboard activity in any tab acknowledges the ring.
    const onActivity = () => { if (ringingRef.current) stopRinging(true); };
    const acts: (keyof WindowEventMap)[] = ["mousemove", "mousedown", "keydown", "wheel", "touchstart"];
    for (const a of acts) window.addEventListener(a, onActivity, { passive: true });

    return () => {
      ch.close();
      for (const a of acts) window.removeEventListener(a, onActivity);
    };
  }, [stopRinging]);

  // Try to unlock audio playback on the first user gesture (browsers block
  // autoplay until then). Priming once is enough for the session.
  useEffect(() => {
    const unlock = () => {
      if (unlockedRef.current) return;
      const el = audioRef.current;
      if (!el || !el.getAttribute("src")) return;
      const prevVol = el.volume;
      el.volume = 0;
      el.play().then(() => { el.pause(); el.currentTime = 0; el.volume = prevVol; unlockedRef.current = true; })
        .catch(() => { el.volume = prevVol; });
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);

  // ---- the poll loop --------------------------------------------------------
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch("/api/latest-order", { cache: "no-store" });
        const j = await r.json();
        const latest: Latest = j?.latest ?? null;
        if (!alive || !latest) return;

        // First sighting baselines silently so pre-existing orders don't ring.
        if (lastSeenRef.current === null) { lastSeenRef.current = latest.ts; return; }
        if (latest.ts <= lastSeenRef.current) return;
        if (!enabledRef.current) { lastSeenRef.current = latest.ts; return; }

        // A genuinely new paid order while ringing is enabled. Contend to ring.
        const ts = latest.ts;
        const myId = tabIdRef.current;
        if (!claimsRef.current.has(ts)) claimsRef.current.set(ts, new Set());
        claimsRef.current.get(ts)!.add(myId);
        channelRef.current?.postMessage({ type: "claim", ts, id: myId });
        // Give other tabs a moment to register their claims, then the lowest
        // id wins and actually plays — exactly one ring across all tabs.
        setTimeout(() => {
          const ids = claimsRef.current.get(ts);
          const winner = ids ? [...ids].sort()[0] : myId;
          lastSeenRef.current = ts;
          claimsRef.current.delete(ts);
          if (winner === myId) startRinging();
        }, 200);
      } catch {}
    };
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [startRinging]);

  // ---- settings handlers ----------------------------------------------------
  const persist = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    persist(LS.enabled, next ? "1" : "0");
    if (!next && ringingRef.current) stopRinging(true);
  };

  const onSelectSound = (v: string) => { setSound(v); persist(LS.sound, v); };

  const onVolume = (v: number) => { setVolume(v); persist(LS.volume, String(v)); };

  const onSelectRepeat = (next: boolean) => {
    setRepeat(next);
    persist(LS.repeat, next ? "1" : "0");
    if (audioRef.current) audioRef.current.loop = next;
  };

  const onUpload = async (file: File | null) => {
    if (!file) return;
    await idbCustom("put", file);
    setCustomName(file.name);
    persist(LS.customName, file.name);
    onSelectSound(CUSTOM_VALUE);
  };

  const preview = () => {
    const el = audioRef.current;
    if (!el || !el.getAttribute("src")) return;
    el.loop = false;
    el.volume = volume;
    el.currentTime = 0;
    el.play().catch(() => {});
  };

  // ---- UI -------------------------------------------------------------------
  return (
    <div style={{ position: "fixed", top: 12, right: 16, zIndex: 1000 }}>
      <audio
        ref={audioRef}
        preload="auto"
        onEnded={() => { if (ringingRef.current) stopRinging(true); }}
      />
      {ringing && (
        <button
          onClick={() => stopRinging(true)}
          title="Click to silence"
          style={{
            marginRight: 8, padding: "6px 10px", borderRadius: 8, fontSize: 12, fontWeight: 700,
            border: "1px solid #f87171", color: "#fff", background: "#ef4444", cursor: "pointer",
            animation: "ringerPulse 0.8s ease-in-out infinite",
          }}
        >
          🔔 New order — silence
        </button>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        title="Order sound alerts"
        aria-label="Order sound alerts"
        style={{
          width: 34, height: 34, borderRadius: 8, display: "inline-flex", alignItems: "center",
          justifyContent: "center", cursor: "pointer",
          border: "1px solid var(--border-2, rgba(167,139,250,.18))",
          background: enabled ? "var(--primary, #a78bfa)" : "var(--bg-3, #13171f)",
          color: enabled ? "#0b0d10" : "var(--text-dim, #7a8799)",
        }}
      >
        {enabled ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute", top: 42, right: 0, width: 264, padding: 14, borderRadius: 12,
            border: "1px solid var(--border-2, rgba(167,139,250,.18))",
            background: "var(--bg-2, #0f1217)", color: "var(--text, #e8edf5)",
            boxShadow: "0 12px 40px rgba(0,0,0,.5)", fontSize: 13,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span style={{ fontWeight: 700 }}>Order alert</span>
            <button
              onClick={toggleEnabled}
              style={{
                padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: "pointer",
                border: "1px solid var(--border-2, rgba(167,139,250,.18))",
                background: enabled ? "var(--primary, #a78bfa)" : "transparent",
                color: enabled ? "#0b0d10" : "var(--text-dim, #7a8799)",
              }}
            >
              {enabled ? "ON" : "OFF"}
            </button>
          </div>

          <label style={{ display: "block", fontSize: 11, color: "var(--text-muted,#7a8799)", marginBottom: 4 }}>Sound</label>
          <select
            value={sound}
            onChange={(e) => onSelectSound(e.target.value)}
            style={{
              width: "100%", padding: "6px 8px", borderRadius: 8, marginBottom: 4,
              border: "1px solid var(--border-2, rgba(167,139,250,.18))",
              background: "var(--bg-3,#13171f)", color: "var(--text,#e8edf5)",
            }}
          >
            {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            <option value={CUSTOM_VALUE}>{customName ? `Custom — ${customName}` : "Custom file…"}</option>
          </select>

          <label
            style={{
              display: "inline-block", fontSize: 11, marginBottom: 12, cursor: "pointer",
              color: "var(--primary,#a78bfa)", textDecoration: "underline",
            }}
          >
            {customName ? "Replace custom file" : "Upload mp3 / song…"}
            <input
              type="file"
              accept="audio/*"
              style={{ display: "none" }}
              onChange={(e) => onUpload(e.target.files?.[0] ?? null)}
            />
          </label>

          <label style={{ display: "block", fontSize: 11, color: "var(--text-muted,#7a8799)", marginBottom: 4 }}>When an order arrives</label>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {([
              [true, "Repeat until I move"],
              [false, "Play once"],
            ] as const).map(([val, lbl]) => (
              <button
                key={String(val)}
                onClick={() => onSelectRepeat(val)}
                style={{
                  flex: 1, padding: "6px 4px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer",
                  border: "1px solid var(--border-2, rgba(167,139,250,.18))",
                  background: repeat === val ? "var(--primary, #a78bfa)" : "var(--bg-3,#13171f)",
                  color: repeat === val ? "#0b0d10" : "var(--text-dim, #7a8799)",
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <label style={{ display: "block", fontSize: 11, color: "var(--text-muted,#7a8799)", marginBottom: 4 }}>
            Volume — {Math.round(volume * 100)}%
          </label>
          <input
            type="range" min={0} max={1} step={0.01} value={volume}
            onChange={(e) => onVolume(parseFloat(e.target.value))}
            style={{ width: "100%", marginBottom: 12, accentColor: "var(--primary,#a78bfa)" }}
          />

          <button
            onClick={preview}
            style={{
              width: "100%", padding: "7px 0", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer",
              border: "1px solid var(--border-2, rgba(167,139,250,.18))",
              background: "var(--bg-3,#13171f)", color: "var(--text,#e8edf5)",
            }}
          >
            Test sound
          </button>
        </div>
      )}

      <style>{`@keyframes ringerPulse { 0%,100% { opacity: 1 } 50% { opacity: .55 } }`}</style>
    </div>
  );
}
