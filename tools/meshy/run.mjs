import { mkdir, writeFile } from 'node:fs/promises'
import { run, SafeError } from './client.mjs'

try {
  const model = await run(process.env, undefined, undefined, async (id, bytes) => {
    await mkdir('generated', { recursive: true })
    await writeFile('generated/' + id + '.glb', bytes, { flag: 'wx' })
    console.log('Saved ' + id + '.glb')
  })
  if (typeof model === 'number') {
    console.log('Completed models: ' + model)
  } else if (model) {
    await writeFile('wolf.glb', model, { flag: 'wx' })
    console.log('Wolf GLB saved.')
  } else {
    console.log('Meshy authentication verified. Balance read only. No model ordered.')
  }
} catch (error) {
  console.error(error instanceof SafeError ? error.message : 'Meshy request or file processing failed.')
  process.exitCode = 1
}
