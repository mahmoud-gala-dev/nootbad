import { describe, it, expect } from 'vitest'
import {
  clock, stamp, toSrt, toVtt, normalizeSegments, mergeSegments, chunkPlan, needsSplit,
  diffWords, diffSummary, guessLanguage, stripFences, correctionPrompt, replaceWords,
  spokenWord, exportName, toMono, resample, encodeWav, percent, isAudioFile, cleanName,
  MAX_UPLOAD_BYTES, CHUNK_SECONDS,
} from '../src/speech.js'

describe('time and subtitles', () => {
  it('prints mm:ss under an hour and h:mm:ss past it', () => {
    expect(clock(0)).toBe('00:00')
    expect(clock(75)).toBe('01:15')
    expect(clock(3725)).toBe('1:02:05')
  })

  it('stamps srt with a comma and vtt with a dot', () => {
    expect(stamp(62.5, { comma: true })).toBe('00:01:02,500')
    expect(stamp(62.5)).toBe('00:01:02.500')
    expect(stamp(3661.25, { comma: true })).toBe('01:01:01,250')
  })

  it('writes a numbered srt', () => {
    const srt = toSrt([
      { start: 0, end: 1.5, text: 'أهلا' },
      { start: 1.5, end: 3, text: 'بيك' },
    ])
    expect(srt).toBe('1\n00:00:00,000 --> 00:00:01,500\nأهلا\n\n2\n00:00:01,500 --> 00:00:03,000\nبيك\n')
  })

  it('writes a vtt with its header', () => {
    const vtt = toVtt([{ start: 0, end: 1.5, text: 'أهلا' }])
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true)
    expect(vtt).toContain('00:00:00.000 --> 00:00:01.500\nأهلا')
    expect(toVtt([])).toBe('WEBVTT\n\n')
    expect(toSrt([])).toBe('')
  })
})

describe('segments', () => {
  it('drops empty segments and renumbers', () => {
    const rows = normalizeSegments({ segments: [
      { start: 0, end: 1, text: '  ' },
      { start: 1, end: 2, text: ' كلام ' },
      { start: 2, end: 3, text: 'تاني' },
    ] })
    expect(rows).toEqual([
      { index: 0, start: 1, end: 2, text: 'كلام' },
      { index: 1, start: 2, end: 3, text: 'تاني' },
    ])
  })

  it('puts chunks back on one timeline and drops the overlap tail', () => {
    const merged = mergeSegments([
      { offset: 0, segments: [{ start: 0, end: 3, text: 'أول' }, { start: 478, end: 481.6, text: 'آخر' }] },
      { offset: 480, segments: [{ start: 0, end: 1.2, text: 'مكرر' }, { start: 4, end: 8, text: 'تاني' }] },
    ], { overlap: 1.5 })
    expect(merged.map((s) => s.text)).toEqual(['أول', 'آخر', 'تاني'])
    expect(merged[2].start).toBe(484)
    expect(merged.map((s) => s.index)).toEqual([0, 1, 2])
  })

  it('plans eight-minute chunks with no gap', () => {
    const plan = chunkPlan(1000)
    expect(plan).toEqual([{ start: 0, end: 480 }, { start: 480, end: 960 }, { start: 960, end: 1000 }])
    expect(plan[0].end).toBe(plan[1].start)
    expect(chunkPlan(0)).toEqual([])
    expect(chunkPlan(CHUNK_SECONDS)).toEqual([{ start: 0, end: 480 }])
  })

  it('splits only past the upload limit', () => {
    expect(needsSplit({ size: MAX_UPLOAD_BYTES })).toBe(false)
    expect(needsSplit({ size: MAX_UPLOAD_BYTES + 1 })).toBe(true)
    expect(needsSplit(null)).toBe(false)
  })
})

describe('word diff', () => {
  it('finds one changed word', () => {
    const ops = diffWords('انا رحت المدرسه امبارح', 'أنا رحت المدرسة امبارح')
    const added = ops.filter((o) => o.type === 'add').map((o) => o.text)
    const removed = ops.filter((o) => o.type === 'del').map((o) => o.text)
    expect(added).toEqual(['أنا', 'المدرسة'])
    expect(removed).toEqual(['انا', 'المدرسه'])
    expect(diffSummary(ops)).toEqual({ added: 2, removed: 2, changed: 4 })
  })

  it('returns nothing changed for identical text', () => {
    const ops = diffWords('نفس الكلام', 'نفس الكلام')
    expect(ops).toEqual([{ type: 'same', text: 'نفس الكلام' }])
    expect(diffSummary(ops).changed).toBe(0)
  })

  it('adds and removes at the edges', () => {
    const ops = diffWords('كلمة', 'كلمة جديدة')
    expect(ops[ops.length - 1]).toEqual({ type: 'add', text: 'جديدة' })
    const back = diffWords('كلمة زيادة', 'كلمة')
    expect(back[back.length - 1]).toEqual({ type: 'del', text: 'زيادة' })
  })

  it('handles empty sides', () => {
    expect(diffWords('', 'نص')).toEqual([{ type: 'add', text: 'نص' }])
    expect(diffWords('نص', '')).toEqual([{ type: 'del', text: 'نص' }])
  })
})

describe('text helpers', () => {
  it('reads the language from the letters', () => {
    expect(guessLanguage('الكلام ده عربي')).toBe('ar')
    expect(guessLanguage('this is English')).toBe('en')
    expect(guessLanguage('عربي with English')).toBe('ar')
    expect(guessLanguage('12345')).toBe('')
  })

  it('strips a code fence and a label', () => {
    expect(stripFences('```\nالنص\n```')).toBe('النص')
    expect(stripFences('النص المصحح: كلام')).toBe('كلام')
    expect(stripFences('  كلام  ')).toBe('كلام')
  })

  it('asks for a correction without a rewrite', () => {
    const prompt = correctionPrompt('نص', 'ar')
    expect(prompt).toContain('من غير ما تغيّر المعنى')
    expect(prompt).toContain('نص')
    expect(correctionPrompt('text', 'en')).toContain('without changing the meaning')
  })

  it('replaces a spoken word everywhere it appears', () => {
    const out = replaceWords('قال محمد ان محمد جاي', 'محمد', 'أحمد')
    expect(out.count).toBe(2)
    expect(out.text).toBe('قال أحمد ان أحمد جاي')
  })

  it('does not replace inside a longer word', () => {
    const out = replaceWords('المقال جميل', 'قال', 'كتب')
    expect(out.count).toBe(0)
    expect(out.text).toBe('المقال جميل')
  })

  it('falls back to a plain replace when the boundaries miss', () => {
    const out = replaceWords('الكلمة دي', 'كلمة', 'جملة')
    expect(out.count).toBe(1)
    expect(out.text).toBe('الجملة دي')
  })

  it('keeps speech punctuation out of the replacement', () => {
    expect(spokenWord('أحمد.')).toBe('أحمد')
    expect(spokenWord('  محمد ؟ ')).toBe('محمد')
    expect(spokenWord('')).toBe('')
  })

  it('builds a safe file name', () => {
    expect(exportName('اجتماع/الإدارة', 'srt')).toBe('اجتماع-الإدارة.srt')
    expect(exportName('', 'txt')).toBe('transcript.txt')
  })

  it('accepts the formats the engines take', () => {
    expect(isAudioFile({ name: 'a.mp3', type: '' })).toBe(true)
    expect(isAudioFile({ name: 'voice.m4a', type: 'audio/x-m4a' })).toBe(true)
    expect(isAudioFile({ name: 'clip.webm', type: 'video/webm' })).toBe(true)
    expect(isAudioFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false)
    expect(isAudioFile(null)).toBe(false)
  })

  it('cleans a file name into a title', () => {
    expect(cleanName('meeting_recording.m4a')).toBe('meeting recording')
    expect(cleanName('/tmp/اجتماع-النهاردة.mp3')).toBe('اجتماع النهاردة')
  })

  it('computes a clamped percentage', () => {
    expect(percent(5, 10)).toBe(50)
    expect(percent(20, 10)).toBe(100)
    expect(percent(1, 0)).toBe(0)
  })
})

describe('audio maths', () => {
  it('mixes channels down', () => {
    const mono = toMono([new Float32Array([1, 0, -1]), new Float32Array([0, 1, 1])])
    expect(Array.from(mono)).toEqual([0.5, 0.5, 0])
    expect(toMono([]).length).toBe(0)
  })

  it('resamples to the length the new rate needs', () => {
    const input = new Float32Array(1600).fill(0.5)
    const out = resample(input, 16000, 8000)
    expect(out.length).toBe(800)
    expect(out[0]).toBeCloseTo(0.5, 5)
    expect(resample(input, 16000, 16000)).toBe(input)
  })

  it('writes a 16-bit mono wav header', () => {
    const buffer = encodeWav(new Float32Array([0, 0.5, -0.5]), 16000)
    const view = new DataView(buffer)
    const tag = (off, len) => String.fromCharCode(...new Uint8Array(buffer, off, len))
    expect(tag(0, 4)).toBe('RIFF')
    expect(tag(8, 4)).toBe('WAVE')
    expect(tag(36, 4)).toBe('data')
    expect(view.getUint16(22, true)).toBe(1)
    expect(view.getUint32(24, true)).toBe(16000)
    expect(view.getUint16(34, true)).toBe(16)
    expect(buffer.byteLength).toBe(44 + 6)
    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(46, true)).toBe(16383)
  })
})
