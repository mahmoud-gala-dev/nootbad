import { describe, it, expect } from 'vitest'
import { normalizeUrl, hostOf, titleFromUrl, letterFor, hueFor, gradientFor, iconCandidates, toApp } from '../src/external.js'

describe('external app links', () => {
  it('adds https when the scheme is missing', () => {
    expect(normalizeUrl('youtube.com')).toBe('https://youtube.com/')
    expect(normalizeUrl('  www.youtube.com/watch?v=1 ')).toBe('https://www.youtube.com/watch?v=1')
  })

  it('keeps http and https, rejects anything else', () => {
    expect(normalizeUrl('http://example.com/x')).toBe('http://example.com/x')
    expect(normalizeUrl('javascript:alert(1)')).toBe('')
    expect(normalizeUrl('file:///etc/passwd')).toBe('')
    expect(normalizeUrl('')).toBe('')
    expect(normalizeUrl('localhost')).toBe('')
  })

  it('reads the host and builds a title', () => {
    expect(hostOf('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
    expect(hostOf('nope')).toBe('')
    expect(titleFromUrl('https://www.youtube.com')).toBe('Youtube')
    expect(titleFromUrl('https://mail.google.com')).toBe('Google')
    expect(titleFromUrl('')).toBe('برنامج خارجي')
  })

  it('gives a stable colour per site', () => {
    expect(hueFor('youtube.com')).toBe(hueFor('youtube.com'))
    expect(hueFor('youtube.com')).not.toBe(hueFor('github.com'))
    expect(gradientFor({ url: 'https://youtube.com' })).toContain('linear-gradient')
  })

  it('falls back to a letter', () => {
    expect(letterFor({ title: 'YouTube' })).toBe('Y')
    expect(letterFor({ url: 'https://www.youtube.com' })).toBe('Y')
    expect(letterFor({})).toBe('?')
  })

  it('tries the site icon before the touch icons', () => {
    expect(iconCandidates('https://www.youtube.com/watch?v=1')).toEqual([
      'https://www.youtube.com/favicon.ico',
      'https://www.youtube.com/apple-touch-icon.png',
      'https://www.youtube.com/apple-touch-icon-precomposed.png',
      'https://www.youtube.com/favicon.png',
    ])
    expect(iconCandidates('bad')).toEqual([])
  })

  it('turns a database row into a tile', () => {
    const app = toApp({ id: 3, title: '', url: 'https://www.youtube.com' })
    expect(app).toMatchObject({ id: 'ext:3', external: true, rowId: 3, cat: 'ext', title: 'Youtube' })
  })
})
