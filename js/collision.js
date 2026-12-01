// Sweep a rectangle against a collectible's bounds. Work in relative coordinates
// so both the falling block and the collectible's bobbing motion are considered.
export function sweepsCollectible(block, previous, collectible, currentY, previousY = currentY) {
  const radius = collectible.size / 2;
  return sweepsMovingBounds(block,previous,
    {left:collectible.x-radius,right:collectible.x+radius,top:currentY-radius,bottom:currentY+radius},
    {left:collectible.x-radius,top:previousY-radius});
}

// Relative swept AABB, also used for small birds crossing a fast falling block.
export function sweepsMovingBounds(block, previous, bounds, previousBounds=bounds) {
  const start = [previous.x - previousBounds.left, previous.y - previousBounds.top];
  const end = [block.x - bounds.left, block.y - bounds.top];
  const min = [-block.width, -block.height];
  const max = [bounds.right-bounds.left, bounds.bottom-bounds.top];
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
