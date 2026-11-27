// Sweep a rectangle against a collectible's bounds. Work in relative coordinates
// so both the falling block and the collectible's bobbing motion are considered.
export function sweepsCollectible(block, previous, collectible, currentY, previousY = currentY) {
  const radius = collectible.size / 2;
  const start = [previous.x - collectible.x, previous.y - previousY];
  const end = [block.x - collectible.x, block.y - currentY];
  const min = [-block.width - radius, -block.height - radius];
  const max = [radius, radius];
  let enter = 0;
  let leave = 1;

  for (let axis = 0; axis < 2; axis++) {
    const delta = end[axis] - start[axis];
    if (Math.abs(delta) < 1e-9) {
      if (start[axis] < min[axis] || start[axis] > max[axis]) return false;
      continue;
    }
    const a = (min[axis] - start[axis]) / delta;
    const b = (max[axis] - start[axis]) / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter > leave) return false;
  }
  return true;
}
