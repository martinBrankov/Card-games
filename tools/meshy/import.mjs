import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeMotion } from './motion.mjs'
import { catalog } from './catalog.mjs'

// Import reviewed GLBs only. The game never directly follows a provider URL.
const source = process.argv[2]
if (!source) throw new Error('Pass the folder of reviewed GLB files.')
const advisors = process.argv[3] === 'laurel-heroes'
const motion = advisors || process.argv[3] === 'laurel-motion'
const pack = motion ? 'laurel-pass' : process.argv[3] ?? 'adventures'
if (pack !== 'adventures' && pack !== 'forest-sprint' && pack !== 'laurel-pass') throw new Error('Unknown asset pack')
const sprint = pack === 'forest-sprint'
const laurel = pack === 'laurel-pass'
const names = advisors ? ['legatus', 'druid'] : laurel ? ['squad', 'builder', 'scout', 'heavy', 'breaker', 'chief'] : sprint ? ['fox', 'acorn', 'rock', 'log', 'sign', 'fir', 'maple'] : Object.keys(catalog)
const destination = fileURLToPath(new URL('../../app/public/asset-packs/' + pack + '/', import.meta.url))
const registry = new URL('../../app/src/components/' + (laurel ? 'laurel-assets.json' : sprint ? 'forest-assets.json' : 'expeditions/assets.json'), import.meta.url)
const versions = JSON.parse(await readFile(registry, 'utf8'))
const files = []
for (const name of names) {
  const file = name + '.glb'
  let data
  try {
    if (motion) {
      const walk = await readFile(join(source, name + '-walk.glb'))
      const run = await readFile(join(source, name + '-run.glb'))
      data = mergeMotion(walk, run)
    } else data = await readFile(join(source, file))
  } catch (e) {
    if (!advisors && e.code === 'ENOENT') continue
    throw e
  }
  const fail = () => {
    throw new Error('Expected a local, self-contained GLB with textured geometry: ' + file)
  }
  if (
    data.length < 28 ||
    data.length > 16 * 1024 * 1024 ||
    data.toString('ascii', 0, 4) !== 'glTF' ||
    data.readUInt32LE(4) !== 2 ||
    data.readUInt32LE(8) !== data.length ||
    data.toString('ascii', 16, 20) !== 'JSON'
  )
    fail()
  const end = 20 + data.readUInt32LE(12)
  if (
    end + 8 > data.length ||
    data.readUInt32LE(end) + end + 8 !== data.length ||
    data.toString('ascii', end + 4, end + 7) !== 'BIN'
  )
    fail()
  const g = JSON.parse(data.toString('utf8', 20, end))
  if (laurel && (!g.skins?.length || !['Walk', 'Run'].every(name => g.animations?.some(clip => clip.name === name && clip.channels?.length))))
    throw new Error('Expected rigged Laurel Pass model with Walk and Run: ' + file)
  if (
    g.buffers?.length !== 1 ||
    g.buffers[0].uri != null ||
    !g.images?.length ||
    g.images.some((item) => item.uri != null || !Number.isInteger(item.bufferView)) ||
    !g.meshes?.length ||
    !g.nodes?.length ||
    !g.meshes.every((mesh) => mesh.primitives.every((p) => Number.isInteger(p.attributes.POSITION)))
  )
    fail()
  if (advisors) {
    const joints = new Set(g.skins[0].joints.map(index => g.nodes[index].name))
    const required = ['Spine02', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand']
    if (required.some(bone => !joints.has(bone))) throw new Error('Unsupported advisor skeleton: ' + file)
  }
  versions[name] = createHash('sha256').update(data).digest('hex').slice(0, 12)
  files.push({ file, data })
}
if (!files.length) throw new Error('No matching models in this folder')
await mkdir(destination, { recursive: true })
for (const { file, data } of files) await writeFile(join(destination, file), data)
await writeFile(registry, JSON.stringify(versions, null, 4) + '\n')
console.log('Imported', files.map((f) => f.file).join(', '))
