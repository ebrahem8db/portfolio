import { useEffect, useRef, useState } from 'react'

const N = 18
const COLORS = { bg: '#12203f', grid: 'rgba(239,230,210,0.05)', snake: '#ffd35e', head: '#fff1b8', food: '#ff5a5a', grass: '#58b368' }

function readBest() { try { return Number(localStorage.getItem('snake-best')) || 0 } catch { return 0 } }

export default function Snake({ t, onClose }) {
  const canvasRef = useRef(null)
  const boxRef = useRef(null)
  const game = useRef(null)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(readBest)
  const [state, setState] = useState('idle') // idle | playing | over

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const g = (game.current = { snake: [], dir: [1, 0], next: [1, 0], food: [0, 0], state: 'idle', score: 0 })
    const placeFood = () => {
      do { g.food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)] } while (g.snake.some(([x, y]) => x === g.food[0] && y === g.food[1]))
    }
    const reset = () => { g.snake = [[6, 9], [5, 9], [4, 9]]; g.dir = [1, 0]; g.next = [1, 0]; g.score = 0; setScore(0); placeFood() }
    const draw = () => {
      const s = canvas.width / N
      ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = COLORS.grid
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if ((i + j) % 2) ctx.fillRect(i * s, j * s, s, s)
      ctx.fillStyle = COLORS.food; ctx.fillRect(g.food[0] * s + 2, g.food[1] * s + 2, s - 4, s - 4)
      ctx.fillStyle = COLORS.grass; ctx.fillRect(g.food[0] * s + s * 0.45, g.food[1] * s - 1, s * 0.2, 4)
      g.snake.forEach(([x, y], i) => { ctx.fillStyle = i ? COLORS.snake : COLORS.head; ctx.fillRect(x * s + 1, y * s + 1, s - 2, s - 2) })
    }
    const step = () => {
      if (g.state !== 'playing') return
      g.dir = g.next
      const head = [g.snake[0][0] + g.dir[0], g.snake[0][1] + g.dir[1]]
      const hit = head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || g.snake.some(([x, y]) => x === head[0] && y === head[1])
      if (hit) {
        g.state = 'over'; setState('over')
        setBest((b) => { const nb = Math.max(b, g.score); try { localStorage.setItem('snake-best', String(nb)) } catch { /* ignore */ } return nb })
        return
      }
      g.snake.unshift(head)
      if (head[0] === g.food[0] && head[1] === g.food[1]) { g.score += 1; setScore(g.score); placeFood() } else g.snake.pop()
      draw()
    }
    const turn = (dx, dy) => {
      if (g.state !== 'playing') { reset(); g.state = 'playing'; setState('playing') }
      if (dx === -g.dir[0] && dy === -g.dir[1]) return
      g.next = [dx, dy]
    }
    g.turn = turn
    reset(); draw()
    const timer = setInterval(step, 125)
    const keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return }
      const k = keys[e.key]
      if (k) { e.preventDefault(); turn(k[0], k[1]) }
    }
    let touch = null
    const onStart = (e) => { const p = e.touches[0]; touch = [p.clientX, p.clientY] }
    const onMove = (e) => {
      if (!touch) return
      e.preventDefault()
      const p = e.touches[0]; const dx = p.clientX - touch[0], dy = p.clientY - touch[1]
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return
      if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy))
      touch = [p.clientX, p.clientY]
    }
    window.addEventListener('keydown', onKey)
    canvas.addEventListener('touchstart', onStart, { passive: true })
    canvas.addEventListener('touchmove', onMove, { passive: false })
    const prev = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    boxRef.current?.focus()
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', onKey)
      canvas.removeEventListener('touchstart', onStart)
      canvas.removeEventListener('touchmove', onMove)
      document.documentElement.style.overflow = prev
    }
  }, [onClose])

  const press = (dx, dy) => () => game.current?.turn(dx, dy)

  return (
    <div className="snake-veil" role="dialog" aria-modal="true" aria-label={t.title} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="snake-box" ref={boxRef} tabIndex={-1}>
        <div className="snake-head">
          <strong>{t.title}</strong>
          <span>{t.score} <b>{score}</b></span>
          <span>{t.best} <b>{best}</b></span>
          <button className="snake-close" onClick={onClose} aria-label={t.close}>×</button>
        </div>
        <canvas ref={canvasRef} width={432} height={432} />
        <p className="snake-msg" aria-live="polite">{state === 'over' ? t.over : state === 'idle' ? t.start : '\u00a0'}</p>
        <div className="dpad" dir="ltr">
          <button onClick={press(0, -1)} aria-label={t.up} className="d-up">▲</button>
          <button onClick={press(-1, 0)} aria-label={t.left} className="d-left">◀</button>
          <button onClick={press(1, 0)} aria-label={t.right} className="d-right">▶</button>
          <button onClick={press(0, 1)} aria-label={t.down} className="d-down">▼</button>
        </div>
      </div>
    </div>
  )
}
