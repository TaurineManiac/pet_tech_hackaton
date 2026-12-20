import { ApiError, type Pet, type Species } from './api.ts'

export const species: Record<Species, string> = { DOG: 'Собака', CAT: 'Кошка', OTHER: 'Другое' }
const number = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: 'stripIfInteger',
})
export function money(value: number) {
  return number.format(value) + ' BYN'
}
export function amount(value: string) {
  return /^\d{1,10}([.,]\d{1,2})?$/.test(value.trim()) ? Number(value.replace(',', '.')) : NaN
}
export function age(months: number) {
  if (months === 0) return 'Меньше месяца'
  if (months < 12) return months + ' мес.'
  const years = Math.floor(months / 12)
  const suffix =
    years % 100 >= 11 && years % 100 <= 14
      ? 'лет'
      : years % 10 === 1
        ? 'год'
        : [2, 3, 4].includes(years % 10)
          ? 'года'
          : 'лет'
  return years + ' ' + suffix + (months % 12 ? ' ' + (months % 12) + ' мес.' : '')
}
export function errorText(error: unknown) {
  if (error instanceof ApiError) return Object.values(error.fields)[0] || error.message
  return 'Произошла ошибка. Повтори попытку.'
}
export function dateLabel(date: string) {
  return new Date(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function readSaved<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('pmp:' + name) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function saveLocal(name: string, value: unknown) {
  try {
    localStorage.setItem('pmp:' + name, JSON.stringify(value))
  } catch {
    /* Storage may be unavailable in a private session. */
  }
}
export type Filters = {
  species: Species | 'ALL'
  query: string
  age: string
  city: string
  state: string
  budget: number | null
  sort: string
}
export const initialFilters: Filters = {
  species: 'ALL',
  query: '',
  age: '',
  city: '',
  state: '',
  budget: null,
  sort: 'latest',
}
export function filterList(pets: Pet[], filters: Filters) {
  const { species, query, age, city, state, budget, sort } = filters
  const result = pets.filter(
    (p) =>
      (species === 'ALL' || p.species === species) &&
      (!city || p.city === city) &&
      (!state || p.status === state) &&
      (!age ||
        (age === 'baby'
          ? p.ageMonths < 12
          : age === 'adult'
            ? p.ageMonths >= 12 && p.ageMonths < 84
            : p.ageMonths >= 84)) &&
      (!budget || (p.remainingAmount > 0 && p.remainingAmount <= budget)) &&
      [p.name, p.shelter, p.breed, p.city, p.description].some((field) =>
        field?.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')),
      ),
  )
  if (sort === 'near')
    result.sort((a, b) => (a.remainingAmount || Infinity) - (b.remainingAmount || Infinity))
  if (sort === 'young') result.sort((a, b) => a.ageMonths - b.ageMonths)
  if (sort === 'oldest') result.sort((a, b) => a.id - b.id)
  return result
}
