import { useQuery } from '@tanstack/react-query'

export type Species = 'CAT' | 'DOG' | 'OTHER'
export type Gender = 'MALE' | 'FEMALE' | 'UNKNOWN'
export interface NewPet {
  name: string
  species: Species
  ageMonths: number
  description: string
  shelter: string
  targetAmount: number
  city?: string | null
  breed?: string | null
  gender?: Gender
  photoUrl?: string | null
}
export interface Pet extends NewPet {
  id: number
  photoUrl: string
  status: 'ACTIVE' | 'COMPLETED'
  collectedAmount: number
  remainingAmount: number
  progressPercent: number
  spentAmount: number
  balance: number
  interestCount: number
  createdAt: string
}
export type DonationInput = {
  petId: number
  amount: number
  donorName?: string
  anonymous: boolean
  comment?: string
}
export type Donation = DonationInput & { id: number; createdAt: string }
export const categories = {
  FOOD: 'Корм',
  MEDICINE: 'Лечение',
  SHELTER: 'Содержание',
  TRANSPORT: 'Транспорт',
  HYGIENE: 'Гигиена',
  OTHER: 'Другое',
} as const
export type ExpenseInput = {
  petId: number
  amount: number
  category: keyof typeof categories
  title: string
  receiptUrl?: string | null
}
export type Expense = ExpenseInput & {
  id: number
  description: string | null
  receiptUrl: string | null
  spentAt: string
}
export type Report = {
  currency: 'BYN'
  totalCollected: number
  totalSpent: number
  balance: number
  completedCount: number
  pets: Pet[]
  expenses: Expense[]
}

export type User = { id: number; login: string; admin: boolean }
export type Identity = { user: User | null; ownedPetIds: number[] }
export const guest: Identity = { user: null, ownedPetIds: [] }
export type Submission = {
  id: number
  applicant: string
  pet: NewPet
  state: 'PENDING' | 'APPROVED' | 'REJECTED'
  petId: number | null
  submittedAt: string
  reviewedAt: string | null
}
export class ApiError extends Error {
  fields: Record<string, string>
  constructor(message: string, fields: Record<string, string> = {}) {
    super(message)
    this.fields = fields
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    const headers = new Headers(init.headers)
    headers.set('X-Pet-Client', 'web')
    response = await fetch('/api' + url, {
      signal: AbortSignal.timeout(12000),
      credentials: 'same-origin',
      ...init,
      headers,
    })
  } catch {
    throw new ApiError('Сервер не отвечает. Проверь подключение и повтори попытку.')
  }
  if (response.status === 204) return undefined as T
  if (response.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new Event('pmp:expired'))
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw new ApiError(data?.message || 'Не удалось загрузить данные. Попробуй ещё раз.', data?.fields)
  return data as T
}

export const api = {
  identity: () => request<Identity>('/auth/session'),
  requests: (admin: boolean) => request<Submission[]>(admin ? '/admin/pet-requests' : '/pet-requests/mine'),
  pet: (id: number) => request<Pet>('/pets/' + id),
  pets: () => request<Pet[]>('/pets'),
  report: () => request<Report>('/stats'),
  history: () => request<Donation[]>('/donations'),
  submit: <T>(path: string, data?: unknown, key?: string) =>
    request<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    }),
}

export const usePets = () => useQuery({ queryKey: ['pets'], queryFn: api.pets, refetchInterval: 5000 })
export const useReport = () =>
  useQuery({ queryKey: ['report'], queryFn: api.report, refetchInterval: 5000 })

export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
