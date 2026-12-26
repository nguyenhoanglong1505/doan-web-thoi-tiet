const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')

function createDataCache(directory) {
  const pending = new Map()
  const filename = key => path.join(directory, createHash('sha256').update(key).digest('hex') + '.json')

  async function read(key) {
    try { return JSON.parse(await fs.readFile(filename(key), 'utf8')) }
    catch { return null }
  }

  async function write(key, entry) {
    await fs.mkdir(directory, { recursive: true })
    const target = filename(key)
    const temporary = target + '.' + process.pid + '.tmp'
    await fs.writeFile(temporary, JSON.stringify(entry))
    await fs.rename(temporary, target)
  }

  async function get(key, ttl, load, maxStale = 7 * 86400000) {
    const stored = await read(key)
    const age = stored ? Date.now() - stored.savedAt : Infinity
    if (age < (stored?.value?.maxAgeMs ?? ttl)) return { ...stored, stale: false }
    if (pending.has(key)) return pending.get(key)
    const task = (async () => {
      try {
        const value = await load()
        const entry = { savedAt: Date.now(), value }
        if (!value?.noStore) await write(key, entry).catch(error => console.warn('Weather cache write:', error.message))
        return { ...entry, stale: false }
      } catch (error) {
        if (stored && age <= maxStale) return { ...stored, stale: true }
        throw error
      }
    })()
    pending.set(key, task)
    try { return await task } finally { pending.delete(key) }
  }
  return { get }
}

module.exports = { createDataCache }
