type DialogEntry = { id: symbol; close: () => void };

const dialogStack: DialogEntry[] = [];
let previousOverflow = "";
let rootWasInert = false;

/** Shared modal stack for portals, mobile sheets and nested dialogs. */
export function registerDialog(close: () => void): symbol {
  const id = Symbol("dialog");
  if (dialogStack.length === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const root = document.getElementById("root");
    if (root) {
      rootWasInert = root.inert;
      root.inert = true;
    }
  }
  dialogStack.push({ id, close });
  return id;
}

export function unregisterDialog(id: symbol): void {
  const index = dialogStack.findIndex((entry) => entry.id === id);
  if (index >= 0) dialogStack.splice(index, 1);
  if (dialogStack.length === 0) {
    document.body.style.overflow = previousOverflow;
    const root = document.getElementById("root");
    if (root) root.inert = rootWasInert;
  }
}

export function isTopDialog(id: symbol): boolean {
  return dialogStack.at(-1)?.id === id;
}
