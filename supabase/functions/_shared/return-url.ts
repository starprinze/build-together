/** Keep payment callbacks on the configured site origin. */
export function safePaystackCallback(
  siteUrl: string | undefined,
  returnUrl: unknown,
): string | undefined {
  if (!siteUrl) return undefined;

  let site: URL;
  try {
    site = new URL(siteUrl);
  } catch {
    return undefined;
  }

  const fallback = new URL("/organizer/events", site).toString();
  if (typeof returnUrl !== "string") return fallback;

  try {
    const candidate = new URL(returnUrl);
    if (
      candidate.origin === site.origin &&
      candidate.protocol === site.protocol &&
      !candidate.username &&
      !candidate.password
    ) {
      return candidate.toString();
    }
  } catch {
    // Invalid or relative values use the fixed same-origin fallback.
  }

  return fallback;
}