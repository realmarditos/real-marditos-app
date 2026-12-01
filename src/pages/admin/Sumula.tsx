import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, errorText } from '../../lib/supabase'
import type { Attendance, Match, Player, Settings, Team } from '../../lib/types'
import { SETTINGS_COLS } from '../../lib/types'
import { AdminHeader, formatDate, useToast } from '../../components/ui'
import { uploadMatchPhoto } from '../../lib/photos'

type AttP = Attendance & { players: Pick<Player, 'name' | 'is_goalkeeper' | 'is_guest'> }
type Slot = { team: Team; played: boolean }
const TEAM_NAME: Record<Team, string> = { preto: 'Azul', branco: 'Branco' }

export default function Sumula() {
  const [match, setMatch] = useState<Match | null | undefined>(undefined)
  const [recent, setRecent] = useState<Match[]>([])
  const [att, setAtt] = useState<AttP[]>([])
  // Escalação editável: quem está em cada time e se jogou. Só grava no "Salvar".
  const [lineup, setLineup] = useState<Record<string, Slot>>({})
  const [people, setPeople] = useState<Player[]>([])
  const [addId, setAddId] = useState('')
  const [addTeam, setAddTeam] = useState<Team>('preto')
  const [guestName, setGuestName] = useState('')
  const [score, setScore] = useState({ preto: 0, branco: 0 })
  const [settings, setSettings] = useState<Settings | null>(null)
  const [busy, setBusy] = useState(false)
  const { toast, toastNode } = useToast()

  const open = useCallback(async (m: Match | null) => {
    setMatch(m)
    if (!m) return
    setScore({ preto: m.score_preto ?? 0, branco: m.score_branco ?? 0 })
    const { data } = await supabase.from('attendances').select('*, players(name,is_goalkeeper,is_guest)').eq('match_id', m.id).not('team', 'is', null)
    const rows = (data as AttP[]) ?? []
    setAtt(rows)
    setLineup(Object.fromEntries(rows.map((a) => [a.player_id, { team: a.team as Team, played: a.played }])))
    setAddId(''); setGuestName('')
  }, [])

  const load = useCallback(async (keepId?: string) => {
    const [{ data: m }, { data: r }, { data: s }, { data: ps }] = await Promise.all([
      supabase.from('matches').select('*').eq('status', 'times_postados').order('date', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('matches').select('*').eq('status', 'encerrada').order('date', { ascending: false }).limit(3),
      supabase.from('club_settings').select(SETTINGS_COLS).maybeSingle(),
      supabase.from('players').select('*').neq('approved', false).order('name'),
    ])
    setPeople((ps as Player[]) ?? [])
    setRecent((r as Match[]) ?? [])
    setSettings(s as Settings)
    if (keepId) {
      const { data: k } = await supabase.from('matches').select('*').eq('id', keepId).maybeSingle()
      open((k as Match) ?? null)
    } else open((m as Match) ?? null)
  }, [open])
  useEffect(() => { load() }, [load])

  async function onPhoto(file?: File) {
    if (!file || !match) return
    setBusy(true)
    try {
      const url = await uploadMatchPhoto(match.id, file)
      const { error } = await supabase.from('matches').update({ photo_url: url }).eq('id', match.id)
      if (error) throw error
      setMatch({ ...match, photo_url: url })
      toast('Foto publicada no Marditos da Noite')
    } catch (e) {
      toast(errorText(e))
    }
    setBusy(false)
  }

  const byId = (id: string) => people.find((p) => p.id === id)
  const nameOf = (id: string) => byId(id)?.name ?? att.find((a) => a.player_id === id)?.players.name ?? '?'
  const setSlot = (id: string, patch: Partial<Slot>) => setLineup({ ...lineup, [id]: { ...lineup[id], ...patch } })
  function removeFromLineup(id: string) { const next = { ...lineup }; delete next[id]; setLineup(next) }
  function addToLineup(id: string) {
    if (!id) return
    setLineup({ ...lineup, [id]: { team: addTeam, played: true } })
    setAddId('')
  }
  async function addGuest() {
    if (!guestName.trim()) return toast('Digite o nome do convidado.')
    setBusy(true)
    const { data, error } = await supabase.from('players')
      .insert({ name: guestName.trim(), is_guest: true, is_goalkeeper: false }).select('*').single()
    setBusy(false)
    if (error) return toast(errorText(error))
    const p = data as Player
    setPeople([...people, p])
    setLineup({ ...lineup, [p.id]: { team: addTeam, played: true } })
    setGuestName('')
    toast(`${p.name} entrou no time ${TEAM_NAME[addTeam]}`)
  }

  async function save() {
    if (!match) return
    const counts = { preto: 0, branco: 0 }
    Object.values(lineup).forEach((x) => { counts[x.team]++ })
    if (!counts.preto || !counts.branco) return toast('Cada time precisa de pelo menos um jogador.')
    setBusy(true)
    const before = Object.fromEntries(att.map((a) => [a.player_id, a]))
    const ids = new Set([...Object.keys(before), ...Object.keys(lineup)])
    for (const id of ids) {
      const was = before[id], now = lineup[id]
      let error = null
      if (now && !was) {
        // entrou na escalação depois (não tinha confirmado ou estava fora dos times)
        ;({ error } = await supabase.from('attendances').upsert(
          { match_id: match.id, player_id: id, rsvp: 'vou', team: now.team, played: now.played, is_reserve: false },
          { onConflict: 'match_id,player_id' }))
      } else if (!now && was) {
        // saiu: não jogou, não leva ponto
        ;({ error } = await supabase.from('attendances').update({ team: null, played: false }).eq('match_id', match.id).eq('player_id', id))
      } else if (now && was && (now.team !== was.team || now.played !== was.played)) {
        ;({ error } = await supabase.from('attendances').update({ team: now.team, played: now.played }).eq('match_id', match.id).eq('player_id', id))
      }
      if (error) { setBusy(false); return toast(errorText(error)) }
    }
    const { error } = await supabase.from('matches').update({ score_preto: score.preto, score_branco: score.branco, status: 'encerrada' }).eq('id', match.id)
    setBusy(false)
    if (error) return toast(errorText(error))
    toast(match.status === 'encerrada' ? 'Súmula corrigida' : 'Súmula lançada. Votação aberta!')
    load(match.id)
  }

  if (match === undefined) return <main className="screen"><AdminHeader title="Súmula" /><p className="muted">Carregando…</p></main>

  const s = settings ?? { pts_win: 3, pts_draw: 1, pts_loss: 0, pts_presence: 1 } as Settings
  const result = score.preto === score.branco ? 'E' : score.preto > score.branco ? 'preto' : 'branco'
  const pts = (t: Team) => s.pts_presence + (result === 'E' ? s.pts_draw : result === t ? s.pts_win : s.pts_loss)
  const why = (t: Team) => (result === 'E' ? 'empate + presença' : result === t ? 'vitória + presença' : 'presença')

  return (
    <main className="screen">
      <AdminHeader title="Súmula" right={match ? <p className="small muted" style={{ margin: '0 0 6px' }}>{formatDate(match.date)}</p> : undefined} />

      {!match && (
        <section className="card stack">
          <p style={{ margin: 0 }}>Nenhum jogo com times postados esperando súmula.</p>
          <Link to="/adm/jogo" className="small">Ir para o jogo</Link>
        </section>
      )}

      {match && (
        <>
          {match.status === 'encerrada' && <p className="small gold-text" style={{ margin: 0 }}>Corrigindo a súmula de {formatDate(match.date)}. Salvar recalcula o ranking.</p>}
          <section className="card lg grid2" style={{ gap: 12 }}>
            {(['preto', 'branco'] as Team[]).map((t) => (
              <div key={t} className="stack" style={{ alignItems: 'center' }}>
                <label htmlFor={`g-${t}`} className="h-title" style={{ fontSize: 16 }}>Time {t === 'preto' ? 'Azul' : 'Branco'}</label>
                <div className="row" style={{ gap: 10 }}>
                  <button className="btn ghost" style={{ width: 44, height: 44, padding: 0, borderRadius: 999, fontSize: 22 }} aria-label={`Menos um gol do ${t}`}
                    onClick={() => setScore({ ...score, [t]: Math.max(0, score[t] - 1) })}>−</button>
                  <input id={`g-${t}`} inputMode="numeric" value={score[t]} onChange={(e) => setScore({ ...score, [t]: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                    style={{ width: 64, height: 64, textAlign: 'center', border: 0, borderRadius: 12, background: 'var(--surface-raised)', color: 'var(--ink)', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 40 }} />
                  <button className="btn ghost" style={{ width: 44, height: 44, padding: 0, borderRadius: 999, fontSize: 22 }} aria-label={`Mais um gol do ${t}`}
                    onClick={() => setScore({ ...score, [t]: score[t] + 1 })}>+</button>
                </div>
              </div>
            ))}
          </section>

          <section className="card stack">
            <h2 className="h-title" style={{ fontSize: 18 }}>Pontos desta noite</h2>
            {(['preto', 'branco'] as Team[]).map((t) => (
              <div key={t} className="between small">
                <span>Time {t === 'preto' ? 'Azul' : 'Branco'} <span className="muted">· {why(t)}</span></span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18, color: 'var(--gold-text)' }}>+{pts(t)} cada</span>
              </div>
            ))}
            <p className="caption muted" style={{ margin: 0 }}>Quem não jogou não leva ponto. O ponto do MVP entra quando a votação fechar, 24h depois do jogo. Pode mexer na escalação aqui embaixo antes e depois de lançar.</p>
          </section>

          {(['preto', 'branco'] as Team[]).map((t) => {
            const ids = Object.keys(lineup).filter((id) => lineup[id].team === t).sort((x, y) => nameOf(x).localeCompare(nameOf(y)))
            const other: Team = t === 'preto' ? 'branco' : 'preto'
            return (
              <section key={t} className="card stack" style={{ gap: 4 }}>
                <div className="between" style={{ marginBottom: 6 }}>
                  <h2 className="h-title" style={{ fontSize: 18 }}>Time {TEAM_NAME[t]}</h2>
                  <span className="caption muted">{ids.length} {ids.length === 1 ? 'jogador' : 'jogadores'}</span>
                </div>
                {ids.length === 0 && <p className="small muted" style={{ margin: 0 }}>Ninguém neste time.</p>}
                {ids.map((id) => {
                  const p = byId(id)
                  return (
                    <div key={id} className="row" style={{ gap: 10, minHeight: 44 }}>
                      <input type="checkbox" aria-label={`${nameOf(id)} jogou`} checked={lineup[id].played} onChange={(e) => setSlot(id, { played: e.target.checked })} style={{ width: 20, height: 20, accentColor: 'var(--gold)' }} />
                      <span style={{ flex: 1, opacity: lineup[id].played ? 1 : 0.5 }}>{nameOf(id)}{p?.is_goalkeeper ? ' · GOL' : ''}{p?.is_guest ? <span className="caption muted"> · convidado</span> : null}</span>
                      <button className="btn ghost sm" style={{ height: 32, padding: '0 10px' }} onClick={() => setSlot(id, { team: other })} aria-label={`Passar ${nameOf(id)} pro time ${TEAM_NAME[other]}`}>→ {TEAM_NAME[other]}</button>
                      <button className="btn ghost sm" style={{ height: 32, width: 32, padding: 0, fontSize: 16 }} onClick={() => removeFromLineup(id)} aria-label={`Tirar ${nameOf(id)} da súmula`}>×</button>
                    </div>
                  )
                })}
              </section>
            )
          })}

          <section className="card stack" style={{ gap: 10 }}>
            <h2 className="h-title" style={{ fontSize: 18 }}>Adicionar quem jogou</h2>
            <div className="row" role="radiogroup" aria-label="Time de quem vai entrar" style={{ gap: 6 }}>
              {(['preto', 'branco'] as Team[]).map((t) => <button key={t} role="radio" aria-checked={addTeam === t} className={`chip ${addTeam === t ? 'on' : ''}`} onClick={() => setAddTeam(t)}>Time {TEAM_NAME[t]}</button>)}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <select className="input" aria-label="Jogador" value={addId} onChange={(e) => setAddId(e.target.value)} style={{ flex: 1 }}>
                <option value="">Escolha da lista…</option>
                {people.filter((p) => !lineup[p.id]).map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_guest ? ' (convidado)' : ''}</option>)}
              </select>
              <button className="btn blue sm" disabled={!addId} onClick={() => addToLineup(addId)}>Adicionar</button>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" placeholder="Ou um convidado novo" aria-label="Nome do convidado novo" value={guestName} onChange={(e) => setGuestName(e.target.value)} style={{ flex: 1 }} />
              <button className="btn ghost sm" disabled={busy || !guestName.trim()} onClick={addGuest}>Criar</button>
            </div>
            <p className="caption muted" style={{ margin: 0 }}>Tirou alguém por engano? É só adicionar de novo. Nada muda até você salvar. Convidado joga mas não leva ponto.</p>
          </section>

          <button className="btn gold block" disabled={busy} onClick={save}>{busy ? 'Salvando…' : match.status === 'encerrada' ? 'Salvar correção' : 'Lançar no ranking'}</button>

          {match.status === 'encerrada' && (
            <section className="card stack" style={{ gap: 12 }}>
              <h2 className="h-title" style={{ fontSize: 18 }}>Marditos da Noite</h2>
              {match.photo_url
                ? <img src={match.photo_url} crossOrigin="anonymous" alt="Foto do time vencedor" style={{ width: '100%', borderRadius: 12, display: 'block' }} />
                : <p className="small muted" style={{ margin: 0 }}>Poste a foto do time vencedor. Ela aparece no início e na galeria do ano.</p>}
              <label className="btn ghost block sm" style={{ cursor: 'pointer' }}>
                {busy ? 'Enviando…' : match.photo_url ? 'Trocar foto' : 'Escolher foto'}
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => onPhoto(e.target.files?.[0])} />
              </label>
            </section>
          )}
        </>
      )}

      {recent.length > 0 && (
        <section className="stack">
          <p className="eyebrow">Corrigir súmula anterior</p>
          {recent.map((m) => (
            <button key={m.id} className="list-row" onClick={() => open(m)}>
              <span style={{ flex: 1 }}>{formatDate(m.date)}</span>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>{m.score_preto} × {m.score_branco}</span>
            </button>
          ))}
        </section>
      )}
      {toastNode}
    </main>
  )
}
