import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { renderArt } from '../components/ShareArt'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { Player, RankingRow } from '../lib/types'
import { avatarUri } from '../lib/avatar'
import { Icon, Raio } from '../components/ui'
import { IMG } from '../lib/assets'
import { Badges, Rivalries } from '../components/Achievements'

const SHAPE = 'polygon(14% 0, 86% 0, 100% 7%, 100% 88%, 50% 100%, 0 88%, 0 7%)'
/** Acabamento dos cards: ouro, prata e bronze no pódio; marinho com moldura ouro para o resto. */
type Tier = { frame: string; bg: string; ink: string; accent: string; raio: string; stripe: string; ring: string; crown: 'ouro' | 'azul' }
const TIERS: Record<number, Tier> = {
  1: { frame: 'linear-gradient(135deg,#FFF1B8 0%,#F0B43C 30%,#9A6512 55%,#F7D36A 78%,#B77B1C 100%)',
       bg: 'linear-gradient(160deg,#FCE59A 0%,#EDB648 45%,#C98A22 100%)', ink: '#2A1A04', accent: '#5C3A06',
       raio: 'rgba(189,111,31,.38)', stripe: 'rgba(92,58,6,.13)', ring: '#FFF6DA', crown: 'azul' },
  2: { frame: 'linear-gradient(135deg,#FFFFFF 0%,#C9CED6 30%,#6E7684 55%,#E8EBF0 78%,#8C94A1 100%)',
       bg: 'linear-gradient(160deg,#F4F6F9 0%,#CDD2DA 45%,#9AA2AE 100%)', ink: '#16172B', accent: '#1E3D79',
       raio: 'rgba(110,118,132,.32)', stripe: 'rgba(30,61,121,.10)', ring: '#FFFFFF', crown: 'azul' },
  3: { frame: 'linear-gradient(135deg,#FFD9B5 0%,#D08A52 30%,#7A4219 55%,#E8A877 78%,#8E5228 100%)',
       bg: 'linear-gradient(160deg,#F6C9A0 0%,#D69361 45%,#A5622F 100%)', ink: '#24120A', accent: '#4E2810',
       raio: 'rgba(122,66,25,.32)', stripe: 'rgba(78,40,16,.13)', ring: '#FFEBD8', crown: 'azul' },
}
const BASE_TIER: Tier = {
  frame: 'linear-gradient(135deg,#FFD08A 0%,#F39425 32%,#BD6F1F 58%,#F7B25A 82%,#BD6F1F 100%)',
  bg: 'linear-gradient(160deg,#2F5C9E 0%,#1E3D79 50%,#16172B 100%)', ink: '#FFFFFF', accent: '#F39425',
  raio: 'rgba(47,92,158,.6)', stripe: 'rgba(127,164,220,.13)', ring: '#FFFFFF', crown: 'ouro',
}

export default function PlayerCard() {
  const { id } = useParams()
  const { player: me } = useAuth()
  const nav = useNavigate()
  const pid = id ?? me?.id
  const [p, setP] = useState<Player | null>(null)
  const [row, setRow] = useState<RankingRow | null>(null)
  const [pos, setPos] = useState(0)
  const [total, setTotal] = useState(0)
  const season = new Date().getFullYear()
  const [img, setImg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pid) return
    Promise.all([
      supabase.from('players').select('*').eq('id', pid).maybeSingle(),
      supabase.rpc('ranking'),
      supabase.from('matches').select('id,date').eq('status', 'encerrada'),
    ]).then(([{ data: pl }, { data: rk }, { data: ms }]) => {
      const s = season
      setP(pl as Player)
      const rows = (rk as RankingRow[]) ?? []
      const i = rows.findIndex((r) => r.player_id === pid)
      setRow(rows[i] ?? null)
      setPos(i + 1)
      setTotal(((ms as { date: string }[]) ?? []).filter((m) => Number(m.date.slice(0, 4)) === s).length)
    })
  }, [pid])

  if (!p) return <main className="screen no-tabs"><p className="muted">Carregando…</p></main>

  const g = row?.games ?? 0
  const apr = g ? Math.round((((row?.wins ?? 0) * 3 + (row?.draws ?? 0)) / (g * 3)) * 100) : 0
  const pre = total ? Math.round((g / total) * 100) : 0
  const stats: [string, string | number][] = [
    ['PTS', row?.points ?? 0], ['JOG', g], ['VIT', row?.wins ?? 0],
    ['MVP', row?.mvps ?? 0], ['APR', `${apr}%`], ['PRE', `${pre}%`],
  ]
  const t = TIERS[pos] ?? BASE_TIER

  async function share() {
    if (!cardRef.current) return
    setBusy(true)
    let data: string | null = null
    try {
      try { await document.fonts.ready } catch { /* sem suporte */ }
      await renderArt(cardRef.current, 1) // primeira passada acerta as fontes no iPhone
      data = await renderArt(cardRef.current, 3)
    } catch {
      data = null
    }
    setBusy(false)
    if (!data) return
    try {
      const blob = await (await fetch(data)).blob()
      const file = new File([blob], `card-${p!.name.toLowerCase()}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Card do ${p!.name} · Real Marditos FC` })
        return
      }
    } catch { /* sem compartilhamento: mostra a imagem */ }
    setImg(data)
  }

  return (
    <main className="screen no-tabs" style={{ alignItems: 'center' }}>
      <header className="between" style={{ width: '100%' }}>
        <button onClick={() => nav(-1)} aria-label="Voltar" className="btn ghost" style={{ width: 44, height: 44, padding: 0, borderRadius: 999 }}><Icon name="back" size={20} /></button>
        <h1 className="h-l" style={{ fontSize: 24 }}>Card</h1>
        <span style={{ width: 44 }} />
      </header>

      {/* O card: fundo do próprio card para a imagem exportada sair completa */}
      <div ref={cardRef} style={{ padding: 16, background: 'var(--bg)' }}>
        <div style={{ width: 300, height: 450, position: 'relative', background: t.frame, color: t.ink, clipPath: SHAPE }}>
          <div style={{ position: 'absolute', inset: 5, background: t.bg, clipPath: SHAPE, overflow: 'hidden' }}>
            {/* texturas: listras do uniforme, raio, brilho e medalhão */}
            <div style={{ position: 'absolute', inset: 0, backgroundImage: `repeating-linear-gradient(24.7deg, ${t.stripe} 0 1.5px, transparent 1.5px 9px)` }} />
            <Raio color={t.raio} style={{ height: 560, left: 70, top: -60, transform: 'rotate(10deg)' }} />
            <img src={pos > 0 && pos <= 3 ? IMG.medalhaoBranco : IMG.medalhaoBranco} alt="" style={{ position: 'absolute', width: 250, left: -70, bottom: -80, opacity: pos > 0 && pos <= 3 ? 0.18 : 0.07 }} />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(118deg, rgba(255,255,255,.38) 0%, rgba(255,255,255,0) 32%, rgba(255,255,255,0) 70%, rgba(255,255,255,.12) 100%)' }} />
          </div>

          {/* posição no ranking */}
          <div style={{ position: 'absolute', top: 30, left: 22, width: 76, textAlign: 'center', lineHeight: 1 }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-support)', fontWeight: 700, fontSize: 58, lineHeight: '58px', color: t.accent, letterSpacing: '-.02em' }}>
              {pos || '–'}<span style={{ fontSize: 26, verticalAlign: 'top', marginLeft: 1, lineHeight: '34px' }}>º</span>
            </p>
            <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-support)', fontWeight: 500, fontSize: 11, letterSpacing: '.2em', opacity: 0.85 }}>RANKING</p>
            <img src={pos === 1 ? (t.crown === 'azul' ? IMG.coroaAzul : IMG.coroa) : IMG.escudo} alt="" style={{ width: pos === 1 ? 46 : 38, marginTop: 10 }} />
            {p.shirt_number != null && <p style={{ margin: '6px 0 0', fontFamily: 'var(--font-display)', fontSize: 22 }}>#{p.shirt_number}</p>}
          </div>

          <img src={avatarUri(p.avatar, p.name)} alt={`Avatar de ${p.name}`}
            style={{ position: 'absolute', top: 28, right: 22, width: 160, height: 160, borderRadius: 18, background: 'var(--avatar-bg)', border: `4px solid ${t.ring}`, boxShadow: '0 10px 24px rgba(0,0,0,.35)', boxSizing: 'border-box' }} />

          <div style={{ position: 'absolute', top: 198, left: 22, right: 22, textAlign: 'center' }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 40, lineHeight: '42px', textTransform: 'uppercase', letterSpacing: '.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 14px 8px' }}>
              <span style={{ flex: 1, height: 2, background: t.accent, opacity: 0.8 }} />
              <img src={t.crown === 'azul' ? IMG.coroaAzul : IMG.coroa} alt="" style={{ width: 22 }} />
              <span style={{ flex: 1, height: 2, background: t.accent, opacity: 0.8 }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', rowGap: 6 }}>
              {stats.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, lineHeight: '30px' }}>{v}</span>
                  <span style={{ marginTop: 2, fontFamily: 'var(--font-support)', fontWeight: 600, fontSize: 10, lineHeight: '12px', letterSpacing: '.18em', opacity: 0.8 }}>{k}</span>
                </div>
              ))}
            </div>
          </div>
          <p style={{ position: 'absolute', left: 0, right: 0, bottom: 56, margin: 0, textAlign: 'center', fontFamily: 'var(--font-support)', fontSize: 10.5, fontWeight: 500, letterSpacing: '.22em', opacity: 0.85 }}>
            REAL MARDITOS FC · {season}{p.role && p.role !== 'membro' ? ` · ${p.role.toUpperCase()}` : ''}
          </p>
        </div>
      </div>

      <p className="caption muted" style={{ margin: 0, textAlign: 'center', maxWidth: 320 }}>
        PTS pontos · JOG jogos · VIT vitórias · MVP prêmios de MVP · APR aproveitamento · PRE presença nas quintas
      </p>
      <div className="stack" style={{ width: '100%' }}>
        <button className="btn gold block" disabled={busy} onClick={share}>{busy ? 'Gerando imagem…' : 'Compartilhar card'}</button>
        {p.id === me?.id && <Link to="/perfil/avatar" className="btn ghost block sm" style={{ textDecoration: 'none' }}>Mudar avatar</Link>}
      </div>

      <div className="stack" style={{ width: '100%', gap: 16 }}>
        <Badges playerId={p.id} />
        <Rivalries playerId={p.id} self={p.id === me?.id} />
      </div>

      {img && (
        <div className="sheet-bg" style={{ alignItems: 'center' }} onClick={() => setImg(null)}>
          <div className="stack" style={{ alignItems: 'center', padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <img src={img} alt={`Card de ${p.name}`} style={{ width: 300, maxWidth: '90vw' }} />
            <p className="small" style={{ margin: 0, textAlign: 'center' }}>Segure a imagem para salvar ou compartilhar.</p>
            <a href={img} download={`card-${p.name.toLowerCase()}.png`} className="btn ghost sm">Baixar imagem</a>
            <button className="btn ghost sm" onClick={() => setImg(null)}>Fechar</button>
          </div>
        </div>
      )}
    </main>
  )
}
