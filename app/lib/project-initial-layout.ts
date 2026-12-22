/** New blank/sample canvases opt in; imports, forks and existing saves opt out. */
export function initialAutoLayoutForNewProject(): boolean {
  return true;
}

export function disableInitialAutoLayout<T extends object>(
  project: T,
): T & {
  initialAutoLayoutPending: false;
} {
  return { ...project, initialAutoLayoutPending: false };
}
