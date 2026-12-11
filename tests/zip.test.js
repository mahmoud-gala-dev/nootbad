import { describe, it, expect } from 'vitest'
import { zipStore, unzipStore, unzipText, crc32 } from '../src/zip.js'

const bytes = (s) => new TextEncoder().encode(s)

describe('store-only zip', () => {
  it('round-trips text and binary files', () => {
    const binary = new Uint8Array([0, 1, 2, 250, 255, 128])
    const zip = zipStore([
      { name: 'nootbad.sqlite', data: binary },
      { name: 'manifest.json', data: '{"app":"nootbad"}' },
      { name: 'blobs/صورة.png', data: bytes('x') },
    ])
    const files = unzipStore(zip)
    expect(files.map((f) => f.name)).toEqual(['nootbad.sqlite', 'manifest.json', 'blobs/صورة.png'])
    expect(Array.from(files[0].data)).toEqual(Array.from(binary))
    expect(unzipText(files, 'manifest.json')).toBe('{"app":"nootbad"}')
  })

  it('keeps an empty file and a large one intact', () => {
    const big = new Uint8Array(200000)
    for (let i = 0; i < big.length; i++) big[i] = i % 251
    const files = unzipStore(zipStore([{ name: 'empty.txt', data: '' }, { name: 'big.bin', data: big }]))
    expect(files[0].data.length).toBe(0)
    expect(files[1].data.length).toBe(big.length)
    expect(files[1].data[199999]).toBe(199999 % 251)
  })

  it('refuses a file that is not a zip', () => {
    expect(() => unzipStore(bytes('{"app":"nootbad","db":"..."}'))).toThrow()
  })

  it('computes the standard crc32', () => {
    expect(crc32(bytes('123456789')).toString(16)).toBe('cbf43926')
  })
})
