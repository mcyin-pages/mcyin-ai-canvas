/** Reads a complete UTF-8 file. Oversized input is rejected, never silently truncated. */
export async function readUtf8TextFile(
  file: Blob,
  maxBytes: number,
  label = "文本文件",
): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error(
      `${label}为 ${(file.size / 1024 / 1024).toFixed(1)} MB，超过 ${Math.floor(maxBytes / 1024 / 1024)} MB 上限；已停止读取，未静默截断。`,
    );
  }
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new Error(`${label}不是有效的 UTF-8 编码，请另存为 UTF-8 后重试。`);
  }
}
