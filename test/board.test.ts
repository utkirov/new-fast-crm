import { describe, it, expect } from 'vitest'
import { statusMoveError } from '../app/utils/order'

/**
 * Правило переноса карточки на доске. Оно дублирует серверную проверку
 * в server/api/orders/[id]/status.patch.ts — сервер остаётся защитой,
 * а это объясняет отказ до запроса.
 */
describe('Доска: куда можно двигать заказ', () => {
  const CODES = [10, 20, 30, 40]
  const asManager = (from: number, to: number) => statusMoveError(CODES, from, to, false)
  const asDirector = (from: number, to: number) => statusMoveError(CODES, from, to, true)

  it('шаг вперёд разрешён любому, кто вообще двигает статусы', () => {
    expect(asManager(10, 20)).toBeNull()
    expect(asManager(20, 30)).toBeNull()
    expect(asManager(30, 40)).toBeNull()
  })

  it('шаг назад разрешён только директору', () => {
    expect(asManager(20, 10)).toMatch(/только директор/)
    expect(asManager(40, 30)).toMatch(/только директор/)
    expect(asDirector(20, 10)).toBeNull()
    expect(asDirector(40, 30)).toBeNull()
  })

  it('через ступень нельзя никому, даже директору', () => {
    expect(asManager(10, 30)).toMatch(/на один шаг/)
    expect(asDirector(10, 40)).toMatch(/на один шаг/)
    expect(asDirector(40, 10)).toMatch(/на один шаг/)
  })

  it('перенос в ту же колонку — не ошибка, просто ничего не делаем', () => {
    expect(asManager(20, 20)).toBeNull()
    expect(asDirector(10, 10)).toBeNull()
  })

  it('неизвестный статус отказом не считается — его отклонит сервер', () => {
    expect(asManager(20, 99)).toBeNull()
    expect(asManager(99, 20)).toBeNull()
  })

  it('соседство берётся из справочника, а не из разницы кодов', () => {
    // Когда «В работе» разделят на 20 дизайн, 22 печать и 25 постпечать,
    // соседними станут 20→22 и 22→25, а 20→25 перестанет быть шагом.
    const withStages = [10, 20, 22, 25, 30, 40]
    expect(statusMoveError(withStages, 20, 22, false)).toBeNull()
    expect(statusMoveError(withStages, 22, 25, false)).toBeNull()
    expect(statusMoveError(withStages, 20, 25, false)).toMatch(/на один шаг/)
    // А 30→40 остаётся шагом, хотя разница кодов те же десять.
    expect(statusMoveError(withStages, 30, 40, false)).toBeNull()
  })
})
