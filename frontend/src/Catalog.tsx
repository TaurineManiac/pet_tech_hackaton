import { useDeferredValue, useRef, useState, type FormEvent } from 'react'
import {
  ArrowDownUp,
  ArrowRight,
  Cat,
  Check,
  ChevronDown,
  Dog,
  Heart,
  PawPrint,
  Rabbit,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { usePets, type Pet } from './api'
import { amount, filterList, initialFilters, money, type Filters } from './helpers'
import { Card, Dialog, LoadError, Skeleton } from './ui'

function Hero({ filter, choose }: { filter: number | null; choose: (value: number) => void }) {
  const [choice, setChoice] = useState(filter && [5, 10, 25].includes(filter) ? filter : 10)
  const [manual, setManual] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  function apply(e: FormEvent) {
    e.preventDefault()
    const value = manual ? amount(text) : choice
    if (!(value > 0)) {
      setError(true)
      field.current?.focus()
      return
    }
    setError(false)
    choose(value)
  }
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <div className="hero-intro">
          <h1 id="hero-title">Кому помочь?</h1>
          <p>
            Выбери сумму и узнай, чей сбор ты можешь
            <br className="desktop-break" /> закрыть прямо сейчас.
          </p>
        </div>
        <form className="budget-form" onSubmit={apply}>
          <div className="budgets" role="group" aria-label="Бюджет помощи">
            {[5, 10, 25].map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={!manual && choice === n}
                onClick={() => {
                  setManual(false)
                  setError(false)
                  setChoice(n)
                }}
              >
                {n} BYN
              </button>
            ))}
            {manual ? (
              <label className="custom-budget">
                <input
                  ref={field}
                  inputMode="decimal"
                  aria-label="Своя сумма в BYN"
                  placeholder="Сумма"
                  value={text}
                  aria-invalid={error}
                  onChange={(e) => {
                    setText(e.target.value)
                    setError(false)
                  }}
                  maxLength={13}
                />
                <span>BYN</span>
              </label>
            ) : (
              <button
                onClick={() => {
                  setManual(true)
                  requestAnimationFrame(() => field.current?.focus())
                }}
                type="button"
                className="custom-choice"
              >
                Своя сумма
              </button>
            )}
          </div>
          <button className="button dark choose" type="submit">
            Подобрать <ArrowRight size={20} />
          </button>
          {error && (
            <small className="budget-error" role="alert">
              Укажи сумму от 0,01 BYN с точностью до копеек.
            </small>
          )}
        </form>
      </div>
      <div className="mascot" aria-hidden="true">
        <svg
          viewBox="0 0 520 340"
          className="doodles"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M92 94C79 80 36 76 40 56C44 37 65 48 74 60C74 23 104 24 104 46Q105 62 92 94Z"
            stroke="white"
            strokeWidth="6"
          />
          <path d="M43 153L21 141M61 131L51 108M33 175L9 177" stroke="#151515" strokeWidth="5" />
          <path
            d="M438 117Q460 110 478 90 M451 139L492 132 M449 159L480 175"
            stroke="#171717"
            strokeWidth="5"
          />
          <path
            d="M405 53Q414 75 428 73Q411 80 411 100Q406 79 387 80Q405 73 405 53Z"
            stroke="white"
            strokeWidth="4"
          />
        </svg>
        <img src="/images/capybara.webp" width="820" height="820" alt="" fetchPriority="high" />
      </div>
    </section>
  )
}

function FilterPanel({
  filters,
  cities,
  apply,
  close,
}: {
  filters: Filters
  cities: string[]
  apply: (value: Filters) => void
  close: () => void
}) {
  const [draft, set] = useState(filters)
  return (
    <Dialog label="Фильтры" close={close}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault()
          apply(draft)
          close()
        }}
      >
        <h2>Фильтры</h2>
        <label>
          Город
          <select value={draft.city} onChange={(e) => set({ ...draft, city: e.target.value })}>
            <option value="">Все города</option>
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <label>
          Возраст
          <select value={draft.age} onChange={(e) => set({ ...draft, age: e.target.value })}>
            <option value="">Любой возраст</option>
            <option value="baby">До года</option>
            <option value="adult">От 1 года до 7 лет</option>
            <option value="older">7 лет и старше</option>
          </select>
        </label>
        <label>
          Статус сбора
          <select value={draft.state} onChange={(e) => set({ ...draft, state: e.target.value })}>
            <option value="">Любой статус</option>
            <option value="ACTIVE">Идёт сбор</option>
            <option value="COMPLETED">Сбор закрыт</option>
          </select>
        </label>
        <div className="actions">
          <button
            className="button soft"
            type="button"
            onClick={() => set({ ...draft, age: '', city: '', state: '' })}
          >
            Сбросить
          </button>
          <button className="button yellow" type="submit">
            Применить
          </button>
        </div>
      </form>
    </Dialog>
  )
}

const types = [
  ['ALL', 'Все', PawPrint],
  ['DOG', 'Собаки', Dog],
  ['CAT', 'Кошки', Cat],
  ['OTHER', 'Другие', Rabbit],
] as const
type Props = {
  owned: number[]
  favorites: number[]
  onlyFav: boolean
  toggle: (pet: Pet) => void
  open: (pet: Pet) => void
  donate: (pet: Pet, budget: boolean) => void
  filters: Filters
  update: (f: Filters) => void
}

export function Catalog({ favorites, owned, onlyFav, toggle, open, donate, filters, update }: Props) {
  const { data, isError, refetch } = usePets()
  const target = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState(false)
  const deferQuery = useDeferredValue(filters.query)
  const pets = (data || []).filter(
    (p) => (!onlyFav || favorites.includes(p.id)) && (!filters.budget || !owned.includes(p.id)),
  )
  const list = filterList(pets, { ...filters, query: deferQuery })
  const cities = [...new Set(pets.map((p) => p.city).filter((v): v is string => !!v))].sort()
  const count = [filters.age, filters.city, filters.state].filter(Boolean).length
  function choose(budget: number) {
    update({ ...initialFilters, budget })
    target.current?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }
  return (
    <>
      {!onlyFav && <Hero filter={filters.budget} choose={choose} />}
      <section id="catalog" ref={target} className={'catalog' + (onlyFav ? ' page' : '')}>
        <div className="catalog-heading">
          <h2>
            {onlyFav ? 'Избранное' : 'Наши питомцы'} {data && <span aria-live="polite">{list.length}</span>}
          </h2>
          <div className="tools">
            <div className="search">
              <Search size={19} />
              <input
                placeholder="Поиск питомца"
                aria-label="Поиск по имени, приюту или городу"
                value={filters.query}
                maxLength={150}
                onChange={(e) => update({ ...filters, query: e.target.value })}
              />
              {filters.query && (
                <button onClick={() => update({ ...filters, query: '' })} aria-label="Очистить поиск">
                  <X size={16} />
                </button>
              )}
            </div>
            <button
              className={'button filter' + (count ? ' applied' : '')}
              onClick={() => setPanel(true)}
              aria-label="Фильтры"
            >
              <SlidersHorizontal size={18} />
              <span>Фильтры</span>
              {!!count && <b>{count}</b>}
            </button>
          </div>
        </div>
        <div className="bar">
          <div className="types" role="group" aria-label="Вид питомца">
            {types.map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => update({ ...filters, species: id })}
                aria-pressed={filters.species === id}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
          <label
            className="sort"
            data-label={
              (
                {
                  latest: 'Сначала новые',
                  near: 'Ближе к цели',
                  young: 'Сначала младшие',
                  oldest: 'Давно ждут',
                } as Record<string, string>
              )[filters.sort]
            }
          >
            <ArrowDownUp size={17} />
            <select
              aria-label="Сортировка"
              value={filters.sort}
              onChange={(e) => update({ ...filters, sort: e.target.value })}
            >
              <option value="latest">Сначала новые</option>
              <option value="near">Ближе к цели</option>
              <option value="young">Сначала младшие</option>
              <option value="oldest">Давно ждут</option>
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
        {(filters.budget || count > 0) && (
          <div className="active-tags">
            {filters.budget && (
              <button onClick={() => update({ ...filters, budget: null })}>
                Можно закрыть за {money(filters.budget)} или меньше <X size={15} />
              </button>
            )}
            {count > 0 && (
              <button onClick={() => update({ ...filters, city: '', age: '', state: '' })}>
                Сбросить фильтры <X size={16} />
              </button>
            )}
          </div>
        )}
        {!data ? (
          isError ? (
            <LoadError retry={refetch} />
          ) : (
            <Skeleton />
          )
        ) : onlyFav && !pets.length ? (
          <div className="empty">
            <Heart size={38} />
            <h3>Здесь пока пусто</h3>
            <p>Нажми на сердечко в карточке, чтобы сохранить питомца на этом устройстве.</p>
            <a href="#pets" className="button dark">
              К питомцам
            </a>
          </div>
        ) : !list.length ? (
          <div className="empty">
            <PawPrint size={38} />
            <h3>{filters.budget ? 'Подходящих сборов пока нет' : 'Никого не нашли'}</h3>
            <p>
              {filters.budget
                ? 'Можно внести часть суммы в любой открытый сбор.'
                : 'Попробуй изменить условия поиска.'}
            </p>
            <button className="button dark" onClick={() => update(initialFilters)}>
              Показать всех
            </button>
          </div>
        ) : (
          <div className="pet-grid">
            {list.map((pet, i) => (
              <Card
                pet={pet}
                key={pet.id}
                owned={owned.includes(pet.id)}
                eager={i < 3}
                open={() => open(pet)}
                donate={() => donate(pet, !!filters.budget)}
                exact={!!filters.budget}
                selected={favorites.includes(pet.id)}
                toggle={() => toggle(pet)}
              />
            ))}
          </div>
        )}
      </section>
      {panel && (
        <FilterPanel filters={filters} apply={update} cities={cities} close={() => setPanel(false)} />
      )}
    </>
  )
}

export function Help({ close, home }: { close: () => void; home: () => void }) {
  return (
    <Dialog label="Как помочь" close={close}>
      <div className="modal-body help">
        <h2>Как помочь</h2>
        <div>
          <Check />
          <section>
            <h3>Выбери питомца</h3>
            <p>
              Открой карточку или подбери сбор по бюджету. Можно внести часть суммы или закрыть сбор
              полностью.
            </p>
          </section>
        </div>
        <div>
          <Check />
          <section>
            <h3>Поддержи сбор</h3>
            <p>
              Войди в аккаунт, укажи имя или помоги анонимно. Все взносы тестовые, деньги с карты не
              списываются.
            </p>
          </section>
        </div>
        <div>
          <Check />
          <section>
            <h3>Предложи дом</h3>
            <p>Нажми «Забрать в семью». В демоверсии мы сохраняем интерес без передачи контактов приюту.</p>
          </section>
        </div>
        <a className="button yellow" href="#pets" onClick={home}>
          Смотреть питомцев <ArrowRight size={18} />
        </a>
      </div>
    </Dialog>
  )
}
