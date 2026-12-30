/** Same trailing arrow character used on the Player Specials CTA. */
export const CTA_ARROW = "→";

export function labelHasCtaArrow(label: string): boolean {
  return label.trimEnd().endsWith(CTA_ARROW);
}

export function stripCtaArrow(label: string): string {
  return label.replace(/\s*→\s*$/u, "");
}
