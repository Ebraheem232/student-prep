const MODEL = process.env.ILMU_MODEL ?? "ilmu-glm-5.3-flash";

const BASE_URL = process.env.ILMU_BASE_URL;
const API_KEY = process.env.ILMU_API_KEY;

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export class AiConfigError extends Error {}
export class AiRequestError extends Error {}

export async function chat(
  messages: ChatMessage[],
  opts: { temperature?: number } = {},
): Promise<string> {
  if (!BASE_URL || !API_KEY) {
    throw new AiConfigError(
      "ILMU_BASE_URL and ILMU_API_KEY must be set in the environment",
    );
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        ...(opts.temperature !== undefined && { temperature: opts.temperature }),
      }),
    });
  } catch (e) {
    throw new AiRequestError(`Network error calling ILMU API: ${String(e)}`);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AiRequestError(
      `ILMU API returned ${res.status}: ${body.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new AiRequestError("ILMU API returned no message content");
  return content;
}

/** Ask for JSON and parse it; retries once if the model wraps it in markdown fences. */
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
    throw new AiRequestError(`Could not parse JSON from ILMU API: ${raw.slice(0, 300)}`);
  }
}

export const aiModelName = MODEL;
