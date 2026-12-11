import { describe, it, expect } from 'vitest'
import { validUrl, parseHeaders, headersObject, formatHeaders, buildRequest, statusTone, compareResponses, summaryLine, prettyBody, looksJson } from '../src/apiclient.js'

describe('api client', () => {
  it('accepts http and https only', () => {
    expect(validUrl('https://api.example.com/users')).toBe(true)
    expect(validUrl('http://localhost:3000/x')).toBe(true)
    expect(validUrl('example.com')).toBe(false)
    expect(validUrl('javascript:alert(1)')).toBe(false)
    expect(validUrl('')).toBe(false)
  })

  it('reads headers one per line and reports the broken ones', () => {
    const { pairs, bad } = parseHeaders('Accept: application/json\n\nAuthorization: Bearer abc:def\nbroken line')
    expect(pairs).toEqual([['Accept', 'application/json'], ['Authorization', 'Bearer abc:def']])
    expect(bad).toEqual(['broken line'])
    expect(headersObject(pairs)).toEqual({ Accept: 'application/json', Authorization: 'Bearer abc:def' })
    expect(formatHeaders({ a: '1', b: '2' })).toBe('a: 1\nb: 2')
  })

  it('builds a request and refuses a bad one', () => {
    const ok = buildRequest({ method: 'post', url: 'https://api.example.com/x', headers: 'X-Key: 1', body: '{"a":1}' })
    expect(ok.ok).toBe(true)
    expect(ok.request.method).toBe('POST')
    expect(ok.request.headers).toEqual({ 'X-Key': '1' })
    expect(ok.request.body).toBe('{"a":1}')
    expect(buildRequest({ url: 'nope' }).ok).toBe(false)
    expect(buildRequest({ url: 'https://a.example', headers: 'bad' }).error).toContain('هيدر')
    expect(buildRequest({ url: 'https://a.example', method: 'GET', body: 'x' }).request.body).toBe('')
  })

  it('colours a status', () => {
    expect(statusTone(200)).toBe('good')
    expect(statusTone(304)).toBe('ok')
    expect(statusTone(500)).toBe('bad')
    expect(statusTone(0)).toBe('bad')
  })

  it('compares two responses by their JSON shape', () => {
    const a = '{"user":{"id":1,"name":"A"},"items":[1,2]}'
    const b = '{"items":[1,2],"user":{"name":"A","id":1}}'
    expect(compareResponses(a, b).same).toBe(true)
    const c = '{"user":{"id":1,"name":"B"},"items":[1,2],"extra":true}'
    const diff = compareResponses(a, c)
    expect(diff.same).toBe(false)
    expect(diff.added).toEqual(['extra'])
    expect(diff.changed.map((x) => x.path)).toEqual(['user.name'])
    expect(summaryLine(diff)).toContain('زاد 1')
  })

  it('falls back to text comparison when a body is not JSON', () => {
    const diff = compareResponses('hello', 'hello')
    expect(diff.mode).toBe('text')
    expect(diff.same).toBe(true)
    expect(compareResponses('hello', 'bye').same).toBe(false)
  })

  it('pretty-prints json and spots it', () => {
    expect(looksJson('{"a":1}')).toBe(true)
    expect(looksJson('not json')).toBe(false)
    expect(prettyBody('{"a":1}')).toBe('{\n  "a": 1\n}')
    expect(prettyBody('plain')).toBe('plain')
  })
})
