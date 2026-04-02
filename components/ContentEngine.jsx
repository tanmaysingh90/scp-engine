"use client";

import { useState, useEffect, useCallback, useRef } from "react";

// ══════════════════════════════════════════════════════════════
// CONSTANTS & PRESETS
// ══════════════════════════════════════════════════════════════

const PROVIDERS = {
  openai: {
    name: "OpenAI",
    envName: "OPENAI_API_KEY",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini", default: true },
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4.1-nano", label: "GPT-4.1 Nano (cheapest)" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
    ],
  },
  anthropic: {
    name: "Anthropic",
    envName: "ANTHROPIC_API_KEY",
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", default: true },
    ],
  },
};

const PILLARS = [
  { id: "story", name: "Personal Story & Wins", pct: 25, color: "#C27226" },
  { id: "technical", name: "Technical Deep Dives", pct: 20, color: "#3572A5" },
  { id: "qa", name: "Q&A / Engagement", pct: 15, color: "#3D8B67" },
  { id: "industry", name: "Industry Commentary", pct: 15, color: "#B44D4D" },
  { id: "resources", name: "Resource & Tool Sharing", pct: 15, color: "#7B5FB5" },
  { id: "mindset", name: "Motivational / Mindset", pct: 10, color: "#C46A3A" },
];

const CHANMEET_PRESET = {
  name: "Chanmeet Narang",
  handle: "@chanmeetnarang",
  industry: "Private Equity / Family Office / Venture Capital",
  bio: "Chief of Staff at Singh Capital Partners. Co-Founder of Tennis Social AI. Assistant Tennis Coach at NYU. Milken Institute Young Leaders Circle.",
  background: `Atlanta native, NYC-based. UGA Terry College of Business (BBA Risk Management, 2019). Also studied at LSE.

Career: UGA tennis team manager (3 SEC titles, 2 NCAA semifinal runs) → Senate intern (Sen. Perdue) → White House Advance Associate → B. Riley IB analyst → AllianceBernstein → AlphaSense → Singh Capital (associate → Chief of Staff).

Helped take NYU women's tennis to NCAA D-III Championship for first time in program history. Still plays USTA tournaments. Tennis pro at East Hampton Indoor Tennis.

Singh Capital portfolio: SpaceX, Groq, Impossible Foods, Major League Cricket, Carta, Autograph, ZeroEyes, 60+ companies. Co-founded Tennis Social AI.`,
  voiceNotes: `Casual, direct — like a text from a sharp friend. Uses sports metaphors naturally. Confident not arrogant. Self-deprecating ("I was folding towels for the team"). Names real companies and real experiences. Avoids: corporate jargon, motivational poster language, excessive emojis, committee-written copy.`,
  values: `Sikh — visible and proud (IG: @turbanationstation) but not the main content angle. Chardi Kala (eternal optimism) and Seva (selfless service) inform how he thinks. Reference only when natural — never force it.`,
  influencers: [
    { handle: "@gregisenberg", note: "Startup ideas, community building" },
    { handle: "@10kdiver", note: "Investment frameworks, clear thinking" },
    { handle: "@TrungTPhan", note: "Business storytelling, finance + culture" },
    { handle: "@ankurnagpal", note: "South Asian founder, scaling businesses" },
  ],
};

const TAB_GUIDES = {
  settings: "Choose your AI provider and model. API keys are configured as server environment variables — you never paste them here. For the pilot run, GPT-4o Mini gives the best cost-to-quality ratio. Switch to Anthropic if you want a different voice.",
  profile: "Set up the person you're creating content for. The more detail in Background, Voice Notes, and Values, the more authentic the AI output. Add X influencers whose style you want to channel — the AI will study their energy without copying them. Use the profile switcher at the top to manage multiple people.",
  ideas: "Generate 10 content ideas for the selected week. Add keywords to steer the AI toward specific topics (e.g. 'tennis, deal flow, Sikh heritage'). Tap any idea card to select it, then hit 'Draft Selected' to write the actual tweets. The AI automatically avoids repeating anything in your History.",
  drafts: "Generate and edit tweet copy for your selected ideas. Each tweet has a live character counter — red means over 280. For threads, each tweet is editable individually. 'Save to History' locks a piece into your library and tells the AI not to repeat it in future weeks. All unsaved work persists across tabs.",
  history: "Your saved content library, organized by week. Tap any item to expand the full draft. Export everything as a Word document (.docx), Markdown file, or copy to clipboard. All data is saved to the cloud tied to the active profile — it persists across sessions, devices, and weeks.",
};

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════

const uid = () => Math.random().toString(36).slice(2, 10);
const truncate = (s, n = 80) => (s.length > n ? s.slice(0, n) + "…" : s);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function useLocal(key, initial) {
  const [val, setVal] = useState(() => {
    if (typeof window === "undefined") return initial;
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; } catch { return initial; }
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }, [key, val]);
  return [val, setVal];
}

// ── Cloud Storage ──

function authHeaders() {
  const s = typeof window !== "undefined" ? process.env.NEXT_PUBLIC_APP_SECRET : null;
  return s ? { "x-app-secret": s } : {};
}

async function cloudGet(key) {
  try {
    const res = await fetch(`/api/storage?key=${encodeURIComponent(key)}`, { headers: authHeaders() });
    if (!res.ok) return null;
    const d = await res.json();
    return d.value;
  } catch { return null; }
}

async function cloudSet(key, value) {
  try {
    await fetch("/api/storage", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ key, value }),
    });
  } catch (e) { console.error("Cloud save failed:", e); }
}

// ── System Prompt ──

function buildSystemPrompt(profile, history, keywords) {
  const hist = history.length > 0
    ? `\n\nPREVIOUSLY CREATED CONTENT (NEVER repeat):\n${history.map((h, i) => `${i + 1}. [Wk${h.week}/${h.day}] [${h.pillar}] "${h.title}" — ${h.preview}`).join("\n")}`
    : "";
  const kw = keywords?.trim() ? `\n\nKEYWORDS TO WEAVE IN NATURALLY: ${keywords}` : "";
  const inf = (profile.influencers || []).length > 0
    ? `\n\nINSPIRATION ACCOUNTS (channel their energy, don't copy):\n${profile.influencers.map((i) => `- ${i.handle}${i.note ? ` — ${i.note}` : ""}`).join("\n")}`
    : "";

  return `You are a social media ghostwriter for Twitter/X. Content must sound like a casual text message — personal, punchy, never generic marketing copy.

PERSON: ${profile.name} ${profile.handle ? `(${profile.handle})` : ""}
Industry: ${profile.industry}
Bio: ${profile.bio}
Background: ${profile.background}
Voice: ${profile.voiceNotes}
Values: ${profile.values}

PILLARS: ${PILLARS.map((p) => `${p.name} (${p.pct}%)`).join(", ")}
SCHEDULE: Mon=Story, Tue=Technical, Wed=Industry, Thu=Resources, Fri=Q&A, Sat=Mindset, Sun=Flex

RULES: First person as this person. Casual, specific, real details. Max 1-2 emojis. Standalone <280 chars. Threads 4-8 tweets, each <280. Never corporate. Never repeat past content.${kw}${inf}${hist}`;
}

// ── Export ──

function buildMarkdown(items, name) {
  const byWeek = {};
  items.forEach((h) => { const w = h.week || "?"; if (!byWeek[w]) byWeek[w] = []; byWeek[w].push(h); });
  let md = `# Content Plan — ${name}\n_Generated ${new Date().toLocaleDateString()}_\n\n`;
  for (const [wk, list] of Object.entries(byWeek).sort(([a], [b]) => +a - +b)) {
    md += `## Week ${wk}\n\n`;
    for (const h of list) { md += `### [${h.pillar.toUpperCase()}] ${h.title}\n**${h.day} · ${h.type}**\n\n${h.fullDraft}\n\n---\n\n`; }
  }
  return md;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function downloadMd(items, name) {
  const md = buildMarkdown(items, name);
  downloadBlob(new Blob([md], { type: "text/markdown" }), `content-plan-${slugify(name)}.md`);
}

async function downloadDocx(items, name) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, BorderStyle } = await import("docx");
  const ch = [];
  ch.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 100 }, children: [new TextRun({ text: `Content Plan — ${name}`, bold: true, font: "Arial", size: 36 })] }));
  ch.push(new Paragraph({ spacing: { after: 300 }, children: [new TextRun({ text: `Generated ${new Date().toLocaleDateString()} · Singh Capital Partners`, font: "Arial", size: 20, color: "888888" })] }));
  const byWeek = {};
  items.forEach((h) => { const w = h.week || "?"; if (!byWeek[w]) byWeek[w] = []; byWeek[w].push(h); });
  for (const [wk, list] of Object.entries(byWeek).sort(([a], [b]) => +a - +b)) {
    ch.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 300, after: 150 }, children: [new TextRun({ text: `Week ${wk}`, bold: true, font: "Arial", size: 28 })] }));
    for (const h of list) {
      ch.push(new Paragraph({ spacing: { before: 200, after: 60 }, children: [
        new TextRun({ text: `[${h.pillar.toUpperCase()}] `, bold: true, font: "Arial", size: 22, color: "555555" }),
        new TextRun({ text: h.title, bold: true, font: "Arial", size: 22 }),
        new TextRun({ text: `  —  ${h.day} · ${h.type}`, font: "Arial", size: 20, color: "888888" }),
      ] }));
      for (const line of h.fullDraft.split("\n")) {
        if (line.trim() === "---") ch.push(new Paragraph({ spacing: { before: 60, after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC", space: 1 } }, children: [] }));
        else ch.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: line, font: "Arial", size: 20 })] }));
      }
      ch.push(new Paragraph({ children: [] }));
    }
  }
  const doc = new Document({ styles: { default: { document: { run: { font: "Arial", size: 20 } } } }, sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, children: ch }] });
  downloadBlob(await Packer.toBlob(doc), `content-plan-${slugify(name)}.docx`);
}

async function copyAll(items, name) {
  try { await navigator.clipboard.writeText(buildMarkdown(items, name)); return true; } catch { return false; }
}

// ══════════════════════════════════════════════════════════════
// SUB-COMPONENTS
// ══════════════════════════════════════════════════════════════

function TabGuide({ text }) {
  return <div style={{ fontFamily: "var(--f-body)", fontSize: 13, lineHeight: 1.65, color: "var(--c-sec)", padding: "12px 16px", background: "var(--c-navy-tint)", borderRadius: 10, borderLeft: "3px solid var(--c-blue)", marginBottom: 18 }}>{text}</div>;
}

function SettingsPanel({ provider, setProvider, model, setModel }) {
  const models = PROVIDERS[provider].models;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <TabGuide text={TAB_GUIDES.settings} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={lbl}>Provider</span>
          <select value={provider} onChange={(e) => { const p = e.target.value; setProvider(p); const m = PROVIDERS[p].models; setModel(m.find((x) => x.default)?.id || m[0].id); }} style={{ ...inp, width: 160 }}>
            {Object.entries(PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={lbl}>Model</span>
          <select value={model} onChange={(e) => setModel(e.target.value)} style={{ ...inp, width: 240 }}>
            {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
      </div>
      <div style={{ fontSize: 12, color: "var(--c-dim)", padding: "10px 14px", background: "var(--c-navy-tint)", borderRadius: 8 }}>
        <strong>Required env var:</strong> <code style={{ background: "#0001", padding: "1px 5px", borderRadius: 4 }}>{PROVIDERS[provider].envName}</code>
      </div>
    </div>
  );
}

function ProfileForm({ profile, setProfile, profiles, activeSlug, onSave, onSwitch, onLoadPreset }) {
  const [newInfluencer, setNewInfluencer] = useState({ handle: "", note: "" });
  const influencers = profile.influencers || [];

  const addInfluencer = () => {
    if (!newInfluencer.handle.trim()) return;
    const handle = newInfluencer.handle.startsWith("@") ? newInfluencer.handle : `@${newInfluencer.handle}`;
    setProfile((p) => ({ ...p, influencers: [...(p.influencers || []), { handle, note: newInfluencer.note }] }));
    setNewInfluencer({ handle: "", note: "" });
  };

  const removeInfluencer = (idx) => {
    setProfile((p) => ({ ...p, influencers: (p.influencers || []).filter((_, i) => i !== idx) }));
  };

  const fields = [
    { key: "name", label: "Full Name", ph: "e.g. Chanmeet Narang" },
    { key: "handle", label: "X Handle", ph: "@chanmeetnarang" },
    { key: "industry", label: "Industry", ph: "Private Equity / VC" },
    { key: "bio", label: "Short Bio", ph: "Current role, titles, affiliations...", ml: true },
    { key: "background", label: "Background & Career", ph: "Education, career path, milestones, specific details...", ml: true, rows: 6 },
    { key: "voiceNotes", label: "Voice & Tone Notes", ph: "How they talk, what to avoid, metaphors they use...", ml: true, rows: 4 },
    { key: "values", label: "Values / Identity", ph: "Cultural, philosophical — and how prominently to feature...", ml: true, rows: 3 },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <TabGuide text={TAB_GUIDES.profile} />

      {/* Profile switcher */}
      {profiles.length > 0 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={lbl}>Active Profile</span>
          <select value={activeSlug} onChange={(e) => onSwitch(e.target.value)} style={{ ...inp, width: 220 }}>
            {profiles.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      )}

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button onClick={onLoadPreset} style={btnGhost}>Load Chanmeet Preset</button>
        <span style={{ fontSize: 12, color: "var(--c-dim)" }}>or fill in manually for a new person</span>
      </div>

      {fields.map((f) => (
        <label key={f.key} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={lbl}>{f.label}</span>
          {f.ml ? (
            <textarea rows={f.rows || 3} value={profile[f.key] || ""} onChange={(e) => setProfile((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={f.ph} style={inp} />
          ) : (
            <input value={profile[f.key] || ""} onChange={(e) => setProfile((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={f.ph} style={inp} />
          )}
        </label>
      ))}

      {/* Influencers */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={lbl}>X Influencers for Inspiration</span>
        {influencers.map((inf, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontFamily: "var(--f-mono)", fontSize: 13, color: "var(--c-blue)", fontWeight: 600, minWidth: 130 }}>{inf.handle}</span>
            <span style={{ fontSize: 12, color: "var(--c-sec)", flex: 1 }}>{inf.note}</span>
            <button onClick={() => removeInfluencer(i)} style={{ ...btnGhost, padding: "2px 8px", fontSize: 11, color: "#B44D4D", borderColor: "#B44D4D44" }}>×</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input value={newInfluencer.handle} onChange={(e) => setNewInfluencer((n) => ({ ...n, handle: e.target.value }))} placeholder="@handle" style={{ ...inp, width: 130, flex: "none" }} onKeyDown={(e) => e.key === "Enter" && addInfluencer()} />
          <input value={newInfluencer.note} onChange={(e) => setNewInfluencer((n) => ({ ...n, note: e.target.value }))} placeholder="What they're known for..." style={{ ...inp, flex: 1, minWidth: 150 }} onKeyDown={(e) => e.key === "Enter" && addInfluencer()} />
          <button onClick={addInfluencer} style={{ ...btnFill, padding: "8px 14px" }}>Add</button>
        </div>
      </div>

      <button onClick={onSave} style={btnFill}>Save Profile to Cloud</button>
    </div>
  );
}

function IdeaGenerator({ profile, history, ideas, setIdeas, keywords, setKeywords, weekNum, setWeekNum, onDraftSelected, callAI }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generate = async () => {
    setLoading(true); setError("");
    try {
      const sys = buildSystemPrompt(profile, history, keywords);
      const prompt = `Generate content ideas for WEEK ${weekNum} of a 30-day social media plan.

Return EXACTLY a JSON array of 10 objects. Each must have:
- "day": "Monday"|"Tuesday"|"Wednesday"|"Thursday"|"Friday"|"Saturday"|"Sunday"|"Bonus"
- "pillar": one of: "story","technical","qa","industry","resources","mindset"
- "type": "standalone" or "thread"
- "title": catchy 5-8 word title
- "angle": 1-2 sentence description of the specific angle/hook
- "hook": the opening line of the tweet (under 200 chars)

7 daily ideas (Mon=story, Tue=technical, Wed=industry, Thu=resources, Fri=qa, Sat=mindset, Sun=flex) + 3 bonus standalones.

Return ONLY valid JSON. No markdown fences, no preamble.`;
      const raw = await callAI(sys, prompt);
      const match = raw.replace(/```json|```/g, "").trim().match(/\[[\s\S]*\]/);
      if (!match) throw new Error("No JSON array in response");
      const parsed = JSON.parse(match[0]);
      if (!Array.isArray(parsed)) throw new Error("Response is not an array");
      setIdeas(parsed.map((idea) => ({ ...idea, id: uid(), selected: false })));
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const toggle = (id) => setIdeas((prev) => prev.map((i) => i.id === id ? { ...i, selected: !i.selected } : i));
  const sel = ideas.filter((i) => i.selected).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <TabGuide text={TAB_GUIDES.ideas} />

      {/* Keywords */}
      <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <span style={lbl}>Keywords / Themes (comma-separated)</span>
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="e.g. tennis, deal flow, South Asian leadership, family office culture" style={inp} />
      </label>

      {/* Controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={lbl}>Week</span>
          <select value={weekNum} onChange={(e) => setWeekNum(+e.target.value)} style={{ ...inp, width: 72 }}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>#{n}</option>)}
          </select>
        </label>
        <button onClick={generate} disabled={loading || !profile.name} style={{ ...btnFill, opacity: loading ? 0.5 : 1 }}>
          {loading ? "Generating…" : "Generate Ideas"}
        </button>
        {sel > 0 && <button onClick={() => onDraftSelected(weekNum)} style={btnBlue}>Draft Selected ({sel})</button>}
      </div>
      {error && <div style={errBox}>{error}</div>}

      {/* Idea cards */}
      {ideas.map((idea) => {
        const p = PILLARS.find((x) => x.id === idea.pillar);
        return (
          <div key={idea.id} onClick={() => toggle(idea.id)} style={{ padding: "12px 14px", borderRadius: 10, background: idea.selected ? "var(--c-blue-tint)" : "var(--c-card)", border: idea.selected ? "2px solid var(--c-blue)" : "1.5px solid var(--c-border)", cursor: "pointer", transition: "all 0.12s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5, flexWrap: "wrap" }}>
              <span style={{ ...badge, background: p?.color || "#888" }}>{idea.pillar}</span>
              <span style={{ ...badge, background: "transparent", color: "var(--c-dim)", border: "1px solid var(--c-border)" }}>{idea.day} · {idea.type}</span>
              {idea.selected && <span style={{ fontSize: 11, color: "var(--c-blue)", fontWeight: 700 }}>✓ Selected</span>}
            </div>
            <div style={{ fontFamily: "var(--f-head)", fontSize: 14, fontWeight: 700, color: "var(--c-text)" }}>{idea.title}</div>
            <div style={{ fontFamily: "var(--f-body)", fontSize: 13, color: "var(--c-sec)", lineHeight: 1.5, marginTop: 2 }}>{idea.angle}</div>
            {idea.hook && <div style={{ fontSize: 12, color: "var(--c-dim)", marginTop: 5, fontStyle: "italic" }}>"{idea.hook}"</div>}
          </div>
        );
      })}
    </div>
  );
}

// ── Tweet Editor (per-tweet editing with char count) ──

function TweetEditor({ value, onChange }) {
  const isThread = value.includes("\n---\n") || value.includes("\n---");
  const tweets = isThread ? value.split(/\n-{3,}\n?/).map((t) => t.trim()) : [value];

  const updateTweet = (idx, text) => {
    const next = [...tweets];
    next[idx] = text;
    onChange(next.join("\n---\n"));
  };
  const addTweet = () => onChange(value + "\n---\n");
  const removeTweet = (idx) => {
    if (tweets.length <= 1) return;
    onChange(tweets.filter((_, i) => i !== idx).join("\n---\n"));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {tweets.map((tweet, i) => {
        const len = tweet.length;
        const over = len > 280;
        return (
          <div key={i} style={{ position: "relative" }}>
            {isThread && <div style={{ fontSize: 10, fontWeight: 700, color: "var(--c-dim)", fontFamily: "var(--f-head)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 3 }}>Tweet {i + 1}{tweets.length > 1 && <button onClick={() => removeTweet(i)} style={{ background: "none", border: "none", color: "#B44D4D", cursor: "pointer", fontSize: 11, marginLeft: 8 }}>remove</button>}</div>}
            <textarea
              value={tweet}
              onChange={(e) => updateTweet(i, e.target.value)}
              rows={Math.max(2, Math.ceil(tweet.length / 60))}
              style={{ ...inp, fontFamily: "var(--f-mono)", fontSize: 13, lineHeight: 1.6, borderColor: over ? "#B44D4D" : "var(--c-border)" }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 2 }}>
              <span style={{ fontSize: 11, fontFamily: "var(--f-mono)", fontWeight: 600, color: over ? "#B44D4D" : len > 250 ? "#C27226" : "var(--c-dim)" }}>
                {len}/280
              </span>
            </div>
          </div>
        );
      })}
      {isThread && <button onClick={addTweet} style={{ ...btnGhost, fontSize: 11, padding: "4px 12px", alignSelf: "flex-start" }}>+ Add Tweet</button>}
    </div>
  );
}

function DraftBuilder({ profile, history, selectedIdeas, weekNum, drafts, setDrafts, onSaveDraft, callAI }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState("");

  const gen = async (idea) => {
    setLoadingId(idea.id); setError("");
    try {
      const sys = buildSystemPrompt(profile, history, "");
      const prompt = idea.type === "thread"
        ? `Write a Twitter/X thread. 4-8 tweets, each under 280 chars, separated by "---" on its own line. Personal, specific, casual. No numbering.\n\nTopic: ${idea.title}\nAngle: ${idea.angle}\nHook: ${idea.hook}\n\nOnly the thread content.`
        : `Write a standalone tweet (under 280 chars). Personal, punchy, casual.\n\nTopic: ${idea.title}\nAngle: ${idea.angle}\nHook: ${idea.hook}\n\nOnly the tweet text.`;
      const raw = await callAI(sys, prompt);
      setDrafts((prev) => ({ ...prev, [idea.id]: raw.trim() }));
    } catch (e) { setError(e.message); }
    setLoadingId(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <TabGuide text={TAB_GUIDES.drafts} />
      <div style={{ fontSize: 13, color: "var(--c-dim)" }}>Saving as <strong style={{ color: "var(--c-text)" }}>Week {weekNum}</strong></div>
      {error && <div style={errBox}>{error}</div>}

      {selectedIdeas.map((idea) => {
        const p = PILLARS.find((x) => x.id === idea.pillar);
        const draft = drafts[idea.id];
        return (
          <div key={idea.id} style={{ background: "var(--c-card)", border: "1.5px solid var(--c-border)", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 12, flexWrap: "wrap" }}>
              <span style={{ ...badge, background: p?.color || "#888" }}>{idea.pillar}</span>
              <span style={{ fontFamily: "var(--f-head)", fontSize: 14, fontWeight: 700, color: "var(--c-text)" }}>{idea.title}</span>
              <span style={{ fontSize: 11, color: "var(--c-dim)" }}>{idea.day} · {idea.type}</span>
            </div>

            {!draft && loadingId !== idea.id && <button onClick={() => gen(idea)} style={btnFill}>Generate Draft</button>}
            {loadingId === idea.id && <div style={{ fontSize: 13, color: "var(--c-dim)", padding: "8px 0" }}>Writing…</div>}
            {draft && (
              <>
                <TweetEditor value={draft} onChange={(val) => setDrafts((d) => ({ ...d, [idea.id]: val }))} />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                  <button onClick={() => gen(idea)} style={btnGhost}>Regenerate</button>
                  <button onClick={() => onSaveDraft(idea, draft, weekNum)} style={btnFill}>Save to History</button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function HistoryView({ history, profileName, onRemove, onClear }) {
  const [open, setOpen] = useState(null);
  const [exporting, setExporting] = useState(false);

  if (!history.length) return (
    <div><TabGuide text={TAB_GUIDES.history} /><p style={{ fontSize: 14, color: "var(--c-dim)" }}>No content saved yet. Generate and save drafts to build your library.</p></div>
  );

  const byWeek = {};
  history.forEach((h) => { const w = h.week || "?"; if (!byWeek[w]) byWeek[w] = []; byWeek[w].push(h); });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <TabGuide text={TAB_GUIDES.history} />

      {/* Controls bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <span style={{ fontSize: 13, color: "var(--c-sec)" }}>{history.length} pieces saved</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button onClick={() => downloadMd(history, profileName)} style={{ ...btnGhost, fontSize: 11, padding: "5px 12px" }}>↓ Markdown</button>
          <button onClick={async () => { setExporting(true); await downloadDocx(history, profileName).catch(() => {}); setExporting(false); }} disabled={exporting} style={{ ...btnGhost, fontSize: 11, padding: "5px 12px" }}>{exporting ? "Building…" : "↓ Word Doc"}</button>
          <button onClick={() => copyAll(history, profileName)} style={{ ...btnGhost, fontSize: 11, padding: "5px 12px" }}>Copy All</button>
          <button onClick={onClear} style={{ ...btnGhost, fontSize: 11, padding: "5px 12px", color: "#B44D4D", borderColor: "#B44D4D44" }}>Clear All</button>
        </div>
      </div>

      {/* Content by week */}
      {Object.entries(byWeek).sort(([a], [b]) => +a - +b).map(([week, items]) => (
        <div key={week}>
          <div style={{ fontFamily: "var(--f-head)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--c-dim)", marginBottom: 8 }}>Week {week}</div>
          {items.map((h) => {
            const p = PILLARS.find((x) => x.id === h.pillar);
            const isOpen = open === h.id;
            return (
              <div key={h.id} style={{ background: "var(--c-card)", border: "1.5px solid var(--c-border)", borderRadius: 10, marginBottom: 6, overflow: "hidden" }}>
                <div onClick={() => setOpen(isOpen ? null : h.id)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", cursor: "pointer", flexWrap: "wrap" }}>
                  <span style={{ ...badge, background: p?.color || "#888", fontSize: 9 }}>{h.pillar}</span>
                  <span style={{ fontFamily: "var(--f-head)", fontSize: 13, fontWeight: 600, color: "var(--c-text)", flex: 1, minWidth: 0 }}>{h.title}</span>
                  <span style={{ fontSize: 11, color: "var(--c-dim)", flexShrink: 0 }}>{h.day} · {h.type}</span>
                  <span style={{ fontSize: 12, color: "var(--c-dim)", transform: isOpen ? "rotate(180deg)" : "none", transition: "0.15s" }}>▾</span>
                </div>
                {isOpen && (
                  <div style={{ borderTop: "1px solid var(--c-border)", padding: 14 }}>
                    <pre style={draftPre}>{h.fullDraft}</pre>
                    <button onClick={() => onRemove(h.id)} style={{ ...btnGhost, fontSize: 11, padding: "4px 12px", marginTop: 10, color: "#B44D4D", borderColor: "#B44D4D44" }}>Remove</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// STYLES
// ══════════════════════════════════════════════════════════════

const lbl = { fontFamily: "var(--f-head)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "var(--c-sec)" };
const inp = { fontFamily: "var(--f-body)", fontSize: 14, padding: "9px 12px", borderRadius: 8, border: "1.5px solid var(--c-border)", background: "var(--c-inp)", color: "var(--c-text)", outline: "none", resize: "vertical", width: "100%", boxSizing: "border-box" };
const btnBase = { fontFamily: "var(--f-head)", fontSize: 13, fontWeight: 700, padding: "9px 18px", borderRadius: 8, border: "none", cursor: "pointer", width: "fit-content", transition: "opacity 0.12s" };
const btnFill = { ...btnBase, background: "var(--c-navy)", color: "#fff" };
const btnBlue = { ...btnBase, background: "var(--c-blue)", color: "#fff" };
const btnGhost = { ...btnBase, background: "transparent", border: "1.5px solid var(--c-border)", color: "var(--c-text)" };
const badge = { fontSize: 10, fontWeight: 700, fontFamily: "var(--f-head)", textTransform: "uppercase", letterSpacing: "0.08em", padding: "2px 8px", borderRadius: 4, color: "#fff", flexShrink: 0 };
const draftPre = { fontFamily: "var(--f-mono)", fontSize: 13, lineHeight: 1.75, color: "var(--c-text)", background: "var(--c-inp)", padding: 14, borderRadius: 8, whiteSpace: "pre-wrap", border: "1px solid var(--c-border)", margin: 0, overflowX: "auto" };
const errBox = { fontSize: 13, color: "#B44D4D", fontFamily: "var(--f-body)", padding: "8px 12px", background: "#B44D4D11", borderRadius: 8 };

// ══════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════

const TABS = [
  { id: "settings", label: "Settings" },
  { id: "profile", label: "Profile" },
  { id: "ideas", label: "Ideas" },
  { id: "drafts", label: "Drafts" },
  { id: "history", label: "History" },
];

export default function ContentEngine() {
  // ── UI state (localStorage) ──
  const [provider, setProvider] = useLocal("scp-provider", "openai");
  const [model, setModel] = useLocal("scp-model", "gpt-4o-mini");
  const [activeSlug, setActiveSlug] = useLocal("scp-slug", "");
  const [tab, setTab] = useState("settings");

  // ── Cloud-synced state ──
  const [profiles, setProfiles] = useState([]);
  const [profile, setProfile] = useState({ name: "", handle: "", bio: "", background: "", voiceNotes: "", industry: "", values: "", influencers: [] });
  const [history, setHistory] = useState([]);
  const [ideas, setIdeas] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [keywords, setKeywords] = useState("");
  const [weekNum, setWeekNum] = useState(1);

  // ── Misc ──
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2500); };

  // ── Load on mount ──
  useEffect(() => {
    (async () => {
      const list = (await cloudGet("scp-profiles")) || [];
      setProfiles(list);
      const slug = localStorage.getItem("scp-slug") ? JSON.parse(localStorage.getItem("scp-slug")) : "";
      if (slug && list.includes(slug)) {
        await loadProfile(slug);
      }
      setLoaded(true);
    })();
  }, []); // eslint-disable-line

  const loadProfile = async (slug) => {
    const [p, h, i, d, k] = await Promise.all([
      cloudGet(`profile:${slug}`),
      cloudGet(`history:${slug}`),
      cloudGet(`ideas:${slug}`),
      cloudGet(`drafts:${slug}`),
      cloudGet(`keywords:${slug}`),
    ]);
    if (p) setProfile(p);
    setHistory(h || []);
    setIdeas(i || []);
    setDrafts(d || {});
    setKeywords(k || "");
    setActiveSlug(slug);
  };

  const switchProfile = async (slug) => {
    await loadProfile(slug);
    flash(`Switched to ${slug}`);
  };

  // ── AI caller ──
  const callAI = useCallback(async (system, prompt) => {
    const headers = { "Content-Type": "application/json" };
    const secret = process.env.NEXT_PUBLIC_APP_SECRET;
    if (secret) headers["x-app-secret"] = secret;
    const res = await fetch("/api/generate", {
      method: "POST", headers,
      body: JSON.stringify({ provider, model, system, prompt }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data.output;
  }, [provider, model]);

  // ── Save profile ──
  const saveProfile = async () => {
    if (!profile.name) { flash("Name is required"); return; }
    setSaving(true);
    const slug = slugify(profile.name);
    await cloudSet(`profile:${slug}`, profile);
    const list = [...new Set([...(await cloudGet("scp-profiles") || []), slug])];
    await cloudSet("scp-profiles", list);
    setProfiles(list);
    setActiveSlug(slug);
    flash(`Profile saved: ${profile.name}`);
    setSaving(false);
  };

  const loadPreset = () => {
    setProfile(CHANMEET_PRESET);
    flash("Chanmeet preset loaded — hit Save to persist");
  };

  // ── Cloud sync helpers ──
  const saveIdeasToCloud = async (newIdeas) => {
    setIdeas(newIdeas);
    if (activeSlug) await cloudSet(`ideas:${activeSlug}`, newIdeas);
  };

  const saveDraftsToCloud = async (newDrafts) => {
    setDrafts(newDrafts);
    if (activeSlug) await cloudSet(`drafts:${activeSlug}`, newDrafts);
  };

  const saveKeywordsToCloud = async (kw) => {
    setKeywords(kw);
    if (activeSlug) await cloudSet(`keywords:${activeSlug}`, kw);
  };

  // ── Idea/Draft actions ──
  const handleDraftSelected = (wk) => {
    setWeekNum(wk);
    setTab("drafts");
    if (activeSlug) cloudSet(`ideas:${activeSlug}`, ideas); // persist selections
  };

  const handleSaveDraft = async (idea, text, wk) => {
    const entry = { id: uid(), pillar: idea.pillar, title: idea.title, day: idea.day, type: idea.type, preview: truncate(text, 100), fullDraft: text, week: wk, savedAt: new Date().toISOString() };
    const next = [...history, entry];
    setHistory(next);
    if (activeSlug) await cloudSet(`history:${activeSlug}`, next);
    flash(`Saved: "${idea.title}"`);
  };

  const removeDraft = async (id) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    if (activeSlug) await cloudSet(`history:${activeSlug}`, next);
    flash("Removed");
  };

  const clearHistory = async () => {
    if (!confirm("Clear all saved content for this profile? This cannot be undone.")) return;
    setHistory([]);
    if (activeSlug) await cloudSet(`history:${activeSlug}`, []);
    flash("History cleared");
  };

  const selectedIdeas = ideas.filter((i) => i.selected);

  if (!loaded) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "#F5F7FA" }}>
      <div style={{ fontFamily: "system-ui", color: "#94A3B8", fontSize: 14 }}>Loading…</div>
    </div>
  );

  return (
    <div style={{
      "--f-head": "'Instrument Sans', 'DM Sans', system-ui, sans-serif",
      "--f-body": "'Source Sans 3', 'Nunito Sans', system-ui, sans-serif",
      "--f-mono": "'JetBrains Mono', 'SF Mono', monospace",
      "--c-navy": "#1B2D4F",
      "--c-blue": "#4DB8D4",
      "--c-blue-tint": "rgba(77,184,212,0.08)",
      "--c-navy-tint": "rgba(27,45,79,0.04)",
      "--c-bg": "#F5F7FA",
      "--c-card": "#FFFFFF",
      "--c-inp": "#F0F2F5",
      "--c-text": "#1B2D4F",
      "--c-sec": "#5A6A80",
      "--c-dim": "#94A3B8",
      "--c-border": "#E2E8F0",
      minHeight: "100vh", background: "var(--c-bg)", fontFamily: "var(--f-body)",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* ── HEADER ── */}
      <div style={{ background: "var(--c-navy)", color: "#fff", padding: "16px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <img src="/logo.png" alt="Singh Capital Partners" style={{ height: 36, filter: "brightness(0) invert(1)", opacity: 0.95 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "var(--f-head)", fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>Content Engine</div>
            <div style={{ fontSize: 11, opacity: 0.55, fontFamily: "var(--f-head)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Made Exclusively for SCP</div>
          </div>
          <div style={{ textAlign: "right", fontSize: 11, opacity: 0.5 }}>
            {PROVIDERS[provider].name} · {PROVIDERS[provider].models.find((m) => m.id === model)?.label || model}
            {activeSlug && <div style={{ marginTop: 2 }}>Profile: {activeSlug}</div>}
          </div>
        </div>

        {/* ── TABS ── */}
        <div style={{ display: "flex", gap: 0, marginTop: 12, overflowX: "auto" }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              fontFamily: "var(--f-head)", fontSize: 12, fontWeight: tab === t.id ? 700 : 500,
              color: tab === t.id ? "#fff" : "rgba(255,255,255,0.45)",
              background: "none", border: "none",
              borderBottom: tab === t.id ? "2px solid var(--c-blue)" : "2px solid transparent",
              padding: "8px 16px", cursor: "pointer", whiteSpace: "nowrap", transition: "all 0.12s",
            }}>
              {t.label}
              {t.id === "history" && history.length > 0 && (
                <span style={{ marginLeft: 5, fontSize: 10, background: "var(--c-blue)", color: "#fff", borderRadius: 10, padding: "1px 6px", fontWeight: 700 }}>{history.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── TOAST ── */}
      {toast && (
        <div style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "var(--c-navy)", color: "#fff", fontFamily: "var(--f-head)", fontSize: 13, fontWeight: 600, padding: "10px 22px", borderRadius: 10, boxShadow: "0 4px 24px rgba(27,45,79,0.25)", zIndex: 100 }}>
          {toast}
        </div>
      )}

      {/* ── CONTENT ── */}
      <div style={{ padding: "22px 24px 60px", maxWidth: 760, margin: "0 auto" }}>
        {tab === "settings" && (
          <SettingsPanel provider={provider} setProvider={setProvider} model={model} setModel={setModel} />
        )}

        {tab === "profile" && (
          <ProfileForm
            profile={profile} setProfile={setProfile}
            profiles={profiles} activeSlug={activeSlug}
            onSave={saveProfile} onSwitch={switchProfile} onLoadPreset={loadPreset}
          />
        )}

        {tab === "ideas" && (
          !profile.name
            ? <div><TabGuide text={TAB_GUIDES.ideas} /><p style={{ fontSize: 14, color: "var(--c-dim)" }}>Set up and save a profile first.</p></div>
            : <IdeaGenerator
                profile={profile} history={history}
                ideas={ideas} setIdeas={(v) => { setIdeas(v); if (activeSlug) cloudSet(`ideas:${activeSlug}`, v); }}
                keywords={keywords} setKeywords={(v) => { setKeywords(v); if (activeSlug) cloudSet(`keywords:${activeSlug}`, v); }}
                weekNum={weekNum} setWeekNum={setWeekNum}
                onDraftSelected={handleDraftSelected} callAI={callAI}
              />
        )}

        {tab === "drafts" && (
          !selectedIdeas.length
            ? <div><TabGuide text={TAB_GUIDES.drafts} /><p style={{ fontSize: 14, color: "var(--c-dim)" }}>Select ideas from the Ideas tab first, then come here to draft them.</p></div>
            : <DraftBuilder
                profile={profile} history={history}
                selectedIdeas={selectedIdeas} weekNum={weekNum}
                drafts={drafts} setDrafts={(fn) => { setDrafts((prev) => { const next = typeof fn === "function" ? fn(prev) : fn; if (activeSlug) cloudSet(`drafts:${activeSlug}`, next); return next; }); }}
                onSaveDraft={handleSaveDraft} callAI={callAI}
              />
        )}

        {tab === "history" && (
          <HistoryView history={history} profileName={profile.name || "Export"} onRemove={removeDraft} onClear={clearHistory} />
        )}
      </div>

      {/* ── FOOTER ── */}
      <div style={{ textAlign: "center", padding: "20px 24px 30px", borderTop: "1px solid var(--c-border)" }}>
        <div style={{ fontSize: 11, color: "var(--c-dim)", fontFamily: "var(--f-head)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
          Made Exclusively for Singh Capital Partners
        </div>
      </div>
    </div>
  );
}
