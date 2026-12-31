/** The element names the renderer can actually draw, shared with the editor. */
export const ELEMENTS = ["card", "stack", "coin", "wallet", "bar", "divider", "counter", "pill", "arrow", "sparkle"] as const;
export type ElementName = (typeof ELEMENTS)[number];
