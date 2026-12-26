// One prepared renderer, kept so the scene chunk can draw its first frame quickly.
import type { WebGLRenderer } from "three";
import type { createStage } from "./stage";

type Stage = ReturnType<typeof createStage>;

interface Prepared {
  host: HTMLElement;
  renderer: WebGLRenderer;
  stage: Stage;
}

let pending: Promise<void> | undefined;
let prepared: Prepared | undefined;

export function rememberWarm(task: Promise<void>): void {
  pending = task;
}

export function storePrepared(next: Prepared): void {
  prepared = next;
}

export async function waitForWarm(): Promise<void> {
  await pending;
}

export function takePrepared(host: HTMLElement): Prepared | undefined {
  if (!prepared || prepared.host !== host) return undefined;
  const next = prepared;
  prepared = undefined;
  return next;
}

export function dropPrepared(): void {
  if (!prepared) return;
  const { renderer } = prepared;
  prepared = undefined;
  renderer.dispose();
  if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  renderer.domElement.remove();
}
