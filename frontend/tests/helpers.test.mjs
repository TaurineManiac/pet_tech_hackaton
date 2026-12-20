import { test } from 'node:test'
import assert from 'node:assert/strict'
import { age, amount, errorText, filterList, initialFilters, money } from '../src/helpers.ts'
import { ApiError } from '../src/api.ts'

const pets = [
  {
    id: 3,
    name: 'Боня',
    shelter: 'Друг',
    city: 'Минск',
    ageMonths: 24,
    species: 'DOG',
    status: 'ACTIVE',
    remainingAmount: 10,
  },
  {
    id: 2,
    name: 'Марс',
    shelter: 'Лапки',
    city: 'Брест',
    ageMonths: 84,
    species: 'CAT',
    status: 'COMPLETED',
    remainingAmount: 0,
  },
  {
    id: 1,
    name: 'Финик',
    shelter: 'Друг',
    city: 'Гродно',
    ageMonths: 11,
    species: 'OTHER',
    status: 'ACTIVE',
    remainingAmount: 5.01,
  },
]
const ids = (fields) => filterList(pets, { ...initialFilters, ...fields }).map((p) => p.id)

test('BYN принимает точку и запятую, сохраняет копейки и форматирует по-русски', () => {
  assert.equal(amount(' 1,05 '), 1.05)
  assert.equal(amount('0.01'), 0.01)
  assert.equal(amount('9999999999.99'), 9999999999.99)
  assert.equal(money(12.5), '12,50\u00a0BYN')
})
test('Лишние знаки, экспоненты и отрицательные суммы отбрасываются', () => {
  for (const s of ['0.001', '1e3', '-2', '12 BYN', '', '0,', 'Infinity', '99999999999'])
    assert.ok(Number.isNaN(amount(s)), s)
})
test('Возраст учитывает склонение и неполный год', () => {
  assert.deepEqual([0, 5, 12, 18, 24, 60, 132, 252].map(age), [
    'Меньше месяца',
    '5 мес.',
    '1 год',
    '1 год 6 мес.',
    '2 года',
    '5 лет',
    '11 лет',
    '21 год',
  ])
})
test('Подбор включает точный остаток и исключает завершённые сборы', () => {
  assert.deepEqual(ids({ budget: 10 }), [3, 1])
  assert.deepEqual(ids({ budget: 5.01 }), [1])
  assert.deepEqual(ids({ budget: 5 }), [])
})
test('Возрастные группы включают пограничные значения', () => {
  assert.deepEqual(ids({ age: 'baby' }), [1])
  assert.deepEqual(ids({ age: 'adult' }), [3])
  assert.deepEqual(ids({ age: 'older' }), [2])
})
test('Фильтры по городу, виду, бюджету и тексту работают вместе', () => {
  assert.deepEqual(ids({ query: '  дрУг  ', city: 'Минск', species: 'DOG', budget: 10 }), [3])
  assert.deepEqual(ids({ state: 'COMPLETED', budget: 10 }), [])
  assert.deepEqual(ids({ query: 'фиН' }), [1])
})
test('Сортировка оставляет исходные данные без изменений', () => {
  assert.deepEqual(ids({ sort: 'near' }), [1, 3, 2])
  assert.deepEqual(ids({ sort: 'oldest' }), [1, 2, 3])
  assert.deepEqual(ids({ sort: 'young' }), [1, 3, 2])
  assert.deepEqual(ids({}), [3, 2, 1])
})
test('Ответ API отдаёт пользователю пояснение для ошибочного поля', () => {
  assert.equal(
    errorText(new ApiError('Некорректный запрос', { amount: 'Слишком большая сумма' })),
    'Слишком большая сумма',
  )
})
