import { speechmatics } from "./speechmatics";
import type { SpeechProvider } from "./types";

const providers: Record<string, SpeechProvider> = { speechmatics };

export function getSpeechProvider(name = process.env.SPEECH_PROVIDER ?? "speechmatics") {
  const provider = providers[name];
  if (!provider) throw new Error(`Unknown SPEECH_PROVIDER: ${name}`);
  return provider;
}
