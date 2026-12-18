/**
 * Quintas: calendário das quintas desde que o caixa entrou no app.
 * Cada quinta marcada como "jogo" vira um lançamento de Quadra no caixa (com a data da quinta),
 * então o saldo e a previsão atualizam na hora. O valor de cada quinta é editável.
 */
import { useCallback, useEffect, useState } from 'react'
import { supabase, errorText } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import type { CashMove, Match, Settings } from '../../lib/types'
import { brl } from '../../lib/pix'
import { todayISO } from '../../components/ui'

const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Quintas de start até end (inclusive). */
export function thursdays(startISO: string, endISO: string) {
  const d = new Date(startISO + 'T12:00')
  while (d.getDay() !== 4) d.setDate(d.getDate() + 1)
  const end = new Date(endISO + 'T12:00')
  const out: string[] = []
  while (d <= end) { out.push(iso(d)); d.setDate(d.getDate() + 7) }
  return out
}

/** Até onde o calendário mostra: fim do semestre ou 8 semanas à frente, o que vier depois. */
export function quintasEnd() {
  const now = new Date()
  const sem = now.getMonth() < 6 ? `${now.getFullYear()}-06-30` : `${now.getFullYear()}-12-31`
  const ahead = new Date(); ahead.setDate(ahead.getDate() + 56)
  const lastOfMonth = iso(new Date(ahead.getFullYear(), ahead.getMonth() + 1, 0))
  return sem > lastOfMonth ? sem : lastOfMonth
}

const STATUS_TXT: Record<string, string> = { encerrada: 'súmula fechada', aberta: 'lista aberta', times_postados: 'times postados', cancelada: 'cancelada' }

export default function QuintasTab({ settings, ro, onChange, toast }: { settings: Settings; ro: boolean; onChange: () => void; toast: (m: string) => void }) {
  const { player } = useAuth()
  const [moves, setMoves] = useState<CashMove[] | null>(null)
  const [matches, setMatches] = useState<Record<string, Match>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const today = todayISO()
  const days = thursdays(settings.cash_start, quintasEnd())
  const fee = Number(settings.court_fee) || 70

  const load = useCallback(async () => {
    const [{ data: m }, { data: g }] = await Promise.all([
      supabase.from('cash_moves').select('*').eq('category', 'Quadra').eq('kind', 'saida').gte('date', settings.cash_start).order('date'),
      supabase.from('matches').select('*').gte('date', settings.cash_start),
    ])
    setMoves((m as CashMove[]) ?? [])
    setMatches(Object.fromEntries(((g as Match[]) ?? []).map((x) => [x.date, x])))
  }, [settings.cash_start])
  useEffect(() => { load() }, [load])

  const byDay: Record<string, CashMove[]> = {}
  for (const m of moves ?? []) (byDay[m.date] ??= []).push(m)
  const cost = (d: string) => (byDay[d] ?? []).reduce((t, m) => t + Number(m.amount), 0)
  const loose = (moves ?? []).filter((m) => !days.includes(m.date)) // quadra lançada fora de uma quinta

  const past = days.filter((d) => d <= today && byDay[d])
  const next = days.filter((d) => d > today && byDay[d])
  const pastTotal = past.reduce((t, d) => t + cost(d), 0)
  const nextTotal = next.reduce((t, d) => t + cost(d), 0)

  async function setGame(day: string, on: boolean, amount = fee) {
    setBusy(true)
    const { error } = on
      ? await supabase.from('cash_moves').insert({ kind: 'saida', category: 'Quadra', amount, date: day, description: 'Quinta de jogo', created_by: player?.id })
      : await supabase.from('cash_moves').delete().in('id', (byDay[day] ?? []).map((m) => m.id))
    setBusy(false)
    if (error) return toast(errorText(error))
    await load(); onChange()
  }
  async function setAmount(day: string, amount: number) {
    const ms = byDay[day] ?? []
    if (!ms.length) return setGame(day, true, amount)
    setBusy(true)
    const [first, ...rest] = ms
    const { error } = await supabase.from('cash_moves').update({ amount }).eq('id', first.id)
    if (!error && rest.length) await supabase.from('cash_moves').delete().in('id', rest.map((m) => m.id))
    setBusy(false)
    if (error) return toast(errorText(error))
    toast('Valor atualizado'); await load(); onChange()
  }
  async function markMonth(list: string[], on: boolean) {
    setBusy(true)
    const target = list.filter((d) => (on ? !byDay[d] : !!byDay[d]))
    const { error } = on
      ? await supabase.from('cash_moves').insert(target.map((d) => ({ kind: 'saida', category: 'Quadra', amount: fee, date: d, description: 'Quinta de jogo', created_by: player?.id })))
      : await supabase.from('cash_moves').delete().in('id', target.flatMap((d) => byDay[d].map((m) => m.id)))
    setBusy(false)
    if (error) return toast(errorText(error))
    await load(); onChange()
  }

  // Agrupa por mês
  const months: { key: string; days: string[] }[] = []
  for (const d of days) {
    const k = d.slice(0, 7)
    if (months[months.length - 1]?.key !== k) months.push({ key: k, days: [] })
    months[months.length - 1].days.push(d)
  }

  if (moves === null) return <p className="small muted" style={{ margin: 0 }}>Carregando…</p>
  const sel = open
  return (
    <>
      <section className="card lg listras-marinho stack" style={{ gap: 10 }}>
        <p className="eyebrow" style={{ margin: 0, color: 'var(--ink)' }}>Quadra no caixa · {brl(fee)} por jogo</p>
        <div className="grid2" style={{ gap: 10 }}>
          <div>
            <p className="caption" style={{ margin: 0 }}>Já jogadas</p>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 28, lineHeight: '32px' }}>{past.length} <span style={{ fontSize: 16 }}>{past.length === 1 ? 'quinta' : 'quintas'}</span></p>
            <p className="small" style={{ margin: 0, color: 'var(--danger)', fontWeight: 700 }}>−{brl(pastTotal)}</p>
          </div>
          <div>
            <p className="caption" style={{ margin: 0 }}>Marcadas à frente</p>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 28, lineHeight: '32px' }}>{next.length} <span style={{ fontSize: 16 }}>{next.length === 1 ? 'quinta' : 'quintas'}</span></p>
            <p className="small" style={{ margin: 0, color: 'var(--danger)', fontWeight: 700 }}>−{brl(nextTotal)}</p>
          </div>
        </div>
        <p className="caption" style={{ margin: 0 }}>Tudo que está marcado já sai do saldo do caixa. Quinta sem jogo (férias, feriado, chuva) não custa nada.</p>
      </section>

      <div className="row caption" style={{ gap: 12, flexWrap: 'wrap' }}>
        <Leg bg="rgba(229,72,77,.22)" bd="#FF6B6F" t="Teve jogo" />
        <Leg bg="rgba(243,148,37,.14)" bd="var(--gold)" t="Jogo marcado" dashed />
        <Leg bg="transparent" bd="var(--border)" t="Sem jogo" />
      </div>

      {months.map((m) => {
        const [y, mo] = m.key.split('-').map(Number)
        const future = m.days.filter((d) => d > today)
        const allOn = future.length > 0 && future.every((d) => byDay[d])
        const monthCost = m.days.reduce((t, d) => t + cost(d), 0)
        const n = m.days.filter((d) => byDay[d]).length
        return (
          <section key={m.key} className="card stack" style={{ gap: 10 }}>
            <div className="between">
              <h2 className="h-title" style={{ textTransform: 'uppercase' }}>{MES[mo - 1]}{y !== new Date().getFullYear() ? ` ${y}` : ''}</h2>
              <span className="caption muted">{n} {n === 1 ? 'jogo' : 'jogos'}{monthCost ? ` · −${brl(monthCost)}` : ''}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
              {m.days.map((d) => {
                const on = !!byDay[d], fut = d > today, isToday = d === today
                const match = matches[d]
                const warn = !on && !fut && match
                return (
                  <button key={d} onClick={() => setOpen(d)} aria-label={`Quinta ${d.slice(8)}/${d.slice(5, 7)}: ${on ? 'jogo' : 'sem jogo'}`}
                    style={{
                      position: 'relative', borderRadius: 10, padding: '8px 0 7px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                      background: on ? (fut ? 'rgba(243,148,37,.14)' : 'rgba(229,72,77,.22)') : 'transparent',
                      border: `1.5px ${on && fut ? 'dashed' : 'solid'} ${on ? (fut ? 'var(--gold)' : '#FF6B6F') : 'var(--border)'}`,
                      color: 'var(--ink)', outline: isToday ? '2px solid var(--ink)' : undefined, outlineOffset: 2,
                    }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, lineHeight: '24px', color: on ? 'var(--ink)' : 'var(--ink-muted)' }}>{d.slice(8)}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: on ? (fut ? 'var(--gold-text)' : '#FF6B6F') : 'var(--ink-muted)' }}>{on ? `−${Math.round(cost(d))}` : 'sem jogo'}</span>
                    {warn && <span title="Tem partida no app mas a quadra não foi lançada" style={{ position: 'absolute', top: -5, right: -5, width: 16, height: 16, borderRadius: 999, background: 'var(--gold)', color: 'var(--brand-navy)', fontSize: 11, fontWeight: 800, lineHeight: '16px' }}>!</span>}
                  </button>
                )
              })}
            </div>
            {!ro && future.length > 1 && (
              <button className="btn ghost sm" disabled={busy} onClick={() => markMonth(future, !allOn)}>
                {allOn ? `Desmarcar as próximas de ${MES[mo - 1]}` : `Marcar todas as próximas de ${MES[mo - 1]}`}
              </button>
            )}
          </section>
        )
      })}

      {loose.length > 0 && (
        <section className="card stack" style={{ gap: 6 }}>
          <h2 className="h-title">Quadra lançada fora de quinta</h2>
          <p className="caption muted" style={{ margin: 0 }}>Lançamentos de Quadra com data que não é quinta. Também contam no saldo; dá pra apagar em Lançamentos.</p>
          {loose.map((m) => (
            <div key={m.id} className="between small"><span>{new Date(m.date + 'T12:00').toLocaleDateString('pt-BR')}{m.description ? ` · ${m.description}` : ''}</span><strong style={{ color: 'var(--danger)' }}>−{brl(m.amount)}</strong></div>
          ))}
        </section>
      )}

      {sel && <DaySheet day={sel} on={!!byDay[sel]} amount={byDay[sel] ? cost(sel) : fee} match={matches[sel]} future={sel > today} ro={ro} busy={busy}
        onClose={() => setOpen(null)}
        onToggle={async (v) => { await setGame(sel, v); setOpen(null) }}
        onAmount={async (v) => { await setAmount(sel, v); setOpen(null) }} />}
    </>
  )
}

function Leg({ bg, bd, t, dashed }: { bg: string; bd: string; t: string; dashed?: boolean }) {
  return <span className="row" style={{ gap: 5 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: bg, border: `1.5px ${dashed ? 'dashed' : 'solid'} ${bd}` }} />{t}</span>
}

function DaySheet({ day, on, amount, match, future, ro, busy, onClose, onToggle, onAmount }: {
  day: string; on: boolean; amount: number; match?: Match; future: boolean; ro: boolean; busy: boolean
  onClose: () => void; onToggle: (v: boolean) => void; onAmount: (v: number) => void
}) {
  const [val, setVal] = useState(String(amount).replace('.', ','))
  const dt = new Date(day + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })
  const n = Number(val.replace(',', '.'))
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={`Quinta ${dt}`} onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>{future ? 'Próxima quinta' : 'Quinta que passou'}</p>
          <h2 className="h-l" style={{ fontSize: 24, margin: 0, textTransform: 'capitalize' }}>{dt}</h2>
          {match && <p className="small muted" style={{ margin: '4px 0 0' }}>No app: partida {STATUS_TXT[match.status] ?? match.status}{match.status === 'encerrada' && match.score_preto != null ? ` · ${match.score_preto} x ${match.score_branco}` : ''}</p>}
        </div>
        <div className="grid2">
          <button className={`btn ${on ? 'gold' : 'ghost'}`} disabled={ro || busy} onClick={() => !on && onToggle(true)}>{future ? 'Vai ter jogo' : 'Teve jogo'}</button>
          <button className={`btn ${!on ? 'gold' : 'ghost'}`} disabled={ro || busy} onClick={() => on && onToggle(false)}>Sem jogo</button>
        </div>
        {on && (
          <div className="field">
            <label htmlFor="qv">Valor da quadra nesse dia (R$)</label>
            <div className="row" style={{ gap: 8 }}>
              <input id="qv" className="input" inputMode="decimal" value={val} disabled={ro} onChange={(e) => setVal(e.target.value.replace(/[^0-9.,]/g, ''))} style={{ flex: 1 }} />
              {!ro && <button className="btn gold" disabled={busy || !n || n === amount} onClick={() => onAmount(n)}>Salvar</button>}
            </div>
          </div>
        )}
        <p className="caption muted" style={{ margin: 0 }}>{on ? `Sai ${brl(amount)} do saldo do caixa.` : 'Não sai nada do caixa nesse dia.'}</p>
        <button className="btn ghost block sm" onClick={onClose}>Fechar</button>
      </div>
    </div>
  )
}
