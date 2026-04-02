import { NextResponse } from "next/server";

// ── Storage backend ──
// Uses Vercel KV in production. Falls back to in-memory Map for local dev.
const localStore = new Map();
const useKV = !!process.env.KV_REST_API_URL;

async function getKV() {
  const { kv } = await import("@vercel/kv");
  return kv;
}

function checkAuth(req) {
  const secret = process.env.APP_SECRET;
  if (!secret) return true;
  return req.headers.get("x-app-secret") === secret;
}

// GET /api/storage?key=...
export async function GET(req) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const key = req.nextUrl.searchParams.get("key");
  if (!key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

  try {
    let value;
    if (useKV) {
      const kv = await getKV();
      value = await kv.get(key);
    } else {
      value = localStore.get(key) ?? null;
    }
    return NextResponse.json({ value });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PUT /api/storage  { key, value }
export async function PUT(req) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { key, value } = await req.json();
    if (!key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

    if (useKV) {
      const kv = await getKV();
      await kv.set(key, value);
    } else {
      localStore.set(key, value);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE /api/storage?key=...
export async function DELETE(req) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const key = req.nextUrl.searchParams.get("key");
  if (!key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

  try {
    if (useKV) {
      const kv = await getKV();
      await kv.del(key);
    } else {
      localStore.delete(key);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
