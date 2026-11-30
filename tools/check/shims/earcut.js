// test-only: fan triangulation (good enough for convex polygons)
export default function earcut(data, holes, dim = 2) {
  const n = data.length / dim, out = [];
  for (let i = 1; i < n - 1; i++) out.push(0, i, i + 1);
  return out;
}
