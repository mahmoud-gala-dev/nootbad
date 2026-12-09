import { describe, it, expect } from 'vitest'
import { normAr, matches, score } from '../src/text.js'

describe('Arabic search normalisation', () => {
  it('folds alef forms, ta marbuta, alef maqsura, tashkeel and tatweel', () => {
    const target = normAr('الأذكار')
    ;['الاذكار', 'الأذكار', 'الإذكار', 'الآذكار'].forEach((f) => expect(normAr(f)).toBe(target))
    expect(normAr('مُحَمَّد')).toBe(normAr('محمد'))
    expect(normAr('محمـــد')).toBe(normAr('محمد'))
    expect(normAr('مكتبه')).toBe(normAr('مكتبة'))
    expect(normAr('مصطفي')).toBe(normAr('مصطفى'))
  })

  it('matches a query written differently from the stored text', () => {
    expect(matches('الأذكار الصباحية والمسائية', 'اذكار')).toBe(true)
    expect(matches('خطة الإطلاق', 'اطلاق')).toBe(true)
    expect(matches('مراجعة التصميم مع الفريق', 'التصميم')).toBe(true)
    expect(matches('مراجعة التصميم مع الفريق', 'التسويق')).toBe(false)
  })

  it('scores a hit above a miss', () => {
    expect(score('الأذكار الصباحية', 'اذكار')).toBeGreaterThan(0)
    expect(score('ملاحظة فيها الاذكار', 'اذكار')).toBeGreaterThan(0)
    expect(score('ملاحظة ملهاش علاقة', 'اذكار')).toBe(0)
  })
})
