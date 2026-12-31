import * as T from "three";
import type { MeshData } from "./mesh";

type Attributes = Pick<MeshData, "position" | "normal"> & Partial<Pick<MeshData, "uvs" | "index">>;

/** Without `colored`, an exported file would multiply the material by black vertices. */
export function geometryOf({ position, normal, index, uvs }: Attributes, colored = true) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3));
  if (colored) g.setAttribute("color", new T.BufferAttribute(new Float32Array(position.length), 3));
  if (uvs) g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
  if (index) g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}
