import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { DIMENSIONS, formatMonth, overallScore, type Review } from '../lib/types.ts'

// Chart tokens (see dataviz palette: series slot 1 + recessive grid/text inks)
const SERIES = '#257de0'
const GRID = '#e2e8f0'
const AXIS_TEXT = '#64748b'
const SURFACE = '#ffffff'

const shortMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('en-US', { month: 'short' })
}

/** Overall score (average of the three dimensions) per month, oldest → newest. */
export function TrendChart({ reviews }: { reviews: Review[] }) {
  const data = [...reviews].sort((a, b) => a.review_month.localeCompare(b.review_month))
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const height = 200
  const m = { top: 20, right: 28, bottom: 28, left: 28 }
  const iw = Math.max(0, width - m.left - m.right)
  const ih = height - m.top - m.bottom
  const x = (i: number) => m.left + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw)
  const y = (v: number) => m.top + ((5 - v) / 4) * ih

  const values = data.map(overallScore)
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')
  const area = `${line} L${x(values.length - 1)},${y(1)} L${x(0)},${y(1)} Z`

  // Thin out x labels when space is tight.
  const labelEvery = Math.max(1, Math.ceil((data.length * 44) / Math.max(iw, 1)))

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    for (let i = 1; i < data.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setActive(best)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setActive((a) => Math.min(data.length - 1, (a ?? -1) + 1))
    if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? data.length) - 1))
    if (e.key === 'Escape') setActive(null)
  }

  const last = values.length - 1
  const a = active !== null ? data[active] : null

  return (
    <div ref={wrapRef} className="relative">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Overall score by month: ${data.map((r, i) => `${formatMonth(r.review_month)} ${values[i]}`).join(', ')}`}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        className="block touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
      >
        {/* grid + y ticks */}
        {[1, 2, 3, 4, 5].map((t) => (
          <g key={t}>
            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={m.left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS_TEXT}>
              {t}
            </text>
          </g>
        ))}

        {/* x labels */}
        {data.map((r, i) =>
          i % labelEvery === 0 || i === last ? (
            <text key={r.id} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={AXIS_TEXT}>
              {shortMonth(r.review_month)}
            </text>
          ) : null,
        )}

        {/* crosshair */}
        {active !== null && (
          <line x1={x(active)} x2={x(active)} y1={m.top} y2={y(1)} stroke="#94a3b8" strokeWidth={1} />
        )}

        {/* series */}
        <path d={area} fill={SERIES} opacity={0.1} />
        <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <circle
            key={data[i].id}
            cx={x(i)}
            cy={y(v)}
            r={active === i ? 6 : 4}
            fill={SERIES}
            stroke={SURFACE}
            strokeWidth={2}
          />
        ))}

        {/* end label: latest value only */}
        {active === null && (
          <text x={x(last)} y={y(values[last]) - 12} textAnchor="middle" fontSize={12} fontWeight={600} fill="#0f172a">
            {values[last].toFixed(1)}
          </text>
        )}
      </svg>

      {/* tooltip: values lead, labels follow */}
      {a && active !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 w-44 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(x(active) - 88, 0), Math.max(width - 176, 0)) }}
        >
          <div className="mb-2 font-medium text-slate-500">{formatMonth(a.review_month)}</div>
          <div className="mb-2 flex items-center gap-2">
            <span className="h-0.5 w-3 rounded" style={{ background: SERIES }} />
            <span className="text-base font-semibold tabular-nums text-slate-900">{values[active].toFixed(1)}</span>
            <span className="text-slate-500">Overall</span>
          </div>
          {DIMENSIONS.map((d) => (
            <div key={d.key} className="flex justify-between py-0.5">
              <span className="text-slate-500">{d.label}</span>
              <span className="font-semibold tabular-nums text-slate-900">{a[d.key]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Tiny trend line for a single 1–5 dimension. Decorative: the number beside it carries the value. */
export function Sparkline({ values }: { values: number[] }) {
  const w = 84
  const h = 32
  const pad = 4
  if (values.length < 2) return null
  const x = (i: number) => pad + (i / (values.length - 1)) * (w - pad * 2)
  const y = (v: number) => pad + ((5 - v) / 4) * (h - pad * 2)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')
  const li = values.length - 1
  return (
    <svg width={w} height={h} aria-hidden className="shrink-0 overflow-visible">
      <path d={d} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(li)} cy={y(values[li])} r={3.5} fill={SERIES} stroke={SURFACE} strokeWidth={2} />
    </svg>
  )
}
