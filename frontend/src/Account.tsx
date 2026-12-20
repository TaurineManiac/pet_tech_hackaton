import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Eye,
  EyeOff,
  LogOut,
  PawPrint,
  Plus,
  ReceiptText,
  UserRound,
  X,
} from 'lucide-react'
import { api, guest, type Identity, type Submission, type User } from './api'
import { age, dateLabel, errorText, money, species } from './helpers'
import { Dialog, LoadError } from './ui'

type Notify = { notify: (message: string) => void }

export function SignIn({
  reason,
  close,
  done,
}: {
  reason: 'add' | 'donate' | 'account'
  close: () => void
  done: (session: Identity) => void
}) {
  const [signup, toggle] = useState(false)
  const [reveal, show] = useState(false)
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const title = signup ? 'Создать аккаунт' : 'Вход в pet my pet'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const login = String(data.get('login') ?? '').trim()
    const password = String(data.get('password') ?? '')
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(login))
      return fail('Для логина используй от 3 до 40 латинских букв, цифр или знаков . _ -')
    if (!password.trim() || password.length < 8 || new TextEncoder().encode(password).length > 72)
      return fail('Нужен пароль от 8 символов. Максимум 72 байта в UTF-8.')
    if (signup && password !== data.get('repeat'))
      return fail('Пароли не совпадают. Проверь повтор пароля.')
    pending(true)
    fail('')
    try {
      const identity = await api.submit<Identity>(signup ? '/auth/register' : '/auth/login', {
        login,
        password,
      })
      if (!identity.user) throw new Error()
      done(identity)
    } catch (e) {
      fail(errorText(e))
      pending(false)
    }
  }
  return (
    <Dialog label={title} close={close} busy={busy}>
      <form className="modal-body login-form" onSubmit={submit}>
        <div className="login-pic">
          <img src="/images/capybara.webp" alt="" />
        </div>
        <h2>{title}</h2>
        <p className="hint">
          {reason === 'add'
            ? 'После входа можно отправить анкету питомца на проверку.'
            : reason === 'donate'
              ? 'Для взноса нужен аккаунт. В отчёте можно остаться анонимным.'
              : 'В аккаунте можно добавлять питомцев, следить за заявками и поддерживать сборы.'}
        </p>
        <label>
          Логин
          <input
            name="login"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={40}
            placeholder="Например, volonter"
          />
        </label>
        <div className="pass">
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type={reveal ? 'text' : 'password'}
            name="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete={signup ? 'new-password' : 'current-password'}
            placeholder="От 8 символов"
          />
          <button
            type="button"
            aria-label={reveal ? 'Скрыть пароль' : 'Показать пароль'}
            onClick={() => show(!reveal)}
          >
            {reveal ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        {signup && (
          <label>
            Повтори пароль
            <input
              name="repeat"
              required
              type={reveal ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={72}
            />
          </label>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="button yellow" disabled={busy}>
          {busy ? 'Проверяем…' : signup ? 'Зарегистрироваться' : 'Войти'} <ArrowRight size={18} />
        </button>
        <button
          type="button"
          className="alt-login"
          disabled={busy}
          onClick={() => {
            toggle(!signup)
            show(false)
            fail('')
          }}
        >
          {signup ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
        </button>
      </form>
    </Dialog>
  )
}

const statusLabel = { PENDING: 'На проверке', APPROVED: 'Опубликовано', REJECTED: 'Отклонено' }
function ReviewRow({ entry, user, notify }: { entry: Submission; user: User } & Notify) {
  const client = useQueryClient()
  const [confirm, ask] = useState(false)
  const { pet } = entry
  const decision = useMutation({
    mutationFn: (action: 'approve' | 'reject') =>
      api.submit<Submission>('/admin/pet-requests/' + entry.id + '/' + action),
    onSuccess: (result) => {
      notify(result.state === 'APPROVED' ? 'Питомец появился в каталоге' : 'Заявка отклонена')
    },
    onSettled: () => {
      void client.invalidateQueries()
    },
  })
  return (
    <article className="review-row">
      <div className="review-title">
        <div>
          <h3>{pet.name}</h3>
          <p className="hint">
            {user.admin ? 'От ' + entry.applicant + ' · ' : ''}
            {dateLabel(entry.submittedAt)}
          </p>
        </div>
        <span className={'state ' + entry.state}>{statusLabel[entry.state]}</span>
      </div>
      <p className="meta">
        {[
          species[pet.species],
          age(pet.ageMonths),
          pet.gender === 'MALE' ? 'Мальчик' : pet.gender === 'FEMALE' ? 'Девочка' : '',
          pet.breed,
          'Приют «' + pet.shelter + '»',
          pet.city,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="submitted-story">{pet.description}</p>
      <div className="review-sum">
        <strong>Цель {money(pet.targetAmount)}</strong>
        {pet.photoUrl && (
          <a target="_blank" rel="noreferrer" href={pet.photoUrl}>
            Открыть фото
          </a>
        )}
      </div>
      {user.admin && (
        <>
          {decision.error && (
            <div className="error" role="alert">
              {errorText(decision.error)}
            </div>
          )}
          {confirm ? (
            <div className="review-controls">
              <span>Отклонить заявку?</span>
              <button className="button soft" onClick={() => ask(false)} disabled={decision.isPending}>
                Отмена
              </button>
              <button
                className="button reject"
                onClick={() => decision.mutate('reject')}
                disabled={decision.isPending}
              >
                Да, отклонить
              </button>
            </div>
          ) : (
            <div className="review-controls">
              <button
                className="button yellow"
                disabled={decision.isPending}
                onClick={() => decision.mutate('approve')}
              >
                <Check size={18} /> Опубликовать
              </button>
              <button className="button soft" disabled={decision.isPending} onClick={() => ask(true)}>
                <X size={17} /> Отклонить
              </button>
            </div>
          )}
        </>
      )}
    </article>
  )
}

export function Account({
  user,
  notify,
  add,
  loggedOut,
}: { user: User; add: () => void; loggedOut: () => void } & Notify) {
  const client = useQueryClient()
  const list = useQuery({
    queryKey: ['requests', user.id],
    queryFn: () => api.requests(user.admin),
    refetchInterval: 5000,
    retry: false,
  })
  const logout = useMutation({
    mutationFn: () => api.submit<void>('/auth/logout'),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: ['identity'] })
      client.setQueryData(['identity'], guest)
      client.removeQueries({ queryKey: ['requests'] })
      loggedOut()
    },
  })
  return (
    <section className="page account-page">
      <div className="account-head">
        <div>
          <h1>{user.admin ? 'Модерация' : 'Мои заявки'}</h1>
          <p>
            <UserRound size={17} />
            {user.login} · {user.admin ? 'Администратор' : 'Пользователь'}
          </p>
        </div>
        <button className="button soft" onClick={() => logout.mutate()} disabled={logout.isPending}>
          <LogOut size={18} />
          Выйти
        </button>
      </div>
      {logout.error && (
        <div className="error" role="alert">
          {errorText(logout.error)}
        </div>
      )}
      <div className="account-summary">
        <p>
          {user.admin
            ? 'Проверь описание, фото, приют и сумму перед публикацией. Принятые заявки сразу появятся в каталоге.'
            : 'Здесь можно следить за проверкой анкеты. После одобрения питомец появится в каталоге. Поддержать собственный сбор нельзя.'}
        </p>
        <div className="account-buttons">
          <button className="button yellow" onClick={add}>
            <Plus size={18} />
            Добавить питомца
          </button>
          {user.admin && (
            <a className="button soft" href="#report">
              <ReceiptText size={18} />
              Отчёт и расходы
            </a>
          )}
        </div>
      </div>
      {list.data ? (
        <div className="requests">
          {!list.data.length ? (
            <div className="empty">
              {user.admin ? <ClipboardCheck size={38} /> : <PawPrint size={38} />}
              <h3>{user.admin ? 'Все заявки проверены' : 'Заявок пока нет'}</h3>
              <p>
                {user.admin
                  ? 'Новые анкеты появятся здесь автоматически.'
                  : 'Добавь питомца, чтобы отправить первую анкету.'}
              </p>
              <a className="button dark" href="#pets">
                К питомцам
              </a>
            </div>
          ) : (
            list.data.map((entry) => <ReviewRow entry={entry} user={user} key={entry.id} notify={notify} />)
          )}
        </div>
      ) : list.isError ? (
        <LoadError retry={list.refetch} />
      ) : (
        <p role="status">Загружаем заявки…</p>
      )}
    </section>
  )
}
