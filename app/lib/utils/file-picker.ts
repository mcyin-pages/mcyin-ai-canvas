export function pickImageFiles(options?: {
  multiple?: boolean;
}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    if (options?.multiple) input.multiple = true;
    input.style.display = "none";
    input.setAttribute("data-testid", "image-upload-input");
    document.body.appendChild(input);
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () =>
      finish(Array.from(input.files ?? [])),
    );
    input.addEventListener("cancel", () => finish([]));
    input.click();
  });
}

export async function pickImageFile(): Promise<File | null> {
  const [file] = await pickImageFiles();
  return file ?? null;
}
