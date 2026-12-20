import { useEffect, useState } from 'react'
import { CheckCircle2, ChevronUp, Heart, Menu, Plus, X } from 'lucide-react'
import { Catalog, Help } from './Catalog'
import { AddExpense, AddPet, Detail, Donate, Thanks, type Popup } from './Forms'
import { Report } from './Report'
import { initialFilters, readSaved, saveLocal } from './helpers'
import { Logo } from './ui'
import type { Pet } from './api'

function getPage() {
  return location.hash === '#report' ? 'report' : location.hash === '#favorites' ? 'favorites' : 'pets'
}
export default function App() {
  const [page, setPage] = useState(getPage)
  const [modal, show] = useState<Popup | null>(null)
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
      (page === 'report' ? 'Отчёт о помощи' : page === 'favorites' ? 'Избранное' : 'Помощь питомцам')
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
        {page === 'report' ? (
          <Report open={open} expense={() => show({ type: 'expense' })} />
        ) : (
          <Catalog
            key={page}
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
      {modal?.type === 'add' && (
        <AddPet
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
          original={modal.pet}
          close={close}
          show={show}
          exact={!!filters.budget}
          selected={saved.includes(modal.pet.id)}
          toggle={() => toggle(modal.pet)}
        />
      )}
      {modal?.type === 'donate' && <Donate pet={modal.pet} exact={modal.exact} show={show} close={close} />}
      {modal?.type === 'thanks' && (
        <Thanks pet={modal.pet} value={modal.amount} close={close} home={goHome} />
      )}
      {modal?.type === 'expense' && <AddExpense close={close} notify={notify} />}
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
