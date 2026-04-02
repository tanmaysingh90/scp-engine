import { NextResponse } from "next/server";

const PROVIDERS = {
  openai: {
    envKey: "OPENAI_API_KEY",
    async call(apiKey, model, system, prompt) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          max_tokens: 4000,
          temperature: 0.8,
        }),
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error?.message || `OpenAI ${res.status}`);
      }

      const data = await res.json();
      return data.choices?.[0]?.message?.content || "No response";
    },
  },
  anthropic: {
    envKey: "ANTHROPIC_API_KEY",
    async call(apiKey, model, system, prompt) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 4000,
          system,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error?.message || `Anthropic ${res.status}`);
      }

      const data = await res.json();
      return data.content?.map((b) => b.text || "").join("\n") || "No response";
    },
  },
};

export async function POST(req) {
  try {
    // Auth gate: if APP_SECRET is set in env, require it in the request header.
    // This prevents random people from hitting your endpoint and burning credits.
    const appSecret = process.env.APP_SECRET;
    if (appSecret) {
      const provided = req.headers.get("x-app-secret");
      if (provided !== appSecret) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const { provider, model, system, prompt } = await req.json();

    if (!provider || !model || !system || !prompt) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const selectedProvider = PROVIDERS[provider];
    if (!selectedProvider) {
      return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
    }

    const apiKey = process.env[selectedProvider.envKey];
    if (!apiKey) {
      return NextResponse.json(
        { error: `Missing server environment variable: ${selectedProvider.envKey}` },
        { status: 500 }
      );
    }

    const output = await selectedProvider.call(apiKey, model, system, prompt);
    return NextResponse.json({ output });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || "Unknown server error" },
      { status: 500 }
    );
  }
}
