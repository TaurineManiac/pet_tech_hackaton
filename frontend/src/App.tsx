import { useEffect, useState } from 'react'
import { CheckCircle2, ChevronUp, Heart, Menu, Plus, UserRound, X } from 'lucide-react'
import { Catalog, Help } from './Catalog'
import { AddExpense, AddPet, Detail, Donate, Thanks, type Popup } from './Forms'
import { Report } from './Report'
import { initialFilters, readSaved, saveLocal } from './helpers'
import { Logo } from './ui'
import { api, guest, type Identity, type Pet } from './api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { SignIn, Account } from './Account'

function getPage() {
  if (location.hash === '#account') return 'account'
  return location.hash === '#report' ? 'report' : location.hash === '#favorites' ? 'favorites' : 'pets'
}
export default function App() {
  const [page, setPage] = useState(getPage)
  const [modal, show] = useState<Popup | null>(null)
  const [signin, signIn] = useState(false)
  const client = useQueryClient()
  const session = useQuery({
    queryKey: ['identity'],
    queryFn: api.identity,
    refetchInterval: 15000,
    refetchOnWindowFocus: 'always',
    retry: 1,
  })
  const { user, ownedPetIds } = session.data ?? guest
  const mustLogin = !user && (modal?.type === 'add' || modal?.type === 'donate')
  const loginNeeded = signin || mustLogin
  function account() {
    menu(false)
    if (!user) signIn(true)
    else {
      location.hash = '#account'
      nav()
    }
  }
  function mine() {
    close()
    location.hash = '#account'
    nav()
    notify('Анкета отправлена на проверку')
  }
  async function signedIn(identity: Identity) {
    await client.cancelQueries({ queryKey: ['identity'] })
    client.removeQueries({ queryKey: ['requests'] })
    client.setQueryData(['identity'], identity)
    signIn(false)
    if (modal?.type === 'donate' && identity.ownedPetIds.includes(modal.pet.id)) open(modal.pet)
    if (!modal) notify('Вход выполнен')
  }
  useEffect(() => {
    const expired = () => {
      client.setQueryData(['identity'], guest)
      client.removeQueries({ queryKey: ['requests'] })
      show(null)
      signIn(true)
    }
    window.addEventListener('pmp:expired', expired)
    return () => window.removeEventListener('pmp:expired', expired)
  }, [client])
  const [mobile, menu] = useState(false)
  const [toast, notify] = useState('')
  const [filters, update] = useState(initialFilters)
  const [saved, save] = useState<number[]>(() => {
    const items = readSaved<unknown>('favorites', [])
    return Array.isArray(items) ? items.filter(Number.isSafeInteger) : []
  })
  function toggle(p: Pet) {
    const fav = saved.includes(p.id)
    const list = fav ? saved.filter((id) => id !== p.id) : [...saved, p.id]
    save(list)
    saveLocal('favorites', list)
    notify(fav ? 'Убрали из избранного' : 'Добавили в избранное')
  }
  function close() {
    signIn(false)
    show(null)
  }
  function goHome() {
    close()
    nav()
  }
  function open(pet: Pet) {
    show({ type: 'pet', pet })
  }
  function nav() {
    menu(false)
    window.scrollTo({ top: 0 })
    update(initialFilters)
  }
  useEffect(() => {
    const refresh = () => {
      setPage(getPage())
      nav()
      close()
    }
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') menu(false)
    }
    window.addEventListener('hashchange', refresh)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('hashchange', refresh)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => notify(''), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    document.title =
      'pet my pet · ' +
      (page === 'account'
        ? 'Личный кабинет'
        : page === 'report'
          ? 'Отчёт о помощи'
          : page === 'favorites'
            ? 'Избранное'
            : 'Помощь питомцам')
  }, [page])
  return (
    <>
      <header>
        <div className="wrap head">
          <Logo onClick={goHome} />
          <nav className={mobile ? 'open' : ''} id="nav" aria-label="Основная навигация">
            <a href="#pets" onClick={nav} aria-current={page === 'pets' ? 'page' : undefined}>
              Питомцы
            </a>
            <a href="#report" onClick={nav} aria-current={page === 'report' ? 'page' : undefined}>
              Отчёт
            </a>
            <button
              onClick={() => {
                menu(false)
                show({ type: 'help' })
              }}
            >
              Как помочь
            </button>
          </nav>
          <div className="head-actions">
            <a
              href="#favorites"
              aria-label="Избранное"
              title="Избранное"
              className="icon fav-link"
              onClick={nav}
              aria-current={page === 'favorites' ? 'page' : undefined}
            >
              <Heart size={22} fill={page === 'favorites' ? 'currentColor' : 'none'} />
              {saved.length > 0 && <small>{saved.length}</small>}
            </a>
            <button
              className="button yellow add"
              onClick={() => {
                menu(false)
                show({ type: 'add' })
              }}
              aria-label="Добавить питомца"
            >
              <Plus size={20} />
              <span>Добавить питомца</span>
            </button>
            <button
              className={'button login-link ' + (user ? 'signed' : '')}
              aria-label={user ? 'Личный кабинет' : 'Войти'}
              title={user?.login ?? 'Войти'}
              onClick={account}
            >
              <UserRound size={20} />
              <span>{user ? (user.admin ? 'Модерация' : 'Кабинет') : 'Войти'}</span>
            </button>
            <button
              className="icon burger"
              aria-expanded={mobile}
              aria-controls="nav"
              aria-label={mobile ? 'Закрыть меню' : 'Открыть меню'}
              onClick={() => menu(!mobile)}
            >
              {mobile ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      {mobile && (
        <button type="button" className="shade" onClick={() => menu(false)} aria-label="Свернуть меню" />
      )}
      <main className="wrap">
        {page === 'account' ? (
          user ? (
            <Account
              key={user.id}
              user={user}
              add={() => show({ type: 'add' })}
              notify={notify}
              loggedOut={() => {
                close()
                location.hash = '#pets'
                notify('Вы вышли из аккаунта')
              }}
            />
          ) : (
            <div className="empty">
              <UserRound size={38} />
              <h3>{session.isLoading ? 'Проверяем вход…' : 'Личный кабинет'}</h3>
              {!session.isLoading && (
                <>
                  <p>Войди, чтобы посмотреть свои заявки.</p>
                  <button className="button dark" onClick={account}>
                    Войти в аккаунт
                  </button>
                </>
              )}
            </div>
          )
        ) : page === 'report' ? (
          <Report open={open} expense={user?.admin ? () => show({ type: 'expense' }) : undefined} />
        ) : (
          <Catalog
            key={page}
            owned={ownedPetIds}
            favorites={saved}
            onlyFav={page === 'favorites'}
            toggle={toggle}
            open={open}
            donate={(pet, exact) => show({ type: 'donate', pet, exact })}
            filters={filters}
            update={update}
          />
        )}
      </main>
      <footer className="wrap">
        <Logo onClick={goHome} />
        <p>Демо-проект для хакатона «Дай лапу». Без списания денег.</p>
        <button className="icon" onClick={() => window.scrollTo({ top: 0 })} aria-label="Наверх">
          <ChevronUp />
        </button>
      </footer>
      {loginNeeded && (
        <SignIn
          close={close}
          reason={modal?.type === 'add' ? 'add' : modal?.type === 'donate' ? 'donate' : 'account'}
          done={signedIn}
        />
      )}
      {user && modal?.type === 'add' && (
        <AddPet
          admin={user.admin}
          submitted={mine}
          close={close}
          show={(p) => {
            if (page !== 'pets') {
              history.replaceState(null, '', '#pets')
              setPage('pets')
            }
            update(initialFilters)
            show(p)
          }}
          notify={notify}
        />
      )}
      {modal?.type === 'help' && <Help close={close} home={goHome} />}
      {modal?.type === 'pet' && (
        <Detail
          owns={ownedPetIds.includes(modal.pet.id)}
          original={modal.pet}
          close={close}
          show={show}
          exact={!!filters.budget}
          selected={saved.includes(modal.pet.id)}
          toggle={() => toggle(modal.pet)}
        />
      )}
      {user && modal?.type === 'donate' && (
        <Donate pet={modal.pet} exact={modal.exact} show={show} close={close} />
      )}
      {modal?.type === 'thanks' && (
        <Thanks pet={modal.pet} value={modal.amount} close={close} home={goHome} />
      )}
      {user?.admin && modal?.type === 'expense' && <AddExpense close={close} notify={notify} />}
      <div className="toasts" role="status" aria-live="polite">
        {toast && (
          <div key={toast}>
            <CheckCircle2 size={19} />
            {toast}
          </div>
        )}
      </div>
    </>
  )
}
