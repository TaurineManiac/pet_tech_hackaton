import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, CheckCircle2, HeartHandshake, Plus, ReceiptText, Wallet } from 'lucide-react'
import { api, categories, useReport, type Pet } from './api'
import { dateLabel, money } from './helpers'
import { LoadError, Photo, Skeleton } from './ui'

function History({ pets }: { pets: Pet[] }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['history'],
    queryFn: api.history,
    refetchInterval: 5000,
  })
  if (!data) return isError ? <LoadError retry={refetch} /> : <p role="status">Загружаем историю…</p>
  return (
    <div className="entries">
      {!data.length && <p>Пожертвований пока нет.</p>}
      {data.map((d) => (
        <div className="entry" key={d.id}>
          <div className="entry-icon">
            <HeartHandshake />
          </div>
          <div>
            <h3>
              {d.anonymous ? 'Анонимно' : d.donorName} · {pets.find((p) => p.id === d.petId)?.name}
            </h3>
            <p>
              {dateLabel(d.createdAt)}
              {d.comment && ' · ' + d.comment}
            </p>
          </div>
          <strong>{money(d.amount)}</strong>
        </div>
      ))}
    </div>
  )
}

export function Report({ open, expense }: { open: (pet: Pet) => void; expense?: () => void }) {
  const { data, isError, refetch } = useReport()
  const [tab, change] = useState('По питомцам')
  if (!data) return isError ? <LoadError retry={refetch} /> : <Skeleton />
  return (
    <section className="report page">
      <div className="report-title">
        <div>
          <h1>Отчёт о помощи</h1>
          <p>Все взносы и расходы тестовые. Суммы указаны в BYN.</p>
        </div>
        {expense && data.balance > 0 && (
          <button className="button soft" onClick={expense}>
            <Plus size={19} />
            Записать расход
          </button>
        )}
      </div>
      <div className="totals">
        <div>
          <span>
            <HeartHandshake size={21} />
            Собрано
          </span>
          <strong>{money(data.totalCollected)}</strong>
        </div>
        <div>
          <span>
            <ReceiptText size={21} />
            Потрачено
          </span>
          <strong>{money(data.totalSpent)}</strong>
        </div>
        <div>
          <span>
            <Wallet size={21} />
            На балансе
          </span>
          <strong>{money(data.balance)}</strong>
        </div>
      </div>
      <div className="bar">
        <div className="types">
          {['По питомцам', 'Расходы', 'Взносы'].map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => change(name)}>
              {name}
            </button>
          ))}
        </div>
        <span className="closed-count">
          <CheckCircle2 size={18} /> Закрыто сборов: {data.completedCount}
        </span>
      </div>
      {tab === 'По питомцам' ? (
        <div className="report-table">
          <div className="report-row table-head">
            <span>Питомец</span>
            <span>Собрано</span>
            <span>Потрачено</span>
            <span>Остаток</span>
          </div>
          {data.pets.map((p) => (
            <button key={p.id} className="report-row" onClick={() => open(p)}>
              <span className="row-name">
                <span className="thumb">
                  <Photo pet={p} />
                </span>
                {p.name}
                <ArrowUpRight size={18} />
              </span>
              <span>
                <small>Собрано</small>
                {money(p.collectedAmount)}
              </span>
              <span>
                <small>Потрачено</small>
                {money(p.spentAmount)}
              </span>
              <span>
                <small>Остаток</small>
                {money(p.balance)}
              </span>
            </button>
          ))}
          {!data.pets.length && <p>Питомцев пока нет.</p>}
        </div>
      ) : tab === 'Расходы' ? (
        <div className="entries">
          {!data.expenses.length && <p>Расходов пока нет.</p>}
          {data.expenses.map((e) => (
            <div className="entry" key={e.id}>
              <div className="entry-icon">
                <ReceiptText />
              </div>
              <div>
                <h3>{e.title}</h3>
                <p>
                  {data.pets.find((p) => p.id === e.petId)?.name} · {categories[e.category]} ·{' '}
                  {dateLabel(e.spentAt)}
                </p>
                {e.description && <p>{e.description}</p>}
                {e.receiptUrl && (
                  <a href={e.receiptUrl} rel="noreferrer" target="_blank">
                    Посмотреть чек
                  </a>
                )}
              </div>
              <strong>−{money(e.amount)}</strong>
            </div>
          ))}
        </div>
      ) : (
        <History pets={data.pets} />
      )}
    </section>
  )
}
