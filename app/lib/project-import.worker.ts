import { parseProjectImportValue } from "./projects-schema";

self.onmessage = (event: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = event.data;
  try {
    const parsed: unknown = JSON.parse(text);
    const project = parseProjectImportValue(parsed);
    self.postMessage({ id, ok: true, project });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
