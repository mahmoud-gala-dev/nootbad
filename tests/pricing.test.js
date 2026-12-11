import { describe, it, expect } from 'vitest'
import { priceQuote, quoteLines, roundUpTo, money } from '../src/pricing.js'
import { buildDailyReport } from '../src/dailyreport.js'

describe('freelance pricing', () => {
  it('grosses the price up so cost plus margin survives fee and tax', () => {
    // 10h * 150 = 1500 cost, +20% margin = 1800 target, 20% fee leaves 2250
    const q = priceQuote({ hours: 10, rate: 150, commission: 20, tax: 0, margin: 20 })
    expect(q.ok).toBe(true)
    expect(q.cost).toBe(1500)
    expect(Math.round(q.price)).toBe(2250)
    expect(Math.round(q.net)).toBe(1800)
    expect(Math.round(q.perHour)).toBe(180)
  })

  it('takes tax off the same price', () => {
    const q = priceQuote({ hours: 1, rate: 100, commission: 10, tax: 10, margin: 0 })
    expect(Math.round(q.price)).toBe(125)
    expect(Math.round(q.fee)).toBe(13)
    expect(Math.round(q.taxes)).toBe(13)
    expect(Math.round(q.net)).toBe(100)
  })

  it('prefers a fixed project price over hours when given', () => {
    const q = priceQuote({ hours: 10, rate: 150, fixed: 2000, extras: 100, commission: 0, tax: 0, margin: 0 })
    expect(q.cost).toBe(2100)
    expect(q.price).toBe(2100)
  })

  it('refuses impossible numbers instead of inventing a price', () => {
    expect(priceQuote({}).ok).toBe(false)
    expect(priceQuote({ hours: 1, rate: 100, commission: 60, tax: 40 }).ok).toBe(false)
  })

  it('rounds up to a step when asked', () => {
    expect(roundUpTo(2246, 50)).toBe(2250)
    expect(roundUpTo(0, 5)).toBe(0)
    const q = priceQuote({ hours: 1, rate: 100, commission: 0, tax: 0, margin: 0, round: 50 })
    expect(q.price).toBe(100)
  })

  it('writes a quote the user can paste', () => {
    const q = priceQuote({ hours: 2, rate: 100, commission: 20, margin: 0 })
    const text = quoteLines(q, { currency: 'EGP' })
    expect(text).toContain('سعر العميل')
    expect(text).toContain('EGP')
    expect(money(2500, { currency: 'EGP' })).toBe('2,500 EGP')
  })
})

describe('daily report', () => {
  const rows = {
    day: '2026-12-11',
    hours: [{ start: '09:00', finish: '13:00', minutes: 210, task: 'مراجعة كود' }],
    notes: [{ title: 'ملاحظة أ' }],
    media: [{ kind: 'image', name: 'shot.png' }],
    links: [{ title: 'مقال', url: 'https://x.test' }],
    sessions: [{ title: 'جلسة العمل' }],
  }

  it('sums the hours and lists what was recorded', () => {
    const r = buildDailyReport(rows)
    expect(r).toContain('تقرير يوم 2026-12-11')
    expect(r).toContain('09:00–13:00')
    expect(r).toContain('3 ساعة و30 دقيقة')
    expect(r).toContain('ملاحظة: ملاحظة أ')
    expect(r).toContain('shot.png')
    expect(r).toContain('جلسة: جلسة العمل')
  })

  it('says so plainly on an empty day', () => {
    const r = buildDailyReport({ day: '2026-12-11' })
    expect(r).toContain('مفيش ساعات متسجلة')
    expect(r).toContain('مفيش حاجة اتسجلت النهاردة')
  })

  it('speaks English when asked', () => {
    expect(buildDailyReport({ ...rows, lang: 'en' })).toContain('Daily report 2026-12-11')
  })
})
