// AI client with automatic fallback.
// Tries ILMU first; if ILMU is not configured or fails (for example when the
// account is out of tokens), it retries the same request on Google Gemini.
// Both providers speak the OpenAI-compatible /chat/completions format.

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
};

export class AiConfigError extends Error {}
export class AiRequestError extends Error {}

type Provider = {
  name: "ilmu" | "gemini";
  baseUrl: string;
  apiKey: string;
  textModel: string;
  visionModel: string;
};

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

const ILMU_TEXT_MODEL = process.env.ILMU_MODEL ?? "ilmu-glm-5.3-flash";

function getProviders(): Provider[] {
  const list: Provider[] = [];

  const ilmuBase = process.env.ILMU_BASE_URL;
  const ilmuKey = process.env.ILMU_API_KEY;
  if (ilmuBase && ilmuKey) {
    list.push({
      name: "ilmu",
      baseUrl: ilmuBase,
      apiKey: ilmuKey,
      textModel: ILMU_TEXT_MODEL,
      visionModel: process.env.ILMU_VISION_MODEL ?? "ilmu-vision-v1.3",
    });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    const geminiModel = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
    list.push({
      name: "gemini",
      baseUrl: GEMINI_BASE_URL,
      apiKey: geminiKey,
      textModel: geminiModel,
      visionModel: process.env.GEMINI_VISION_MODEL ?? geminiModel,
    });
  }

  return list;
}

async function callProvider(
  provider: Provider,
  messages: ChatMessage[],
  opts: { temperature?: number; vision?: boolean; timeoutMs: number },
): Promise<string> {
  const model = opts.vision ? provider.visionModel : provider.textModel;

  let res: Response;
  try {
    res = await fetch(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        ...(opts.temperature !== undefined && { temperature: opts.temperature }),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
  } catch (e) {
    throw new AiRequestError(
      `Network error or timeout calling ${provider.name}: ${String(e).slice(0, 200)}`,
    );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AiRequestError(
      `${provider.name} returned ${res.status}: ${body.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AiRequestError(`${provider.name} returned no message content`);
  }
  return content;
}

/**
 * Send a chat request. Tries each configured provider in order (ILMU, then
 * Gemini) and returns the first successful answer.
 */
export async function chat(
  messages: ChatMessage[],
  opts: { temperature?: number; vision?: boolean } = {},
): Promise<string> {
  const providers = getProviders();
  if (providers.length === 0) {
    throw new AiConfigError(
      "No AI provider configured: set ILMU_BASE_URL and ILMU_API_KEY, and/or GEMINI_API_KEY",
    );
  }

  const errors: string[] = [];
  for (let i = 0; i < providers.length; i++) {
    const provider = providers[i];
    const isLast = i === providers.length - 1;
    try {
      // keep the total under the routes' 25s budget when a fallback exists
      const timeoutMs = providers.length > 1 ? 12_000 : 24_000;
      return await callProvider(provider, messages, { ...opts, timeoutMs });
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 200);
      errors.push(msg);
      console.warn(
        `[ai] ${provider.name} failed${isLast ? "" : ", trying the next provider"}: ${msg}`,
      );
    }
  }

  throw new AiRequestError(`All AI providers failed: ${errors.join(" | ")}`);
}

/** Ask for JSON and parse it; strips markdown fences and surrounding text. */
export async function chatJson<T>(messages: ChatMessage[]): Promise<T> {
  const raw = await chat(messages, { temperature: 0.2 });
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) text = text.slice(start, end + 1);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiRequestError(`Could not parse JSON from the AI: ${raw.slice(0, 300)}`);
  }
}

export const aiModelName = ILMU_TEXT_MODEL;
