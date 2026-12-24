// Toon shading and ink outlines, in the style of the jods mascots.
import {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DataTexture, ExtrudeGeometry,
  Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, RedFormat,
  SRGBColorSpace, ShaderMaterial, Shape, SphereGeometry, Vector3, type Material, type Object3D,
} from "three";

export const INK = 0x1f1916;

/** Two tones: shadow and light. */
const tones = new DataTexture(new Uint8Array([165, 165, 255, 255]), 4, 1, RedFormat);
tones.minFilter = tones.magFilter = NearestFilter;
tones.needsUpdate = true;

export const toon = (color: number) => new MeshToonMaterial({ color, gradientMap: tones });
export const flat = (color: number) => new MeshBasicMaterial({ color });

/** The outline is the same shape again, inside out and pushed along its normals. */
function ink(width: number) {
  return new ShaderMaterial({
    side: BackSide,
    uniforms: { width: { value: width }, color: { value: new Color(INK) } },
    vertexShader: `
      uniform float width;
      attribute vec3 corner;
      void main() {
        vec4 place = modelViewMatrix * vec4(position, 1.);
        place.xyz += normalize(normalMatrix * corner) * width;
        gl_Position = projectionMatrix * place;
      }`,
    fragmentShader: `
      uniform vec3 color;
      void main() {
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
}
const outlines = new Map<number, ShaderMaterial>();

/** One shared normal for each corner, or the outline comes apart at the edges. */
function addCorners(shape: BufferGeometry) {
  if (shape.attributes.corner) return;
  const { position, normal } = shape.attributes;
  const sums = new Map<string, Vector3>();
  const keys = Array.from({ length: position.count }, (_, i) =>
    [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1000)).join()
  );
  keys.forEach((key, i) => {
    const sum = sums.get(key) ?? new Vector3();
    sums.set(key, sum.add(new Vector3(normal.getX(i), normal.getY(i), normal.getZ(i))));
  });
  const corners = new Float32Array(position.count * 3);
  keys.forEach((key, i) => sums.get(key)?.toArray(corners, i * 3));
  shape.setAttribute("corner", new BufferAttribute(corners, 3));
}

/** A shape with an ink outline. */
export function solid(shape: BufferGeometry, material: Material, line = 0.036): Mesh {
  const mesh = new Mesh(shape, material);
  mesh.castShadow = true;
  if (!line) return mesh;
  addCorners(shape);
  let outline = outlines.get(line);
  if (!outline) outlines.set(line, (outline = ink(line)));
  mesh.add(new Mesh(shape, outline));
  return mesh;
}

export function group(x: number, y: number, z: number, ...parts: Object3D[]): Group {
  const all = new Group();
  all.position.set(x, y, z);
  if (parts.length) all.add(...parts);
  return all;
}

type Three = [x: number, y: number, z: number];

const ball = new SphereGeometry(1, 36, 26);
/** A ball squashed to three radii. */
export function egg(radii: Three, at: Three, material: Material, line?: number): Mesh {
  const mesh = solid(ball, material, line);
  mesh.scale.set(...radii);
  mesh.position.set(...at);
  return mesh;
}

/** A box with round edges. */
export function box(width: number, height: number, depth: number, round = 0.05): BufferGeometry {
  const x = width / 2 - round;
  const y = height / 2 - round;
  const face = new Shape();
  face.absarc(x, y, round, 0, Math.PI / 2);
  face.absarc(-x, y, round, Math.PI / 2, Math.PI);
  face.absarc(-x, -y, round, Math.PI, Math.PI * 1.5);
  face.absarc(x, -y, round, Math.PI * 1.5, Math.PI * 2);
  const inner = Math.max(0.001, depth - round * 2);
  const shape = new ExtrudeGeometry(face, { depth: inner, bevelSize: 0, bevelThickness: round, bevelSegments: 1, curveSegments: 5 });
  return shape.translate(0, 0, -inner / 2);
}

/** A tube that gets thicker and thinner along the way. */
export function tube(points: [x: number, y: number, z: number, radius: number][], length = 28, around = 18): BufferGeometry {
  const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const radii = new CatmullRomCurve3(points.map(([, , , radius], i) => new Vector3(i, radius, 0)));
  const { normals, binormals } = path.computeFrenetFrames(length);
  const places: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= length; i++) {
    const center = path.getPointAt(i / length);
    const radius = Math.max(0.001, radii.getPoint(path.getUtoTmapping(i / length, 0)).y);
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      const place = center.clone().addScaledVector(normals[i], Math.cos(angle) * radius).addScaledVector(binormals[i], Math.sin(angle) * radius);
      places.push(place.x, place.y, place.z);
      if (i === length || j === around) continue;
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(places, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

/** A small painting to put on a surface. Paints again when the web font is there. */
export function painting(width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const repaint = () => {
    const pen = canvas.getContext("2d");
    if (!pen) return;
    pen.clearRect(0, 0, width, height);
    paint(pen);
    texture.needsUpdate = true;
  };
  repaint();
  document.fonts?.ready.then(repaint);
  return texture;
}
