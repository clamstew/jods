// Draw the mascots once on the real canvas while the flat picture is still up.
// The first SwiftShader frame compiles shaders; doing that here keeps the handover inside its wait.
import { createRenderer, createStage } from "./stage";
import { storePrepared } from "./ready";

export function warmScene(host: HTMLElement): void {
  const { clientWidth: width, clientHeight: height } = host;
  if (!width || !height) return;
  const renderer = createRenderer();
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setSize(width, height, false);
  host.append(renderer.domElement);
  const stage = createStage();
  stage.fit(width, height);
  stage.pip.settle();
  stage.duck.settle();
  renderer.render(stage.scene, stage.camera);
  storePrepared({ host, renderer, stage });
}
