import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'

if (!globalThis.crypto || !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
}

class MemStorage {
  constructor() { this.map = new Map() }
  getItem(k) { return this.map.has(String(k)) ? this.map.get(String(k)) : null }
  setItem(k, v) { this.map.set(String(k), String(v)) }
  removeItem(k) { this.map.delete(String(k)) }
  clear() { this.map.clear() }
  key(i) { return Array.from(this.map.keys())[i] ?? null }
  get length() { return this.map.size }
}
if (!globalThis.localStorage) globalThis.localStorage = new MemStorage()
if (!globalThis.performance) globalThis.performance = { now: () => Date.now() }
