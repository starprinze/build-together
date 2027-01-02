import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Palette, Save, RotateCcw } from "lucide-react";
import {
  BODY_FONTS, DEFAULT_APPEARANCE, HEADING_FONTS, WEIGHTS, applyAppearance,
  loadSavedAppearance, resetAppearance, saveAppearance, type AppearanceSettings,
} from "@/lib/appearance";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export default function AdminAppearance() {
  const [s, setS] = useState<AppearanceSettings>(DEFAULT_APPEARANCE);
  const [saved, setSaved] = useState<AppearanceSettings>(DEFAULT_APPEARANCE);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSavedAppearance().then((v) => { setS(v); setSaved(v); }).finally(() => setLoading(false));
  }, []);

  // Live preview: the whole admin area changes as you edit. Reverts if you leave without saving.
  useEffect(() => { if (!loading) applyAppearance(s); }, [s, loading]);
  useEffect(() => () => applyAppearance(saved), [saved]);

  const set = <K extends keyof AppearanceSettings>(k: K, v: AppearanceSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);

  const save = async () => {
    setBusy(true);
    const { error } = await saveAppearance(s);
    setBusy(false);
    if (error) return toast.error(error);
    setSaved(s);
    toast.success("Saved. Every visitor now sees the new look.");
  };
  const reset = async () => {
    setBusy(true);
    const { error } = await resetAppearance();
    setBusy(false);
    if (error) return toast.error(error);
    setS(DEFAULT_APPEARANCE);
    setSaved(DEFAULT_APPEARANCE);
    toast.success("Back to the original look.");
  };

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-4xl font-semibold leading-[0.95] tracking-tight sm:text-5xl mb-2">Appearance</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Change fonts, heading style, colours and corner roundness for the whole site. You see changes live here; press Save to publish them to everyone.
      </p>

      {loading ? (
        <div className="h-64 bg-muted rounded animate-pulse" />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-6 shadow-card space-y-5">
            <div className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" /><h2 className="font-display font-semibold text-lg">Fonts</h2></div>
            <div>
              <Label htmlFor="hf">Heading font</Label>
              <select id="hf" className={selectCls} value={s.headingFont} onChange={(e) => set("headingFont", e.target.value)}>
                {HEADING_FONTS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="bf">Body font</Label>
              <select id="bf" className={selectCls} value={s.bodyFont} onChange={(e) => set("bodyFont", e.target.value)}>
                {BODY_FONTS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="hw">Heading weight</Label>
              <select id="hw" className={selectCls} value={s.headingWeight} onChange={(e) => set("headingWeight", Number(e.target.value) as AppearanceSettings["headingWeight"])}>
                {WEIGHTS.map((w) => <option key={w} value={w}>{w === 400 ? "Regular" : w === 500 ? "Medium" : w === 600 ? "Semibold" : w === 700 ? "Bold" : "Extra bold"} ({w})</option>)}
              </select>
            </div>
            <div className="flex items-center justify-between"><Label htmlFor="up">Headings in CAPITALS</Label><Switch id="up" checked={s.headingUppercase} onCheckedChange={(v) => set("headingUppercase", v)} /></div>
            <div className="flex items-center justify-between"><Label htmlFor="it">Italic headings</Label><Switch id="it" checked={s.headingItalic} onCheckedChange={(v) => set("headingItalic", v)} /></div>
          </Card>

          <Card className="p-6 shadow-card space-y-5">
            <h2 className="font-display font-semibold text-lg">Colours and shape</h2>
            <div>
              <Label htmlFor="pc">Main colour (buttons, links, highlights)</Label>
              <div className="flex items-center gap-3 mt-1">
                <input id="pc" type="color" value={s.primary} onChange={(e) => set("primary", e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-input bg-background p-1" />
                <code className="text-sm">{s.primary}</code>
              </div>
            </div>
            <div>
              <Label htmlFor="bg">Page background (light mode)</Label>
              <div className="flex items-center gap-3 mt-1">
                <input id="bg" type="color" value={s.background} onChange={(e) => set("background", e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-input bg-background p-1" />
                <code className="text-sm">{s.background}</code>
              </div>
            </div>
            <div>
              <Label htmlFor="rd">Corner roundness: {s.radius.toFixed(2)}rem</Label>
              <input id="rd" type="range" min={0} max={1.5} step={0.05} value={s.radius} onChange={(e) => set("radius", Number(e.target.value))} className="w-full" />
            </div>
            <p className="text-xs text-muted-foreground">Text colour on buttons and link colours adjust automatically so they stay readable. The red live badge is not affected.</p>
          </Card>

          <Card className="p-6 shadow-card md:col-span-2">
            <p className="eyebrow mb-2">Preview</p>
            <h3 className="text-3xl mb-2">Bracket that updates itself</h3>
            <p className="text-sm text-muted-foreground mb-4">Scores, standings and fixtures stay in sync for organisers, teams and fans.</p>
            <div className="flex flex-wrap gap-3 items-center">
              <Button>Create tournament</Button>
              <Button variant="outline">View fixtures</Button>
              <a className="text-primary text-sm underline" href="#preview" onClick={(e) => e.preventDefault()}>Read more</a>
            </div>
          </Card>

          <div className="md:col-span-2 flex flex-wrap gap-3 justify-between">
            <Button variant="outline" onClick={reset} disabled={busy}><RotateCcw className="h-4 w-4 mr-1" /> Reset to original</Button>
            <Button onClick={save} disabled={busy || !dirty} className="shadow-court"><Save className="h-4 w-4 mr-1" /> {busy ? "Saving…" : dirty ? "Save for everyone" : "Saved"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
