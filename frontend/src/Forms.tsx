import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Heart, House, Info, MapPin, PawPrint } from 'lucide-react'
import {
  api,
  categories,
  newKey,
  useReport,
  type Donation,
  type DonationInput,
  type Expense,
  type ExpenseInput,
  type Gender,
  type NewPet,
  type Pet,
  type Species,
  type Submission,
} from './api'
import { age, amount, errorText, money, readSaved, saveLocal, species } from './helpers'
import { Dialog, Fave, Funding, Photo } from './ui'

export type Popup =
  | { type: 'pet'; pet: Pet }
  | { type: 'donate'; pet: Pet; exact: boolean }
  | { type: 'add' }
  | { type: 'expense' }
  | { type: 'help' }
  | { type: 'thanks'; pet: Pet; amount: number }
type Close = { close: () => void }
type Show = { show: (p: Popup) => void }
type Notify = { notify: (s: string) => void }

function usePost<TInput, TResult>(path: string, onSuccess: (data: TResult) => void) {
  const query = useQueryClient()
  const key = useRef({ body: '', key: '' })
  return useMutation({
    mutationFn: (payload: TInput) => {
      const body = JSON.stringify(payload)
      if (key.current.body !== body) key.current = { key: newKey(), body }
      return api.submit<TResult>(path, payload, key.current.key)
    },
    onSuccess: (data) => {
      if (path === '/pets') {
        const pet = data as Pet
        query.setQueryData<Pet[]>(['pets'], (current) => [
          pet,
          ...(current ?? []).filter((x) => x.id !== pet.id),
        ])
      }
      onSuccess(data)
    },
    onSettled: () => {
      void query.invalidateQueries()
    },
    retry: false,
  })
}

function formString(form: FormData, key: string) {
  return String(form.get(key) || '').trim()
}
function Failure({ reason }: { reason: unknown }) {
  return reason ? (
    <div role="alert" className="error">
      {typeof reason === 'string' ? reason : errorText(reason)}
    </div>
  ) : null
}

export function AddPet({
  show,
  close,
  notify,
  admin,
  submitted,
}: Show & Close & Notify & { admin: boolean; submitted: () => void }) {
  const [error, setError] = useState('')
  const [ageUnit, unit] = useState('years')
  const save = usePost<NewPet, Pet | Submission>(admin ? '/pets' : '/pet-requests', (result) => {
    if ('state' in result) {
      submitted()
      return
    }
    show({ type: 'pet', pet: result })
    notify('Питомец появился в каталоге')
  })
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (save.isPending) return
    const form = new FormData(e.currentTarget)
    const val = (k: string) => formString(form, k)
    const optional = (k: string) => val(k) || undefined
    const targetAmount = amount(val('target'))
    if (!val('name') || !val('shelter') || !val('description'))
      return setError('Заполни имя, приют и описание.')
    if (!(targetAmount > 0)) return setError('Укажи цель от 0,01 BYN с точностью до копеек.')
    if (val('photo') && !/^https:\/\//i.test(val('photo')))
      return setError('Для фото нужна ссылка с https:// или оставь поле пустым.')
    const ageMonths = Number(val('age')) * (ageUnit === 'years' ? 12 : 1)
    if (!Number.isSafeInteger(ageMonths) || ageMonths < 0) return setError('Укажи возраст целым числом.')
    setError('')
    save.mutate({
      name: val('name'),
      species: val('species') as Species,
      ageMonths,
      gender: val('gender') as Gender,
      description: val('description'),
      shelter: val('shelter'),
      city: optional('city'),
      breed: optional('breed'),
      photoUrl: optional('photo'),
      targetAmount,
    })
  }
  return (
    <Dialog label="Добавить питомца" close={close} busy={save.isPending}>
      <form className="modal-body" onSubmit={submit}>
        <h2>Добавить питомца</h2>
        {!admin && (
          <p className="hint">
            Питомец появится в каталоге после проверки. Статус анкеты будет в разделе «Мои заявки».
          </p>
        )}
        <div className="pair">
          <label>
            Имя
            <input name="name" placeholder="Боня" required maxLength={80} />
          </label>
          <label>
            Вид
            <select name="species" defaultValue="DOG">
              {Object.entries(species).map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="pair">
          <div className="age-field">
            <label htmlFor="age">Возраст</label>
            <div className="combined">
              <input
                id="age"
                name="age"
                type="number"
                inputMode="numeric"
                min="0"
                max="9999"
                placeholder="2"
                required
              />
              <select value={ageUnit} onChange={(e) => unit(e.target.value)} aria-label="Единица возраста">
                <option value="years">лет</option>
                <option value="months">мес.</option>
              </select>
            </div>
          </div>
          <label>
            Пол
            <select name="gender">
              <option value="UNKNOWN">Не указан</option>
              <option value="MALE">Мальчик</option>
              <option value="FEMALE">Девочка</option>
            </select>
          </label>
        </div>
        <div className="pair">
          <label>
            Приют
            <input name="shelter" placeholder="Друг" maxLength={120} required />
          </label>
          <label>
            Город <em>необязательно</em>
            <input name="city" placeholder="Минск" maxLength={100} />
          </label>
        </div>
        <label>
          Описание и цель сбора
          <textarea
            name="description"
            placeholder="Расскажи о питомце и на что нужна помощь"
            maxLength={2000}
            required
            rows={3}
          />
        </label>
        <div className="pair">
          <label>
            Цель, BYN
            <input name="target" inputMode="decimal" placeholder="50" maxLength={13} required />
          </label>
          <label>
            Порода <em>необязательно</em>
            <input name="breed" placeholder="Метис" maxLength={100} />
          </label>
        </div>
        <label>
          Ссылка на фото <em>необязательно</em>
          <input name="photo" type="url" placeholder="https://…" maxLength={500} />
        </label>
        <Failure reason={error || save.error} />
        <button type="submit" disabled={save.isPending} className="button yellow">
          {save.isPending ? 'Сохраняем…' : admin ? 'Добавить в каталог' : 'Отправить на проверку'}{' '}
          <ArrowRight size={18} />
        </button>
      </form>
    </Dialog>
  )
}

export function Detail({
  original,
  show,
  close,
  selected,
  toggle,
  exact,
  owns,
}: { original: Pet; owns: boolean; exact: boolean; selected: boolean; toggle: () => void } & Show & Close) {
  const query = useQueryClient()
  const { data: pet = original, isError } = useQuery({
    queryKey: ['pet', original.id],
    queryFn: () => api.pet(original.id),
    initialData: original,
    refetchOnMount: 'always',
    refetchInterval: 5000,
  })
  const storage = 'adopt:' + pet.id + ':' + pet.createdAt
  const [sent, setSent] = useState<boolean>(() => readSaved(storage, false) && pet.interestCount > 0)
  const [key] = useState(() => readSaved<string>(storage + ':key', newKey()))
  const request = useMutation({
    mutationFn: () => api.submit('/pets/' + pet.id + '/interest', undefined, key),
    onSuccess: () => {
      saveLocal(storage, true)
      saveLocal(storage + ':key', key)
      setSent(true)
      void query.invalidateQueries()
    },
  })
  return (
    <Dialog label={'Карточка · ' + pet.name} wide close={close} busy={request.isPending}>
      <div className="detail">
        <div className="detail-photo">
          <Photo pet={pet} eager />
          <Fave name={pet.name} selected={selected} toggle={toggle} />
        </div>
        <div className="modal-body detail-info">
          <div>
            <h2>{pet.name}</h2>
            <p className="meta">
              {[
                pet.species === 'OTHER' && pet.breed ? '' : species[pet.species],
                age(pet.ageMonths),
                pet.gender === 'FEMALE' ? 'Девочка' : pet.gender === 'MALE' ? 'Мальчик' : '',
                pet.breed,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="shelter">
            <MapPin size={18} /> Приют «{pet.shelter}»{pet.city && ', ' + pet.city}
          </div>
          <p className="story">{pet.description}</p>
          <Funding pet={pet} />
          {isError && (
            <p role="alert" className="error">
              Не удалось обновить информацию о питомце.
            </p>
          )}
          {owns && (
            <div className="info">
              <House size={17} />
              <span>
                Твоя публикация. Отметок «Забрать в семью» — {pet.interestCount}. Свой сбор нельзя
                пополнить.
              </span>
            </div>
          )}
          {owns && pet.remainingAmount > 0 ? null : pet.remainingAmount > 0 ? (
            <button className="button yellow" onClick={() => show({ type: 'donate', pet, exact })}>
              {exact ? 'Внести ' + money(pet.remainingAmount) : 'Помочь'} <Heart size={18} />
            </button>
          ) : (
            <p className="complete">
              <Check size={19} /> Сбор закрыт
            </p>
          )}
          {!owns && (
            <>
              <button
                className="button soft"
                onClick={() => request.mutate()}
                disabled={sent || request.isPending}
              >
                {sent ? <Check size={18} /> : <House size={18} />}
                {sent ? 'Интерес отмечен' : request.isPending ? 'Сохраняем…' : 'Забрать в семью'}
              </button>
              <p className="hint">
                {sent
                  ? 'Спасибо! Мы сохранили отметку. В демоверсии контакты приюту не передаются.'
                  : 'Кнопка отметит твой интерес. Питомец продолжит искать дом.'}
              </p>
              <Failure reason={request.error} />
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}

export function Donate({ pet: initial, exact, show, close }: { pet: Pet; exact: boolean } & Show & Close) {
  const { data: pet = initial } = useQuery({
    queryKey: ['pet', initial.id],
    queryFn: () => api.pet(initial.id),
    refetchOnMount: 'always',
    initialData: initial,
    refetchInterval: 5000,
  })
  const [value, set] = useState(String(exact ? pet.remainingAmount : Math.min(10, pet.remainingAmount)))
  const [anonymous, toggle] = useState(false)
  const [error, setError] = useState('')
  const query = useQueryClient()
  const save = usePost<DonationInput, Donation>('/donations', (result) => {
    query.setQueryData<Pet[]>(['pets'], (current) =>
      current?.map((p) => {
        if (p.id !== pet.id) return p
        const collectedAmount = Math.round((pet.collectedAmount + result.amount) * 100) / 100
        const remainingAmount = Math.max(0, Math.round((pet.remainingAmount - result.amount) * 100) / 100)
        return {
          ...p,
          collectedAmount,
          remainingAmount,
          progressPercent: (collectedAmount * 100) / pet.targetAmount,
          status: remainingAmount === 0 ? 'COMPLETED' : 'ACTIVE',
        }
      }),
    )
    show({ type: 'thanks', pet, amount: result.amount })
  })
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (save.isPending) return
    const form = new FormData(e.currentTarget)
    const sum = amount(value)
    const donorName = formString(form, 'donor')
    if (!(sum > 0)) return setError('Укажи сумму от 0,01 BYN с точностью до копеек.')
    if (sum > pet.remainingAmount)
      return setError('Осталось собрать только ' + money(pet.remainingAmount) + '.')
    if (!anonymous && !donorName) return setError('Укажи имя или выбери анонимный взнос.')
    setError('')
    save.mutate({
      petId: pet.id,
      amount: sum,
      anonymous,
      donorName: anonymous ? undefined : donorName,
      comment: formString(form, 'comment') || undefined,
    })
  }
  return (
    <Dialog label="Помочь питомцу" close={close} busy={save.isPending}>
      <form className="modal-body" onSubmit={submit}>
        <h2>Помочь питомцу</h2>
        <button
          className="pet-small"
          disabled={save.isPending}
          type="button"
          onClick={() => show({ type: 'pet', pet })}
        >
          <span className="thumb">
            <Photo pet={pet} />
          </span>
          <span>
            <strong>{pet.name}</strong>
            <small>До цели {money(pet.remainingAmount)}</small>
          </span>
          <ArrowRight size={18} />
        </button>
        <div>
          <label>
            Сумма, BYN
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={value}
              onChange={(e) => set(e.target.value)}
              maxLength={13}
              required
            />
          </label>
          <div className="suggestions">
            {[5, 10, 25]
              .filter((n) => n < pet.remainingAmount)
              .map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={amount(value) === n}
                  onClick={() => set(String(n))}
                >
                  {n} BYN
                </button>
              ))}
            <button
              type="button"
              aria-pressed={amount(value) === pet.remainingAmount}
              onClick={() => set(String(pet.remainingAmount))}
            >
              Закрыть сбор
            </button>
          </div>
        </div>
        {!anonymous && (
          <label>
            Твоё имя
            <input name="donor" placeholder="Имя для истории взносов" required maxLength={100} />
          </label>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={anonymous} onChange={(e) => toggle(e.target.checked)} /> Помочь
          анонимно
        </label>
        <label>
          Комментарий <em>необязательно</em>
          <input name="comment" placeholder="Публичное пожелание" maxLength={500} />
        </label>
        <div className="info">
          <Info size={17} />
          Тестовый взнос. Деньги не спишутся.
        </div>
        <Failure reason={error || save.error} />
        <button type="submit" className="button yellow" disabled={save.isPending || !pet.remainingAmount}>
          {!pet.remainingAmount
            ? 'Сбор уже закрыт'
            : save.isPending
              ? 'Сохраняем…'
              : 'Помочь' + (amount(value) > 0 ? ' на ' + money(amount(value)) : '')}
        </button>
      </form>
    </Dialog>
  )
}

export function Thanks({ pet, value, close, home }: { pet: Pet; value: number; home: () => void } & Close) {
  return (
    <Dialog label="Взнос сохранён" close={close}>
      <div className="modal-body thanks">
        <div>
          <img src="/images/capybara.webp" alt="Капибара даёт лапу" />
        </div>
        <h2>{value === pet.remainingAmount ? 'Сбор закрыт!' : 'Спасибо за помощь!'}</h2>
        <p>
          В отчёте уже есть твой взнос в сбор «{pet.name}» на {money(value)}. Деньги не списывались.
        </p>
        <a className="button yellow" href="#report" onClick={close}>
          Открыть отчёт <ArrowRight size={18} />
        </a>
        <a className="button soft" href="#pets" onClick={home}>
          <ArrowLeft size={18} />К питомцам
        </a>
      </div>
    </Dialog>
  )
}

export function AddExpense({ close, notify }: Close & Notify) {
  const { data } = useReport()
  const available = (data?.pets ?? []).filter((p) => p.balance > 0)
  const [id, choose] = useState(available[0]?.id)
  const pet = available.find((p) => p.id === id)
  const [error, fail] = useState('')
  const save = usePost<ExpenseInput, Expense>('/expenses', () => {
    close()
    notify('Расход добавлен в отчёт')
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pet || save.isPending) return
    const form = new FormData(event.currentTarget)
    const sum = amount(formString(form, 'amount'))
    const title = formString(form, 'title')
    if (!(sum > 0) || sum > pet.balance) return fail('Укажи сумму от 0,01 до ' + money(pet.balance) + '.')
    if (!title) return fail('Укажи, на что потратили деньги.')
    fail('')
    const receiptUrl = formString(form, 'receipt') || undefined
    if (receiptUrl && !/^https:\/\//i.test(receiptUrl))
      return fail('Добавь ссылку на чек с https:// или оставь поле пустым.')
    save.mutate({
      petId: id,
      title,
      receiptUrl,
      category: formString(form, 'category') as ExpenseInput['category'],
      amount: sum,
    })
  }
  return (
    <Dialog label="Записать расход" close={close} busy={save.isPending}>
      <form className="modal-body" onSubmit={submit}>
        <h2>Записать расход</h2>
        <label>
          Питомец
          <select value={pet?.id ?? ''} onChange={(e) => choose(Number(e.target.value))}>
            {!pet && <option value="">Выбери питомца</option>}
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · доступно {money(p.balance)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Категория
          <select name="category">
            {Object.entries(categories).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Назначение
          <input placeholder="Например, корм на неделю" name="title" maxLength={120} required />
        </label>
        <label>
          Сумма, BYN
          <input name="amount" inputMode="decimal" placeholder="0,00" required maxLength={13} />
        </label>
        <label>
          Ссылка на чек <em>необязательно</em>
          <input name="receipt" type="url" placeholder="https://…" maxLength={500} />
        </label>
        <p className="info">
          <PawPrint size={18} />
          Расход изменит баланс. Прогресс сбора сохранится.
        </p>
        {!pet && <Failure reason="Выбери питомца с доступным остатком." />}
        <Failure reason={error || save.error} />
        <button className="button yellow" disabled={!pet || save.isPending}>
          {save.isPending ? 'Сохраняем…' : 'Записать расход'}
        </button>
      </form>
    </Dialog>
  )
}
