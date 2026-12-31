import { sameSquare, type Area } from "./area";
import type { Model } from "./prepare";

/** The large allocations we transfer from the worker and keep between visits. */
export function modelBuffers(model: Model) {
  const buffers = [model.shell, model.marks, model.props, model.deck, ...Object.values(model.banks)].flatMap(({ position, normal, index, tags, uvs }) => {
    const arrays = [position.buffer, normal.buffer, tags.buffer, uvs.buffer];
    if (index) arrays.push(index.buffer);
    return arrays;
  });
  for (const { points, index, paint } of model.city.landmarks) {
    for (const array of [points, index, paint]) if (array.buffer instanceof ArrayBuffer) buffers.push(array.buffer);
  }
  if (model.city.terrain) buffers.push(model.city.terrain.heights.buffer);
  if (model.shade) buffers.push(model.shade.cells.buffer, model.shade.heights.buffer);
  return buffers;
}

const BUDGET = 12 * 1024 * 1024;
const LIFETIME = 5 * 60_000;
type Entry = { area: Area; mobile: boolean; model: Model; bytes: number; expires: number };

/** Keep CPU data only. The renderer creates and disposes its own textures and GPU resources.
 * Also cap the entry count because streets, trees and buildings include ordinary JS objects. */
export class ModelCache {
  private recent: Entry[] = [];

  get(area: Area, mobile: boolean, now = performance.now()) {
    this.recent = this.recent.filter((entry) => entry.expires > now);
    const index = this.recent.findIndex((entry) => entry.mobile === mobile && sameSquare(entry.area, area));
    if (index < 0) return;
    const [hit] = this.recent.splice(index, 1);
    this.recent.unshift(hit);
    return hit.model;
  }

  put(area: Area, mobile: boolean, model: Model) {
    if (!model.city.terrain) return;
    const bytes = modelBuffers(model).reduce((sum, buffer) => sum + buffer.byteLength, 0);
    if (bytes > BUDGET) return;
    this.recent = this.recent.filter((entry) => entry.mobile !== mobile || !sameSquare(entry.area, area));
    this.recent.unshift({ area, mobile, model, bytes, expires: performance.now() + LIFETIME });
    while (this.recent.length > 3 || this.recent.reduce((sum, entry) => sum + entry.bytes, 0) > BUDGET) {
      this.recent.pop();
    }
  }
}
