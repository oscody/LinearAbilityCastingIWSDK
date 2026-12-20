/**
 * Visit events for Google Tag Manager (the tag is in index.html). Each one is
 * a `dataLayer` push with an `event` name; GTM picks it up with a Custom Event
 * trigger of the same name. Without the tag it is a plain array nobody reads,
 * so this is safe in every build. Sends nothing itself.
 */
type Layer = Array<Record<string, unknown>>;

export type VisitEvent = 'enter_vr_click' | 'vr_session_start' | 'no_headset';

export function track(event: VisitEvent): void {
  const w = window as unknown as { dataLayer?: Layer };
  (w.dataLayer ??= []).push({ event });
}

/** Can this browser open a VR session at all? (A phone or a plain desktop: no.) */
export async function vrSupported(): Promise<boolean> {
  const xr = (navigator as Navigator & { xr?: { isSessionSupported(mode: string): Promise<boolean> } }).xr;
  if (!xr) return false;
  try { return await xr.isSessionSupported('immersive-vr'); } catch { return false; }
}
