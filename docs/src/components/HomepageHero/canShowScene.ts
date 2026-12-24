import { wantsStill } from "../AnimationPauseControl";

/** Browsers without a graphics card can still draw 3D, but at a few frames a second. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Is a 3D scene worth its download here? Not when nothing may move, without a graphics card or with little data. */
export function canShowScene(): boolean {
  // Asked again here: on the first render, React does not know the visitor's settings yet.
  if (wantsStill()) return false;
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;
  if (window.matchMedia("(prefers-reduced-data: reduce)").matches) return false;
  const context = document.createElement("canvas").getContext("webgl2");
  if (!context) return false;
  // By name: some browsers allow software with `failIfMajorPerformanceCaveat`, and others refuse a real card.
  const details = context.getExtension("WEBGL_debug_renderer_info");
  const card = String(context.getParameter(details ? details.UNMASKED_RENDERER_WEBGL : context.RENDERER));
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return !SOFTWARE.test(card);
}
