const PALETTE = ['#ee8420', '#0f9d8a', '#d9822b', '#c2456b', '#3b82c4', '#8a63d2', '#4f9d4f', '#b8862c'];

/** Stable per-id colour so a project/workspace keeps the same dot everywhere. */
export const colorFor = (id: string): string => {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
};
