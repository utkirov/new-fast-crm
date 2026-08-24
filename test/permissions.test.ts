import { describe, it, expect } from 'vitest'
import { canSeeFinance, financeView } from '../server/utils/auth'
import { navFor } from '../shared/types'

describe('Фаза 0, сценарий 2: разделы и данные различаются по ролям', () => {
  it('менеджер не видит «Сводку» и «Настройки»', () => {
    const paths = navFor('manager').map(i => i.path)
    expect(paths).toEqual(['/orders', '/clients', '/price'])
  })

  it('финансист видит «Сводку», но не «Настройки»', () => {
    const paths = navFor('finance').map(i => i.path)
    expect(paths).toContain('/summary')
    expect(paths).not.toContain('/settings')
  })

  it('директор видит все разделы', () => {
    expect(navFor('director')).toHaveLength(5)
  })

  it('расходы и прибыль доступны только директору и финансисту', () => {
    expect(canSeeFinance('director')).toBe(true)
    expect(canSeeFinance('finance')).toBe(true)
    expect(canSeeFinance('manager')).toBe(false)
  })

  it('менеджеру отдаётся представление без spent и profit', () => {
    expect(financeView('manager')).toBe('order_finance_public')
    expect(financeView('director')).toBe('order_finance')
    expect(financeView('finance')).toBe('order_finance')
  })
})
