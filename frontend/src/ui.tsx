import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Heart, MapPin, RefreshCw, X } from 'lucide-react'
import type { Pet } from './api'
import { age, money, species } from './helpers'

export function Logo({ onClick }: { onClick: () => void }) {
  return (
    <a className="logo" href="#pets" aria-label="pet my pet · На главную" onClick={onClick}>
      <img src="/paw.svg" width="40" height="40" alt="" />
      pet my pet
    </a>
  )
}

export function Photo({ pet, eager = false }: { pet: Pet; eager?: boolean }) {
  const [badUrl, setBadUrl] = useState('')
  const match = pet.photoUrl?.match(/^\/images\/pets\.webp#([0-5])$/)
  if (match) {
    const index = Number(match[1])
    return (
      <span className="photo atlas" role="img" aria-label={pet.name}>
        <span style={{ backgroundPosition: (index % 3) * 50 + '% ' + Math.floor(index / 3) * 100 + '%' }} />
      </span>
    )
  }
  return (
    <img
      className="photo"
      src={!pet.photoUrl || badUrl === pet.photoUrl ? '/images/pet-placeholder.svg' : pet.photoUrl}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setBadUrl(pet.photoUrl)}
      alt={pet.name}
    />
  )
}

export function Dialog({
  label,
  close,
  children,
  wide = false,
  busy = false,
}: {
  label: string
  close: () => void
  children: ReactNode
  wide?: boolean
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const startedOutside = useRef(false)
  useEffect(() => {
    const dialog = ref.current!
    const old = document.body.style.overflow
    const focused = document.activeElement
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    dialog.focus({ preventScroll: true })
    return () => {
      dialog.close()
      document.body.style.overflow = old
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onPointerDown={(e) => {
        startedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && startedOutside.current && !busy) close()
      }}
    >
      <div className="dialog-content">
        <button className="icon close" type="button" aria-label="Закрыть" disabled={busy} onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}

export function Funding({ pet }: { pet: Pet }) {
  return (
    <div className="funding">
      <div className="fund-label">
        <span>
          <strong>{money(pet.collectedAmount)}</strong> из {money(pet.targetAmount)}
        </span>
        <b>{Math.floor(pet.progressPercent)}%</b>
      </div>
      <progress aria-label="Прогресс сбора" max="100" value={pet.progressPercent} />
    </div>
  )
}

export function Fave({ selected, toggle, name }: { selected: boolean; toggle: () => void; name: string }) {
  return (
    <button
      type="button"
      className={'icon fave' + (selected ? ' selected' : '')}
      aria-pressed={selected}
      aria-label={(selected ? 'Убрать из избранного' : 'В избранное') + ' · ' + name}
      onClick={toggle}
    >
      <Heart fill={selected ? 'currentColor' : 'none'} />
    </button>
  )
}

export function Card({
  pet,
  open,
  donate,
  selected,
  toggle,
  eager,
  exact,
  owned,
}: {
  owned: boolean
  pet: Pet
  exact: boolean
  open: () => void
  donate: () => void
  selected: boolean
  toggle: () => void
  eager: boolean
}) {
  const closed = pet.status === 'COMPLETED'
  return (
    <article className="pet-card">
      <div className="card-photo">
        <Photo pet={pet} eager={eager} />
        {closed ? (
          <span className="badge done">
            <Check size={15} /> Сбор закрыт
          </span>
        ) : (
          pet.city && (
            <span className="badge">
              <MapPin size={15} />
              {pet.city}
            </span>
          )
        )}
        <Fave name={pet.name} selected={selected} toggle={toggle} />
      </div>
      <div className="card-body">
        <h3>
          <button className="card-link" onClick={open}>
            {pet.name}
          </button>{' '}
          <span>
            {pet.species === 'OTHER' && pet.breed ? pet.breed : species[pet.species]} · {age(pet.ageMonths)}
          </span>
        </h3>
        <p className="purpose">{pet.description.split('. ')[0]}</p>
        <Funding pet={pet} />
        <div className={exact ? 'card-actions exact' : 'card-actions'}>
          {!closed && !owned && (
            <button className="button yellow" onClick={donate}>
              {exact ? 'Внести ' + money(pet.remainingAmount) : 'Помочь'}
            </button>
          )}
          <button className="button soft" onClick={open}>
            {owned ? 'Твоя публикация' : 'Подробнее'} <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </article>
  )
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="empty" role="alert">
      <h3>Не удалось загрузить данные</h3>
      <p>Проверь подключение к серверу и попробуй снова.</p>
      <button className="button dark" onClick={retry}>
        <RefreshCw size={18} /> Обновить
      </button>
    </div>
  )
}

export function Skeleton() {
  return (
    <div role="status" aria-label="Загрузка" className="pet-grid skeleton">
      {[1, 2, 3].map((i) => (
        <div key={i} />
      ))}
    </div>
  )
}
