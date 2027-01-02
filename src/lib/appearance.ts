import { supabase } from "@/integrations/supabase/client";

/** Site appearance editable by the Super Admin. Stored as JSON in app_config (key below). */
export const APPEARANCE_KEY = "site_appearance";
const CACHE_KEY = "sportlified.appearance.v1";
const STYLE_ID = "site-appearance-style";
const FONT_LINK_ID = "site-appearance-fonts";

export type AppearanceSettings = {
  headingFont: string;
  bodyFont: string;
  headingWeight: 400 | 500 | 600 | 700 | 800;
  headingUppercase: boolean;
  headingItalic: boolean;
  primary: string; // #rrggbb
  background: string; // light-mode page background #rrggbb
  radius: number; // rem, 0 - 1.5
};

export const HEADING_FONTS = ["Saira", "Oswald", "Bebas Neue", "Teko", "Barlow Condensed", "Rajdhani", "Anton", "Montserrat", "Poppins", "Space Grotesk", "Playfair Display"] as const;
export const BODY_FONTS = ["Manrope", "Inter", "Poppins", "Roboto", "Open Sans", "Lato", "Nunito", "DM Sans", "Work Sans"] as const;
export const WEIGHTS = [400, 500, 600, 700, 800] as const;

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  headingFont: "Saira",
  bodyFont: "Manrope",
  headingWeight: 600,
  headingUppercase: false,
  headingItalic: false,
  primary: "#6d3df5",
  background: "#f7f7fc",
  radius: 0.7,
};

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Accepts anything (stored JSON, user input) and returns a fully valid settings object. */
export function sanitizeAppearance(input: unknown): AppearanceSettings {
  const d = DEFAULT_APPEARANCE;
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
    typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback;
  const w = Number(o.headingWeight);
  const r = Number(o.radius);
  return {
    headingFont: pick(o.headingFont, HEADING_FONTS, d.headingFont as (typeof HEADING_FONTS)[number]),
    bodyFont: pick(o.bodyFont, BODY_FONTS, d.bodyFont as (typeof BODY_FONTS)[number]),
    headingWeight: (WEIGHTS as readonly number[]).includes(w) ? (w as AppearanceSettings["headingWeight"]) : d.headingWeight,
    headingUppercase: typeof o.headingUppercase === "boolean" ? o.headingUppercase : d.headingUppercase,
    headingItalic: typeof o.headingItalic === "boolean" ? o.headingItalic : d.headingItalic,
    primary: typeof o.primary === "string" && HEX.test(o.primary) ? o.primary.toLowerCase() : d.primary,
    background: typeof o.background === "string" && HEX.test(o.background) ? o.background.toLowerCase() : d.background,
    radius: Number.isFinite(r) ? Math.min(1.5, Math.max(0, Math.round(r * 20) / 20)) : d.radius,
  };
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  const d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

const hsl = (h: number, s: number, l: number) => `${h} ${s}% ${Math.min(100, Math.max(0, l))}%`;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function relLuminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}

/** Generates the CSS that applies the settings. Only touches the variables below. */
export function buildAppearanceCss(raw: AppearanceSettings): string {
  const s = sanitizeAppearance(raw);
  const p = hexToHsl(s.primary);
  const bg = hexToHsl(s.background);
  // white text on dark fills, near-black on light fills
  const onPrimary = relLuminance(s.primary) > 0.45 ? "245 35% 8%" : "0 0% 100%";
  const lightText = hsl(p.h, clamp(p.s, 40, 90), Math.min(p.l, 42)); // readable on light backgrounds
  const darkText = hsl(p.h, clamp(p.s, 50, 95), Math.max(p.l, 72)); // readable on dark backgrounds
  const glow = hsl(p.h, clamp(p.s, 50, 95), clamp(p.l + 14, 0, 85));
  const display = `'${s.headingFont}', 'Arial', sans-serif`;
  const body = `'${s.bodyFont}', system-ui, sans-serif`;
  return `
:root{--primary:${hsl(p.h, p.s, p.l)};--primary-foreground:${onPrimary};--primary-glow:${glow};--primary-text:${lightText};--ring:${hsl(p.h, p.s, p.l)};--radius:${s.radius}rem;--font-display:${display};--font-body:${body};--heading-weight:${s.headingWeight};--heading-transform:${s.headingUppercase ? "uppercase" : "none"};--heading-style:${s.headingItalic ? "italic" : "normal"}}
:root:not(.dark){--background:${hsl(bg.h, clamp(bg.s, 0, 60), bg.l)}}
.dark{--primary:${hsl(p.h, p.s, p.l)};--primary-foreground:${onPrimary};--primary-glow:${glow};--primary-text:${darkText}}
`.trim();
}

function googleFontsHref(s: AppearanceSettings): string | null {
  const fams = new Set<string>();
  const add = (f: string, weights: string) => {
    // Saira + Manrope ship bundled via @fontsource, but loading again is harmless and keeps weights complete
    fams.add(`family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@${weights}`);
  };
  add(s.headingFont, "400;500;600;700;800");
  add(s.bodyFont, "400;500;600;700;800");
  return `https://fonts.googleapis.com/css2?${[...fams].join("&")}&display=swap`;
}

export function applyAppearance(input: unknown): void {
  if (typeof document === "undefined") return;
  try {
    const s = sanitizeAppearance(input);
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = buildAppearanceCss(s);

    const isDefaultFonts = s.headingFont === DEFAULT_APPEARANCE.headingFont && s.bodyFont === DEFAULT_APPEARANCE.bodyFont;
    let link = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
    if (isDefaultFonts) {
      link?.remove();
    } else {
      const href = googleFontsHref(s);
      if (href) {
        if (!link) {
          link = document.createElement("link");
          link.id = FONT_LINK_ID;
          link.rel = "stylesheet";
          document.head.appendChild(link);
        }
        if (link.href !== href) link.href = href;
      }
    }
  } catch {
    /* never break the site over styling */
  }
}

export function readCachedAppearance(): AppearanceSettings | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? sanitizeAppearance(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeCache(s: AppearanceSettings | null) {
  try {
    if (s) localStorage.setItem(CACHE_KEY, JSON.stringify(s));
    else localStorage.removeItem(CACHE_KEY);
  } catch { /* ignore */ }
}

/** Apply cached settings instantly (no flash), then refresh from the database. Never throws. */
export async function initAppearance(): Promise<void> {
  const cached = readCachedAppearance();
  if (cached) applyAppearance(cached);
  try {
    const { data, error } = await supabase.from("app_config").select("value").eq("key", APPEARANCE_KEY).maybeSingle();
    if (error) return;
    if (!data?.value) {
      if (cached) { writeCache(null); applyAppearance(DEFAULT_APPEARANCE); }
      return;
    }
    const s = sanitizeAppearance(JSON.parse(data.value));
    writeCache(s);
    applyAppearance(s);
  } catch {
    /* keep whatever is applied */
  }
}

export async function loadSavedAppearance(): Promise<AppearanceSettings> {
  const { data } = await supabase.from("app_config").select("value").eq("key", APPEARANCE_KEY).maybeSingle();
  try {
    return data?.value ? sanitizeAppearance(JSON.parse(data.value)) : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export async function saveAppearance(input: AppearanceSettings): Promise<{ error: string | null }> {
  const s = sanitizeAppearance(input);
  const { error } = await supabase
    .from("app_config")
    .upsert([{ key: APPEARANCE_KEY, value: JSON.stringify(s), updated_at: new Date().toISOString() }], { onConflict: "key" });
  if (error) return { error: error.message };
  writeCache(s);
  applyAppearance(s);
  return { error: null };
}

export async function resetAppearance(): Promise<{ error: string | null }> {
  const { error } = await supabase.from("app_config").delete().eq("key", APPEARANCE_KEY);
  if (error) return { error: error.message };
  writeCache(null);
  applyAppearance(DEFAULT_APPEARANCE);
  return { error: null };
}
