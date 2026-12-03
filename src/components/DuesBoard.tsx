/**
 * Quadro de mensalidades: jogadores nas linhas, meses nas colunas (como a planilha da diretoria).
 * Serve no app (tabela rolável) e como arte de cobrança para o grupo do WhatsApp.
 */
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { brl } from '../lib/pix'
import { IMG } from '../lib/assets'
import { isLate, monthISO, type Due, type Player } from '../lib/types'

export type CellState = 'pago' | 'deve' | 'aberto' | 'aguardando' | 'isento'
export type BoardRow = { id: string; name: string; gk: boolean; cells: { state: CellState; amount: number }[]; owed: number; owedMonths: number }
export type Board = { months: string[]; rows: BoardRow[]; dueDay: number; pixKey: string | null }

const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
export const monthShort = (iso: string) => MES[Number(iso.slice(5, 7)) - 1]

function addMonth(iso: string, n: number) {
  const [y, m] = iso.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

/** Carrega todas as mensalidades e monta o quadro. */
export function useDuesBoard(reloadKey = 0): Board | null {
  const [board, setBoard] = useState<Board | null>(null)
  useEffect(() => {
    Promise.all([
      supabase.from('dues').select('*'),
      supabase.from('players').select('id,name,is_goalkeeper,is_guest,approved').order('name'),
      supabase.from('club_settings').select('due_day,pix_key').maybeSingle(),
    ]).then(([{ data: d }, { data: p }, { data: s }]) => {
      const dues = (d as Due[]) ?? []
      const dueDay = (s as { due_day?: number } | null)?.due_day ?? 10
      const pixKey = (s as { pix_key?: string | null } | null)?.pix_key ?? null
      if (!dues.length) { setBoard({ months: [], rows: [], dueDay, pixKey }); return }
      const first = dues.map((x) => x.month).sort()[0]
      const last = [monthISO(), ...dues.map((x) => x.month)].sort().pop()!
      const months: string[] = []
      for (let m = first; m <= last; m = addMonth(m, 1)) months.push(m)
      const byKey = new Map(dues.map((x) => [`${x.player_id}|${x.month}`, x]))
      const players = ((p as (Player & { approved?: boolean })[]) ?? []).filter((x) => !x.is_guest && x.approved !== false)
      const rows: BoardRow[] = players.map((pl) => {
        let owed = 0, owedMonths = 0
        const cells = months.map((m) => {
          const due = byKey.get(`${pl.id}|${m}`)
          if (!due) return { state: 'isento' as CellState, amount: 0 }
          const amount = Number(due.amount)
          if (due.status === 'pago') return { state: 'pago' as CellState, amount }
          if (due.status === 'informado') return { state: 'aguardando' as CellState, amount }
          if (isLate(due, dueDay)) { owed += amount; owedMonths++; return { state: 'deve' as CellState, amount } }
          return { state: 'aberto' as CellState, amount }
        })
        return { id: pl.id, name: pl.name, gk: pl.is_goalkeeper, cells, owed, owedMonths }
      }).filter((r) => r.cells.some((c) => c.state !== 'isento'))
      setBoard({ months, rows, dueDay, pixKey })
    })
  }, [reloadKey])
  return board
}

const CELL: Record<CellState, { bg: string; fg: string; label: (a: number) => string }> = {
  pago: { bg: 'rgba(76,195,138,.18)', fg: '#4CC38A', label: (a) => `R$ ${Math.round(a)}` },
  deve: { bg: 'rgba(229,72,77,.22)', fg: '#FF6B6F', label: () => 'DEVE' },
  aberto: { bg: 'rgba(243,148,37,.16)', fg: '#F39425', label: () => 'ABERTO' },
  aguardando: { bg: 'rgba(93,134,198,.25)', fg: '#9DBBE8', label: () => 'CONF.' },
  isento: { bg: 'transparent', fg: 'rgba(220,221,226,.35)', label: () => '—' },
}

/** Tabela no app: rola para o lado, com o nome fixo na esquerda. */
export function DuesGrid({ board, me }: { board: Board; me?: string }) {
  if (!board.months.length) return <p className="small muted" style={{ margin: 0 }}>Nenhuma mensalidade registrada ainda.</p>
  const cellW = 50
  return (
    <div style={{ overflowX: 'auto', margin: '0 -16px', padding: '0 16px' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: '0 3px', fontSize: 12, minWidth: '100%' }}>
        <thead>
          <tr>
            <th style={{ position: 'sticky', left: 0, background: 'var(--surface)', textAlign: 'left', padding: '0 8px 4px 0', fontFamily: 'var(--font-support)', fontSize: 10, letterSpacing: '.1em', color: 'var(--ink-muted)', zIndex: 1 }}>JOGADOR</th>
            {board.months.map((m) => <th key={m} style={{ width: cellW, minWidth: cellW, fontFamily: 'var(--font-support)', fontSize: 10, letterSpacing: '.08em', color: m === monthISO() ? 'var(--gold-text)' : 'var(--ink-muted)', paddingBottom: 4 }}>{monthShort(m)}</th>)}
          </tr>
        </thead>
        <tbody>
          {board.rows.map((r) => (
            <tr key={r.id}>
              <td style={{ position: 'sticky', left: 0, background: 'var(--surface)', padding: '0 8px 0 0', whiteSpace: 'nowrap', fontWeight: r.id === me ? 700 : 500, color: r.owed ? '#FF6B6F' : 'var(--ink)', zIndex: 1 }}>
                {r.name}{r.gk ? <span className="caption muted"> · GOL</span> : null}
              </td>
              {r.cells.map((c, i) => (
                <td key={i} style={{ padding: '0 2px' }}>
                  <span style={{ display: 'block', textAlign: 'center', borderRadius: 6, padding: '5px 0', background: CELL[c.state].bg, color: CELL[c.state].fg, fontWeight: 700, fontSize: c.state === 'pago' ? 11 : 9, letterSpacing: c.state === 'pago' ? 0 : '.04em' }}>{CELL[c.state].label(c.amount)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DuesLegend() {
  const items: [CellState, string][] = [['pago', 'Pago (valor)'], ['deve', 'Atrasado'], ['aberto', 'Mês aberto'], ['aguardando', 'Aguardando confirmação'], ['isento', 'Isento']]
  return (
    <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
      {items.map(([k, l]) => (
        <span key={k} className="row caption" style={{ gap: 4 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: k === 'isento' ? 'var(--surface-raised)' : CELL[k].fg }} />{l}
        </span>
      ))}
    </div>
  )
}

// ---------- Arte de cobrança (WhatsApp) ----------
const NAVY = '#16172B', SURFACE = '#1C2142', RAISED = '#243060', GOLD = '#F39425', INK = '#FFFFFF', MUTED = '#A4AAC2', RED = '#FF6B6F'
const DISPLAY = '"Marditos Display", "Oswald", "Arial Narrow", sans-serif'
const SUPPORT = '"Oswald", "Arial Narrow", sans-serif'
const stripes = 'repeating-linear-gradient(24.7deg, rgba(47,92,158,.22) 0 1.5px, transparent 1.5px 12px)'

/** Imagem do quadro: últimos 6 meses, quem deve em destaque e a chave Pix. */
export function DuesArt({ board }: { board: Board }) {
  const months = board.months.slice(-6)
  const off = board.months.length - months.length
  const rows = board.rows.map((r) => ({ ...r, cells: r.cells.slice(off) })).filter((r) => r.cells.some((c) => c.state !== 'isento'))
  const debtors = [...board.rows].filter((r) => r.owed > 0).sort((a, b) => b.owed - a.owed)
  const total = debtors.reduce((t, r) => t + r.owed, 0)
  const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const nameW = 92, cellW = Math.floor((360 - 28 - nameW) / Math.max(months.length, 1))
  return (
    <div style={{ width: 360, background: `${stripes}, ${NAVY}`, color: INK, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 14px 10px' }}>
        <img src={IMG.escudo} alt="" style={{ width: 44 }} />
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontFamily: DISPLAY, fontSize: 30, lineHeight: '30px', letterSpacing: '.02em' }}>MENSALIDADES</p>
          <p style={{ margin: '2px 0 0', fontFamily: SUPPORT, fontSize: 10, letterSpacing: '.14em', color: GOLD }}>REAL MARDITOS FC · ATUALIZADO EM {today}</p>
        </div>
      </div>

      <div style={{ padding: '0 14px' }}>
        <div style={{ display: 'flex', gap: 2, padding: '0 0 4px' }}>
          <span style={{ width: nameW, fontFamily: SUPPORT, fontSize: 9, letterSpacing: '.12em', color: MUTED }}>JOGADOR</span>
          {months.map((m) => <span key={m} style={{ width: cellW, textAlign: 'center', fontFamily: SUPPORT, fontSize: 9, letterSpacing: '.08em', color: MUTED }}>{monthShort(m)}</span>)}
        </div>
        {rows.map((r, i) => (
          <div key={r.id} style={{ display: 'flex', gap: 2, alignItems: 'center', padding: '2px 0', background: i % 2 ? 'transparent' : 'rgba(255,255,255,.03)' }}>
            <span style={{ width: nameW, fontSize: 11, fontWeight: 600, color: r.owed ? RED : INK, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingLeft: 4, boxSizing: 'border-box' }}>{r.name}</span>
            {r.cells.map((c, j) => (
              <span key={j} style={{ width: cellW, textAlign: 'center', borderRadius: 4, padding: '3px 0', fontSize: c.state === 'pago' ? 9.5 : 8, whiteSpace: 'nowrap', fontWeight: 700, background: CELL[c.state].bg, color: CELL[c.state].fg }}>{CELL[c.state].label(c.amount)}</span>
            ))}
          </div>
        ))}
      </div>

      <div style={{ margin: '12px 14px 0', padding: 12, borderRadius: 10, background: debtors.length ? 'rgba(229,72,77,.14)' : 'rgba(76,195,138,.14)', border: `1px solid ${debtors.length ? RED : '#4CC38A'}` }}>
        {debtors.length ? <>
          <p style={{ margin: '0 0 6px', fontFamily: DISPLAY, fontSize: 20, letterSpacing: '.02em', color: RED }}>BORA ACERTAR, RAPAZIADA</p>
          {debtors.map((d) => (
            <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '2px 0' }}>
              <span style={{ fontWeight: 600 }}>{d.name} <span style={{ color: MUTED, fontWeight: 400 }}>· {d.owedMonths} {d.owedMonths === 1 ? 'mês' : 'meses'}</span></span>
              <span style={{ fontWeight: 700, color: RED }}>{brl(d.owed)}</span>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${RAISED}`, marginTop: 6, paddingTop: 6, fontSize: 12 }}>
            <span style={{ color: MUTED }}>Total em aberto</span><span style={{ fontWeight: 700 }}>{brl(total)}</span>
          </div>
        </> : <p style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, color: '#4CC38A' }}>PATOTA EM DIA!</p>}
      </div>

      {board.pixKey && (
        <div style={{ margin: '10px 14px 0', padding: '8px 12px', borderRadius: 10, background: SURFACE, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: SUPPORT, fontSize: 10, letterSpacing: '.12em', color: GOLD }}>PIX</span>
          <span style={{ fontSize: 12, fontWeight: 600 }}>{board.pixKey}</span>
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', padding: '10px 0 4px', fontSize: 9, color: MUTED }}>
        <span><b style={{ color: '#4CC38A' }}>R$</b> pago</span><span><b style={{ color: RED }}>DEVE</b> atrasado</span><span><b style={{ color: GOLD }}>ABERTO</b> no prazo</span><span>— isento</span>
      </div>
      <p style={{ margin: 0, padding: '6px 0 14px', textAlign: 'center', fontFamily: SUPPORT, fontSize: 9, letterSpacing: '.14em', color: MUTED }}>PAGOU? AVISA NO APP EM "JÁ PAGUEI"</p>
    </div>
  )
}
