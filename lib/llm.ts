import { FatalError, RetryableError } from "workflow";

export type LlmResult = {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number | null;
};

type ChatResponse = {
  model: string;
  choices: { message: { content: string | null } }[];
  usage?: { prompt_tokens: number; completion_tokens: number; cost?: number };
};

export async function chatJson(input: {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<LlmResult> {
  let res: Response;
  try {
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "X-Title": "Meeting AI",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: input.schemaName, strict: true, schema: input.schema },
        },
        provider: { data_collection: "deny", require_parameters: true },
        usage: { include: true },
      }),
    });
  } catch (err) {
    throw new RetryableError(`OpenRouter network error: ${(err as Error).message}`);
  }

  if (res.status === 429 || res.status >= 500) {
    throw new RetryableError(`OpenRouter ${res.status}`, { retryAfter: "1m" });
  }
  if (!res.ok) throw new FatalError(`OpenRouter ${res.status}: ${await res.text()}`);

  const data = (await res.json()) as ChatResponse;
  const content = data.choices[0]?.message.content;
  if (!content) throw new RetryableError("OpenRouter returned an empty message");
  return {
    content,
    model: data.model,
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
    costUsd: data.usage?.cost ?? null,
  };
}
