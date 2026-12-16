// Bundle two reviewed Meshy "with skin" GLBs without storing the mesh or texture twice.
function unpack(data) {
  const end = 20 + data.readUInt32LE(12)
  if (data.toString('ascii', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length || data.toString('ascii', 16, 20) !== 'JSON' ||
      data.toString('ascii', end + 4, end + 7) !== 'BIN' || end + 8 + data.readUInt32LE(end) !== data.length)
    throw Error('Expected a binary glTF 2 model')
  const json = JSON.parse(data.toString('utf8', 20, end))
  if (json.buffers?.length !== 1 || json.buffers[0].uri != null || json.images?.some(image => image.uri != null) ||
      !json.skins?.[0]?.joints?.length || json.animations?.length !== 1 || !json.animations[0].channels?.length)
    throw Error('Expected one self-contained rigged animation')
  return { json, bytes: data.subarray(end + 8) }
}

export function mergeMotion(walk, run) {
  const { json, bytes } = unpack(walk)
  const other = unpack(run)
  const parts = [bytes]
  let length = bytes.length
  const indices = new Map()
  function copyAccessor(index) {
    if (indices.has(index)) return indices.get(index)
    const accessor = other.json.accessors[index]
    const view = other.json.bufferViews[accessor.bufferView]
    if (!view || accessor.sparse || view.buffer !== 0 || !Number.isInteger(view.byteLength)) throw Error('Invalid animation buffer')
    const start = view.byteOffset ?? 0
    const end = start + view.byteLength
    if (start < 0 || end > other.bytes.length) throw Error('Invalid animation range')
    const bufferView = json.bufferViews.push({ ...view, byteOffset: length }) - 1
    const result = json.accessors.push({ ...accessor, bufferView }) - 1
    indices.set(index, result)
    const padding = (4 - view.byteLength % 4) % 4
    parts.push(other.bytes.subarray(start, end), Buffer.alloc(padding))
    length += view.byteLength + padding
    return result
  }
  const clip = other.json.animations[0]
  for (const { target } of clip.channels) {
    const name = other.json.nodes[target.node].name
    const matches = json.nodes.flatMap((node, i) => node.name === name ? [i] : [])
    if (!name || matches.length !== 1) throw Error('Animation skeletons do not match')
    target.node = matches[0]
  }
  for (const sampler of clip.samplers) {
    sampler.input = copyAccessor(sampler.input)
    sampler.output = copyAccessor(sampler.output)
  }
  json.animations[0].name = 'Walk'
  clip.name = 'Run'
  json.animations.push(clip)
  json.buffers[0].byteLength = length
  const text = Buffer.from(JSON.stringify(json))
  const pad = Buffer.alloc((4 - text.length % 4) % 4, 32)
  const header = Buffer.from(walk.subarray(0, 20))
  header.writeUInt32LE(28 + text.length + pad.length + length, 8)
  header.writeUInt32LE(text.length + pad.length, 12)
  const bin = Buffer.alloc(8)
  bin.writeUInt32LE(length)
  bin.write('BIN', 4)
  return Buffer.concat([header, text, pad, bin, ...parts])
}
