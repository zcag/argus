import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentProps, Dispatch, ReactNode, SetStateAction } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ago, host, humanInterval, parseList, shotUrl, until } from './api'
import type { Watch } from './api'
import { VigilStrip, parseTicks } from './components/VigilStrip'
import { ModeGlyph, MODE_LABEL } from './components/ModeGlyph'
import { Lockup, Mark } from './components/Mark'
import { SuggestionList, filterSuggestions, useSuggestionMenu } from './components/SuggestionList'

type Filter = 'all' | 'changed' | 'quiet' | 'failing' | 'paused'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'changed', label: 'Changed' },
  { id: 'quiet', label: 'Quiet' },
  { id: 'failing', label: 'Failing' },
  { id: 'paused', label: 'Paused' },
]

const DAY = 86_400_000

let lastSelectedTags: string[] = []

const matches = (w: Watch, f: Filter) => {
  if (f === 'all') return true
  if (f === 'paused') return !w.enabled
  if (f === 'failing') return w.last_status === 'error'
  if (f === 'changed') return !!w.last_change_at && Date.now() - w.last_change_at < DAY
  return w.enabled && w.last_status !== 'error' && !(w.last_change_at && Date.now() - w.last_change_at < DAY)
}

export function Board() {
  const [watches, setWatches] = useState<Watch[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedTags, setSelectedTags] = useState(lastSelectedTags)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  const { tags, tagsByWatch } = useMemo(() => {
    const tagsByWatch = new Map(
      (watches ?? []).map((w) => [w.id, parseList(w.tags).filter((tag) => typeof tag === 'string')]),
    )
    const tags = [...new Set(Array.from(tagsByWatch.values()).flat())]
    return { tags, tagsByWatch }
  }, [watches])

  const load = () => api.watches().then(setWatches).catch(() => {})

  useEffect(() => {
    load()
    const t = setInterval(load, 10_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    lastSelectedTags = selectedTags
  }, [selectedTags])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? '')
      if (typing) return
      if (e.key === 'n') {
        e.preventDefault()
        navigate('/new')
      }
      if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (watches ?? [])
      .filter((w) => matches(w, filter))
      .filter((w) => {
        const watchTags = tagsByWatch.get(w.id)
        return selectedTags.every((tag) => watchTags?.includes(tag))
      })
      .filter((w) => !q || w.name.toLowerCase().includes(q) || w.url.toLowerCase().includes(q))
  }, [watches, filter, selectedTags, tagsByWatch, query])

  const changedToday = (watches ?? []).filter((w) => matches(w, 'changed')).length
  const failing = (watches ?? []).filter((w) => w.last_status === 'error').length

  const runNow = async (id: number) => {
    setBusy(id)
    try {
      await api.runCheck(id)
      await load()
    } catch {
      /* the card's error state will show it */
    } finally {
      setBusy(null)
    }
  }

  const toggle = async (w: Watch) => {
    await api.update(w.id, { enabled: w.enabled ? 0 : 1 })
    load()
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-ground/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <Link to="/" aria-label="argus — all watches">
            <Lockup />
          </Link>

          <p className="font-mono text-[12px] text-dim">
            {watches?.length ?? '—'} watching
            {changedToday > 0 && <span className="text-change-ink"> · {changedToday} changed today</span>}
            {failing > 0 && <span className="text-warn"> · {failing} failing</span>}
          </p>

          <div className="ml-auto flex items-center gap-2">
            <Link className="btn-ghost btn px-2" to="/settings" title="Notification settings">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7">
                <circle cx="12" cy="12" r="3.2" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span className="sr-only">Notification settings</span>
            </Link>
            <Link className="btn btn-primary" to="/new">
              Watch a page
            </Link>
          </div>
        </div>

        {/* Filters and search belong together — both narrow what's already listed. */}
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-1 px-5 pb-2">
          {FILTERS.map((f) => {
            const n = (watches ?? []).filter((w) => matches(w, f.id)).length
            return (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded px-2 py-1 font-mono text-[12px] tracking-wide transition-colors ${
                  filter === f.id ? 'bg-raised text-ink' : 'text-faint hover:text-dim'
                }`}
              >
                {f.label} <span className="opacity-60">{n}</span>
              </button>
            )
          })}

          <SearchInput
            ref={searchRef}
            labelClassName="ml-auto"
            className="w-36"
            icon={
              <>
                <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </>
            }
            placeholder="Filter by name  /"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <TagSearch
            tags={tags}
            selectedTags={selectedTags}
            setSelectedTags={setSelectedTags}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-5 py-6">
        {watches === null ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(288px,1fr))] gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty hasAny={watches.length > 0} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(288px,1fr))] gap-4">
            {visible.map((w) => (
              <Card
                key={w.id}
                watch={w}
                busy={busy === w.id}
                onRun={() => runNow(w.id)}
                onToggle={() => toggle(w)}
              />
            ))}
          </div>
        )}
      </main>

    </div>
  )
}

function SearchInput({
  icon,
  labelClassName = '',
  className = '',
  ...inputProps
}: ComponentProps<'input'> & { icon: ReactNode; labelClassName?: string }) {
  return (
    <label className={`flex items-center gap-1.5 text-faint focus-within:text-dim ${labelClassName}`}>
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
        {icon}
      </svg>
      <input
        {...inputProps}
        className={`border-0 bg-transparent py-1 font-mono text-[12px] text-ink placeholder:text-faint focus:outline-none ${className}`}
      />
    </label>
  )
}

function TagSearch({
  tags,
  selectedTags,
  setSelectedTags,
}: {
  tags: string[]
  selectedTags: string[]
  setSelectedTags: Dispatch<SetStateAction<string[]>>
}) {
  const [tagInput, setTagInput] = useState('')
  const tagDropdownRef = useRef<HTMLDivElement>(null)
  const tagMenu = useSuggestionMenu()
  const tagSuggestions = tagMenu.isOpen ? filterSuggestions(tags, selectedTags, tagInput) : []

  const selectTag = (tag: string | null) => {
    setSelectedTags((current) => {
      if (tag === null) return []
      return current.includes(tag) ? current : [...current, tag]
    })
    setTagInput('')
    tagMenu.close()
  }

  return (
    <div
      className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
      onKeyDown={(e) => tagMenu.onKeyDown(e, tagDropdownRef.current)}
      onBlur={tagMenu.onBlur}
    >
      <div className="relative w-36">
        <SearchInput
          icon={
            <>
              <path
                d="M2 2.5h5.2L14 9.3 9.3 14 2 6.7V2.5Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <circle cx="5.2" cy="5.2" r=".8" fill="currentColor" />
            </>
          }
          {...tagMenu.inputProps}
          aria-label="Filter by tag"
          className="min-w-0 flex-1"
          placeholder="Filter by tag"
          value={tagInput}
          onChange={(e) => {
            setTagInput(e.target.value)
            tagMenu.open()
            tagDropdownRef.current?.querySelector('ul')?.scrollTo({ top: 0 })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing && tagSuggestions.length === 1) {
              e.preventDefault()
              selectTag(tagSuggestions[0])
            }
          }}
        />
        {tagMenu.isOpen && (
          <div ref={tagDropdownRef} className="panel absolute top-full left-0 z-30 mt-1 w-full p-1 shadow-lg">
            <button
              type="button"
              aria-pressed={selectedTags.length === 0}
              className="btn-ghost btn w-full px-2 py-1.5 font-mono text-[12px] focus:bg-raised focus:text-ink focus-visible:-outline-offset-2 aria-pressed:bg-raised aria-pressed:text-ink"
              onClick={() => selectTag(null)}
            >
              All tags
            </button>
            <SuggestionList options={tagSuggestions} onSelect={selectTag} compact />
            {tags.length === 0 && <p className="px-2 py-1.5 font-mono text-[11px] text-faint">No tags yet</p>}
          </div>
        )}
      </div>
      {selectedTags.map((tag) => (
        <button
          key={tag}
          type="button"
          aria-label={`Remove tag ${tag}`}
          className="chip max-w-full border border-change/50 bg-change/12 text-change-ink hover:bg-change/20"
          onClick={() => {
            setSelectedTags((current) => current.filter((item) => item !== tag))
            tagMenu.focusInput()
          }}
        >
          <span className="truncate">{tag}</span>
          <span aria-hidden="true">✕</span>
        </button>
      ))}
    </div>
  )
}

function Card({
  watch,
  busy,
  onRun,
  onToggle,
}: {
  watch: Watch
  busy: boolean
  onRun: () => void
  onToggle: () => void
}) {
  const recentlyChanged = !!watch.last_change_at && Date.now() - watch.last_change_at < DAY
  const failing = watch.last_status === 'error'
  const paused = !watch.enabled

  return (
    <article
      className={`panel group relative overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.5),0_12px_28px_-16px_rgba(0,0,0,0.8)]
        transition-[border-color,transform,box-shadow] duration-150 hover:-translate-y-0.5
        hover:shadow-[0_2px_4px_rgba(0,0,0,0.5),0_18px_36px_-18px_rgba(0,0,0,0.9)] ${
          recentlyChanged ? 'border-change/50' : failing ? 'border-warn/45' : 'hover:border-edge'
        } ${paused ? 'opacity-60' : ''}`}
    >
      <Link to={`/w/${watch.id}`} className="block">
        <div className="shot-bg relative aspect-[16/10] overflow-hidden border-b border-line">
          {watch.last_shot_id ? (
            <img
              src={shotUrl(watch.last_shot_id)}
              alt=""
              loading="lazy"
              onLoad={(e) => e.currentTarget.classList.remove('opacity-0')}
              className="h-full w-full object-cover object-top opacity-0 transition-opacity duration-300"
            />
          ) : watch.preview ? (
            <div className="flex h-full flex-col justify-center gap-1.5 px-3">
              <span className="lbl">Last change</span>
              <pre className="overflow-hidden font-mono text-[12px] leading-[1.7] whitespace-pre-wrap">
                {watch.preview.split('\n').map((line, i) => (
                  <span
                    key={i}
                    className={`block truncate ${line.startsWith('+') ? 'text-quiet' : 'text-change-ink/85'}`}
                  >
                    {line}
                  </span>
                ))}
              </pre>
            </div>
          ) : (
            /* No capture yet — say what's being watched rather than showing a bare mark. */
            <div className="flex h-full flex-col items-center justify-center gap-2 text-faint/70">
              <ModeGlyph mode={watch.mode} className="h-6 w-6" />
              <span className="lbl">
                {watch.last_check_at ? 'no change yet' : 'not checked yet'}
              </span>
            </div>
          )}
          {recentlyChanged && (
            <span className="chip absolute right-2 bottom-2 border border-change/50 bg-ground/85 text-change-ink">
              changed {ago(watch.last_change_at)}
            </span>
          )}
        </div>
      </Link>

      <div className="space-y-2.5 p-3">
        <div className="flex items-start gap-2">
          <StateDot watch={watch} />
          <div className="min-w-0 flex-1">
            <Link to={`/w/${watch.id}`} className="block truncate text-sm hover:text-change-ink">
              {watch.name}
            </Link>
            <p className="truncate font-mono text-[12px] text-faint">{host(watch.url)}</p>
          </div>
          <span className="shrink-0" title={`${MODE_LABEL[watch.mode]} watch`}>
            <ModeGlyph mode={watch.mode} className="text-faint mt-0.5 h-3.5 w-3.5" />
            <span className="sr-only">{MODE_LABEL[watch.mode]} watch</span>
          </span>
        </div>

        <VigilStrip ticks={parseTicks(watch.ticks)} />

        <div className="flex items-center justify-between font-mono text-[12px] text-faint">
          <span>{watch.last_check_at ? ago(watch.last_check_at) : 'not checked yet'}</span>
          <span className="transition-opacity group-hover:opacity-0">
            {paused ? 'paused' : `next ${until(watch.next_run_at)} · every ${humanInterval(watch.interval_sec)}`}
          </span>
        </div>

        {failing && (
          <p className="truncate rounded border border-warn/30 bg-warn/8 px-2 py-1 font-mono text-[11px] text-warn">
            {watch.last_error}
          </p>
        )}
      </div>

      <div className="absolute right-2 bottom-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <button className="btn px-2 py-1 text-xs" onClick={onRun} disabled={busy}>
          {busy ? 'Checking…' : 'Check now'}
        </button>
        <button className="btn px-2 py-1 text-xs" onClick={onToggle}>
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>
    </article>
  )
}

/** Mirrors the real card's shape so the grid doesn't jump when data lands. */
function CardSkeleton() {
  return (
    <div className="panel overflow-hidden" aria-hidden="true">
      <div className="shimmer aspect-[16/10] border-b border-line" />
      <div className="space-y-2.5 p-3">
        <div className="shimmer h-3.5 w-2/3 rounded" />
        <div className="shimmer h-3 w-1/3 rounded" />
        <div className="shimmer h-6 rounded" />
        <div className="shimmer h-3 w-1/2 rounded" />
      </div>
    </div>
  )
}

function StateDot({ watch }: { watch: Watch }) {
  const [cls, label] = !watch.enabled
    ? ['bg-faint', 'Paused']
    : watch.last_status === 'error'
      ? ['bg-warn', 'Failing']
      : watch.running
        ? ['bg-quiet breathe', 'Checking now']
        : ['bg-quiet/70', 'Watching']
  return <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} title={label} />
}

function Empty({ hasAny }: { hasAny: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 py-28 text-center">
      <Mark className="h-9 text-faint/60" />
      <div>
        <p className="text-sm text-dim">{hasAny ? 'Nothing matches this filter.' : 'Nothing is being watched yet.'}</p>
        {!hasAny && (
          <p className="mt-1 text-xs text-faint">
            Point argus at a page and it will tell you when it changes.
          </p>
        )}
      </div>
      {!hasAny && (
        <Link className="btn btn-primary" to="/new">
          Watch a page
        </Link>
      )}
    </div>
  )
}
