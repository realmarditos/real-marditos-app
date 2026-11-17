import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { RankingRow } from '../lib/types'
import { useHistory, gamesOf, bestWinStreak, awardsOf, rivalries, badgesOf, plural } from '../lib/stats'
import { avatarUri } from '../lib/avatar'
import { IMG } from '../lib/assets'
import { Icon, Raio } from '../components/ui'
import { renderArt } from '../components/ShareArt'

/** A retrospectiva fica disponível em dezembro e janeiro. */
// Só em dezembro: em janeiro o ranking já zerou para a temporada nova
export const wrappedAvailable = () => new Date().getMonth() === 11

type Theme = 'marinho' | 'noite' | 'ouro' | 'branco'
type Slide = { theme: Theme; body: ReactNode }

/** Cores e grafismos de cada fundo da retrospectiva, seguindo a identidade 2026. */
const THEMES: Record<Theme, { bg: string; ink: string; accent: string; muted: string; stripe: string; raio: string; mark: 'escudo' | 'coroa' | 'simbolo' }> = {
  marinho: { bg: 'linear-gradient(165deg,#2F5C9E 0%,#1E3D79 45%,#16172B 100%)', ink: '#FFFFFF', accent: '#F39425', muted: 'rgba(255,255,255,.75)', stripe: 'rgba(127,164,220,.16)', raio: 'rgba(47,92,158,.65)', mark: 'escudo' },
  noite: { bg: '#16172B', ink: '#FFFFFF', accent: '#F39425', muted: '#A4AAC2', stripe: 'rgba(47,92,158,.22)', raio: 'rgba(30,61,121,.75)', mark: 'simbolo' },
  ouro: { bg: 'linear-gradient(165deg,#F7B25A 0%,#F39425 45%,#BD6F1F 100%)', ink: '#16172B', accent: '#1E3D79', muted: 'rgba(22,23,43,.75)', stripe: 'rgba(22,23,43,.10)', raio: 'rgba(189,111,31,.55)', mark: 'coroa' },
  branco: { bg: '#F6F7FA', ink: '#16172B', accent: '#1E3D79', muted: '#5B6384', stripe: 'rgba(30,61,121,.08)', raio: 'rgba(30,61,121,.12)', mark: 'escudo' },
}

export default function Wrapped() {
  const { player } = useAuth()
  const nav = useNavigate()
  const h = useHistory()
  const [rank, setRank] = useState<{ pos: number; row: RankingRow; total: number } | null>(null)
  const season = new Date().getFullYear()
  const [i, setI] = useState(0)
  const [shareImg, setShareImg] = useState<string | null>(null)
  const finalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    supabase.rpc('ranking').then(({ data }) => {
      const rows = (data as RankingRow[]) ?? []
      const k = rows.findIndex((r) => r.player_id === player?.id)
      if (k >= 0) setRank({ pos: k + 1, row: rows[k], total: rows.length })
    })
  }, [player?.id])

  if (!h || !player) return <div className="center-page"><p className="muted">Preparando sua retrospectiva…</p></div>

  const games = gamesOf(h, player.id, season)
  const seasonMatches = h.matches.filter((m) => m.date.startsWith(String(season))).length
  const w = games.filter((g) => g.result === 'V').length
  const e = games.filter((g) => g.result === 'E').length
  const d = games.filter((g) => g.result === 'D').length
  const apr = games.length ? Math.round(((w * 3 + e) / (games.length * 3)) * 100) : 0
  const pres = seasonMatches ? Math.round((games.length / seasonMatches) * 100) : 0
  const streak = bestWinStreak(games)
  const mvps = awardsOf(h, player.id, 'mvp', season)
  const bagres = awardsOf(h, player.id, 'bagre', season)
  const { partner, nemesis, victim } = rivalries(h, player.id, season)
  const unlocked = badgesOf(h, player.id).filter((b) => b.unlocked)

  const T = THEMES
  const Eyebrow = ({ children, color }: { children: ReactNode; color?: string }) => (
    <p style={{ margin: 0, fontFamily: 'var(--font-support)', fontWeight: 600, fontSize: 13, letterSpacing: '.24em', textTransform: 'uppercase', color }}>{children}</p>
  )
  const Big = ({ children, size = 132, color }: { children: ReactNode; size?: number; color?: string }) => (
    <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: size, lineHeight: 0.9, color }}>{children}</p>
  )
  const Title = ({ children, size = 44 }: { children: ReactNode; size?: number }) => (
    <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: size, lineHeight: 1, textTransform: 'uppercase' }}>{children}</h2>
  )
  const Text = ({ children }: { children: ReactNode }) => <p style={{ margin: 0, fontSize: 17, lineHeight: '25px', opacity: 0.92 }}>{children}</p>
  const Box = ({ children, theme, style }: { children: ReactNode; theme: Theme; style?: CSSProperties }) => (
    <div style={{ background: theme === 'ouro' || theme === 'branco' ? 'rgba(22,23,43,.92)' : 'rgba(22,23,43,.55)', color: '#fff', border: `1px solid ${theme === 'ouro' || theme === 'branco' ? 'transparent' : 'rgba(127,164,220,.35)'}`, borderRadius: 14, padding: '12px 14px', ...style }}>{children}</div>
  )
  const Rule = ({ color }: { color: string }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ flex: 1, height: 2, background: color, opacity: 0.7 }} /><img src={IMG.coroa} alt="" style={{ width: 26 }} /><span style={{ flex: 1, height: 2, background: color, opacity: 0.7 }} />
    </div>
  )

  const slides: Slide[] = [
    { theme: 'marinho', body: (
      <>
        <img src={IMG.logo} alt="" style={{ width: 128, alignSelf: 'center', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,.35))' }} />
        <div style={{ textAlign: 'center' }}>
          <Eyebrow color={T.marinho.accent}>Retrospectiva {season}</Eyebrow>
          <Title size={52}>Seu ano no<br />Real Marditos</Title>
        </div>
        <div style={{ alignSelf: 'center', position: 'relative' }}>
          <img src={avatarUri(player.avatar, player.name)} alt="" className="av-frame" style={{ width: 150, height: 150, borderRadius: 24, background: 'var(--avatar-bg)', display: 'block' }} />
          <span style={{ position: 'absolute', left: '50%', bottom: -14, transform: 'translateX(-50%)', background: 'var(--ouro)', color: 'var(--noite)', fontFamily: 'var(--font-display)', fontSize: 20, textTransform: 'uppercase', padding: '3px 14px', borderRadius: 999, whiteSpace: 'nowrap' }}>{player.name}</span>
        </div>
        <p style={{ margin: '10px 0 0', textAlign: 'center', fontSize: 15, opacity: 0.8 }}>Bora relembrar a temporada. Toque para avançar.</p>
      </>
    ) },
    { theme: 'noite', body: (
      <>
        <Eyebrow color={T.noite.accent}>Em campo</Eyebrow>
        <Big color={T.noite.accent}>{games.length}</Big>
        <Title>{games.length === 1 ? 'Quinta jogada' : 'Quintas jogadas'}</Title>
        <div>
          <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${pres}%`, background: 'var(--ouro)', borderRadius: 999 }} />
          </div>
          <p style={{ margin: '8px 0 0', fontFamily: 'var(--font-support)', fontSize: 13, letterSpacing: '.16em', color: T.noite.muted }}>{pres}% DE PRESENÇA</p>
        </div>
        <Text>{seasonMatches ? `Você esteve em ${games.length} das ${seasonMatches} quintas registradas no app.` : 'O app ainda não registrou partidas nesta temporada.'}{pres === 100 && seasonMatches >= 2 ? ' Pé de rato raiz!' : ''}</Text>
      </>
    ) },
    { theme: 'ouro', body: (
      <>
        <Eyebrow color={T.ouro.accent}>Resultados</Eyebrow>
        <Title size={56}>{apr}% de<br />aproveitamento</Title>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {([['Vitórias', w, 'var(--ouro)'], ['Empates', e, '#FFFFFF'], ['Derrotas', d, '#A4AAC2']] as const).map(([l, v, c]) => (
            <Box key={l} theme="ouro" style={{ textAlign: 'center', padding: '14px 6px' }}>
              <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 52, lineHeight: 1, color: c }}>{v}</p>
              <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-support)', fontSize: 11, letterSpacing: '.16em', textTransform: 'uppercase', opacity: 0.85 }}>{l}</p>
            </Box>
          ))}
        </div>
        {streak > 1 && <Text>Sua maior sequência foi de <strong>{streak} vitórias</strong> seguidas.</Text>}
      </>
    ) },
    { theme: 'noite', body: (
      <>
        <img src={IMG.coroa} alt="" style={{ width: 120, alignSelf: 'flex-start', filter: 'drop-shadow(0 0 30px rgba(243,148,37,.45))' }} />
        <Eyebrow color={T.noite.accent}>Rei da noite</Eyebrow>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
          <Big color={T.noite.accent}>{mvps}</Big>
          <Title>{mvps === 1 ? 'vez MVP' : 'vezes MVP'}</Title>
        </div>
        <Text>{mvps ? `A galera te escolheu como o melhor da noite. São +${mvps} no ranking.` : 'Ano que vem a coroa é sua.'}</Text>
        <Rule color="rgba(127,164,220,.6)" />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 64, lineHeight: 1 }}>{bagres}</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 28, textTransform: 'uppercase' }}>{bagres === 1 ? 'vez bagre' : 'vezes bagre'}</span>
        </div>
        <Text>{bagres >= 3 ? 'Patrimônio da zoeira do Real Marditos.' : bagres ? 'Faz parte. Todo craque tem seu dia de bagre.' : 'Escapou da zoeira o ano inteiro. Respeito.'}</Text>
      </>
    ) },
    { theme: 'marinho', body: (
      <>
        <Eyebrow color={T.marinho.accent}>Resenha</Eyebrow>
        <Title size={50}>Duplas e<br />rivalidades</Title>
        {([
          ['Sua dupla', partner, partner && `${plural(partner.wins, 'vitória', 'vitórias')} em ${partner.games} jogos juntos`, 'var(--ouro)'],
          ['Seu carrasco', nemesis, nemesis && `te venceu ${nemesis.losses} ${nemesis.losses === 1 ? 'vez' : 'vezes'}`, '#F07A6A'],
          ['Seu freguês', victim, victim && `você venceu ${victim.wins} ${victim.wins === 1 ? 'vez' : 'vezes'}`, '#4CC38A'],
        ] as const).map(([label, p, txt, c]) => (
          <Box key={label} theme="marinho" style={{ borderLeft: `4px solid ${c}` }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-support)', fontSize: 11, letterSpacing: '.2em', textTransform: 'uppercase', color: c }}>{label}</p>
            <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-display)', fontSize: 30, lineHeight: '32px', textTransform: 'uppercase' }}>{p ? p.name : '—'}</p>
            <p className="small" style={{ margin: 0, opacity: 0.8 }}>{txt || 'Jogos juntos insuficientes'}</p>
          </Box>
        ))}
      </>
    ) },
    { theme: 'branco', body: (
      <>
        <Eyebrow color={T.branco.accent}>Ranking {season}</Eyebrow>
        <Text>Você terminou a temporada em</Text>
        <Big size={168} color={T.branco.accent}>{rank ? rank.pos : '–'}<span style={{ fontFamily: 'var(--font-support)', fontWeight: 700, fontSize: 64, verticalAlign: 'top' }}>º</span></Big>
        <Title>{rank ? `${rank.row.points} pontos` : ''}</Title>
        <Text>{rank?.pos === 1 ? 'Campeão da temporada. A coroa é sua!' : rank && rank.pos <= 3 ? 'No pódio do Real Marditos. Brabo!' : `De ${rank?.total ?? 0} jogadores na disputa.`}</Text>
      </>
    ) },
    { theme: 'noite', body: (
      <>
        <Eyebrow color={T.noite.accent}>Conquistas</Eyebrow>
        <Title size={50}>{unlocked.length} {unlocked.length === 1 ? 'desbloqueada' : 'desbloqueadas'}</Title>
        {unlocked.length === 0 && <Text>Nenhuma conquista desbloqueada ainda. Ano que vem tem mais.</Text>}
        {unlocked.map((b) => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'linear-gradient(100deg, rgba(243,148,37,.18), rgba(30,61,121,.35))', border: '1px solid rgba(243,148,37,.6)', borderRadius: 14, padding: '12px 14px' }}>
            <img src={IMG.coroa} alt="" style={{ width: 30 }} />
            <span style={{ flex: 1, fontFamily: 'var(--font-display)', fontSize: 24, textTransform: 'uppercase' }}>{b.title}</span>
            <span style={{ fontFamily: 'var(--font-support)', fontSize: 12, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ouro)' }}>{b.level}</span>
          </div>
        ))}
      </>
    ) },
    { theme: 'noite', body: (
      <>
        <div ref={finalRef} style={{ position: 'relative', overflow: 'hidden', borderRadius: 22, padding: 20, display: 'flex', flexDirection: 'column', gap: 14, border: '3px solid var(--ouro)', background: THEMES.marinho.bg, color: '#fff' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: `repeating-linear-gradient(24.7deg, ${THEMES.marinho.stripe} 0 1.5px, transparent 1.5px 10px)` }} />
          <Raio color="rgba(47,92,158,.7)" style={{ height: 420, right: -70, top: -40, transform: 'rotate(10deg)' }} />
          <div className="between" style={{ position: 'relative' }}>
            <img src={IMG.logo} alt="" style={{ width: 52 }} />
            <div style={{ textAlign: 'right' }}>
              <p style={{ margin: 0, fontFamily: 'var(--font-support)', fontSize: 11, letterSpacing: '.22em', color: 'var(--ouro)' }}>RETROSPECTIVA</p>
              <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 34, lineHeight: 1 }}>{season}</p>
            </div>
          </div>
          <div className="row" style={{ gap: 12, position: 'relative' }}>
            <img src={avatarUri(player.avatar, player.name)} alt="" style={{ width: 76, height: 76, borderRadius: 16, background: 'var(--avatar-bg)', border: '3px solid #fff', boxSizing: 'border-box' }} />
            <div>
              <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 36, textTransform: 'uppercase', lineHeight: 1 }}>{player.name}</p>
              <p style={{ margin: '6px 0 0', fontFamily: 'var(--font-support)', fontSize: 12, letterSpacing: '.14em', color: 'var(--ouro)' }}>{rank ? `${rank.pos}º NO RANKING · ${rank.row.points} PTS` : ''}</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, position: 'relative' }}>
            {[[games.length, 'jogos'], [w, 'vitórias'], [`${apr}%`, 'aproveit.'], [mvps, 'MVPs'], [bagres, 'bagres'], [`${pres}%`, 'presença']].map(([v, l]) => (
              <div key={String(l)} style={{ background: 'rgba(22,23,43,.55)', border: '1px solid rgba(127,164,220,.3)', borderRadius: 10, padding: '8px 10px' }}>
                <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 30, lineHeight: 1 }}>{v}</p>
                <p style={{ margin: '3px 0 0', fontFamily: 'var(--font-support)', fontSize: 10.5, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.8 }}>{l}</p>
              </div>
            ))}
          </div>
          {partner && <p className="small" style={{ margin: 0, position: 'relative' }}>Dupla do ano: <strong>{partner.name}</strong></p>}
          <p style={{ margin: 0, position: 'relative', fontFamily: 'var(--font-support)', fontSize: 11, letterSpacing: '.22em', opacity: 0.85 }}>REAL MARDITOS FC · NASCEMOS DA RESENHA</p>
        </div>
        <button className="btn gold block" onClick={async (ev) => {
          ev.stopPropagation()
          if (!finalRef.current) return
          let data: string | null = null
          try { await document.fonts.ready; await renderArt(finalRef.current, 1); data = await renderArt(finalRef.current, 3) } catch { data = null }
          if (!data) return
          try {
            const file = new File([await (await fetch(data)).blob()], `retrospectiva-${season}.png`, { type: 'image/png' })
            if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `Minha retrospectiva ${season} · Real Marditos` }); return }
          } catch { /* mostra a imagem */ }
          setShareImg(data)
        }}>Compartilhar retrospectiva</button>
      </>
    ) },
  ]

  const s = slides[i]
  const th = THEMES[s.theme]
  const go = (delta: number) => setI((k) => Math.max(0, Math.min(slides.length - 1, k + delta)))
  const mark = th.mark === 'coroa' ? IMG.coroaBranco : th.mark === 'simbolo' ? IMG.simboloBranco : IMG.escudoBranco

  return (
    <div style={{ minHeight: '100dvh', background: th.bg, color: th.ink, display: 'flex', flexDirection: 'column', maxWidth: 480, margin: '0 auto', position: 'relative', overflow: 'hidden' }}
      onClick={(e) => { const x = e.clientX - (e.currentTarget.getBoundingClientRect().left); go(x < e.currentTarget.clientWidth / 3 ? -1 : 1) }}>
      {/* grafismos: listras do uniforme, raio e marca d'água */}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, backgroundImage: `repeating-linear-gradient(24.7deg, ${th.stripe} 0 1.5px, transparent 1.5px 12px)`, pointerEvents: 'none' }} />
      <Raio color={th.raio} style={{ height: '78%', right: -90, top: '6%', transform: 'rotate(12deg)' }} />
      <img src={mark} alt="" aria-hidden="true" style={{ position: 'absolute', width: 300, left: -90, bottom: -70, opacity: th.ink === '#FFFFFF' ? 0.07 : 0.10, filter: th.ink === '#FFFFFF' ? 'none' : 'invert(1)', pointerEvents: 'none' }} />

      <div style={{ position: 'relative', display: 'flex', gap: 4, padding: 'calc(env(safe-area-inset-top) + 12px) 12px 0' }} aria-hidden="true">
        {slides.map((_, k) => <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: th.ink, opacity: k <= i ? 0.95 : 0.22 }} />)}
      </div>
      <div className="between" style={{ position: 'relative', padding: '8px 12px 8px 16px' }}>
        <span className="row" style={{ gap: 8 }}>
          <img src={IMG.escudo} alt="" style={{ width: 24 }} />
          <span style={{ fontFamily: 'var(--font-support)', fontWeight: 600, fontSize: 12, letterSpacing: '.2em' }}>RETROSPECTIVA {season}</span>
        </span>
        <span className="row" style={{ gap: 4 }}>
          <span style={{ fontFamily: 'var(--font-support)', fontSize: 12, letterSpacing: '.12em', opacity: 0.7 }}>{String(i + 1).padStart(2, '0')}/{String(slides.length).padStart(2, '0')}</span>
          <button aria-label="Fechar retrospectiva" onClick={(e) => { e.stopPropagation(); nav('/') }} style={{ background: 'none', border: 0, color: 'inherit', width: 44, height: 44 }}>
            <span style={{ fontSize: 26, lineHeight: 1 }}>×</span>
          </button>
        </span>
      </div>
      <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18, padding: '0 24px 56px' }}>
        {s.body}
      </div>
      {i < slides.length - 1 && (
        <p className="caption" style={{ position: 'absolute', bottom: 'calc(env(safe-area-inset-bottom) + 16px)', left: 0, right: 0, textAlign: 'center', opacity: 0.6, margin: 0, fontFamily: 'var(--font-support)', letterSpacing: '.16em', textTransform: 'uppercase' }}>
          toque para continuar <span style={{ display: 'inline-block', transform: 'scaleX(-1)' }}><Icon name="back" size={12} /></span>
        </p>
      )}
      {shareImg && (
        <div className="sheet-bg" style={{ alignItems: 'center' }} onClick={(e) => { e.stopPropagation(); setShareImg(null) }}>
          <div className="stack" style={{ alignItems: 'center', padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <img src={shareImg} alt="Sua retrospectiva" style={{ width: 320, maxWidth: '90vw', borderRadius: 16 }} />
            <p className="small" style={{ margin: 0, color: 'var(--ink)' }}>Segure a imagem para salvar ou compartilhar.</p>
            <button className="btn ghost sm" onClick={() => setShareImg(null)}>Fechar</button>
          </div>
        </div>
      )}
    </div>
  )
}
