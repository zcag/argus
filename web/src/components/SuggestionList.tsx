import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'

export function SuggestionList({
  options,
  onSelect,
  className,
  compact = false,
}: {
  options: string[]
  onSelect: (option: string) => void
  className?: string
  compact?: boolean
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const [fades, setFades] = useState({ above: false, below: false })

  const updateFades = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const above = list.scrollTop > 1
    const below = list.scrollHeight - list.clientHeight - list.scrollTop > 1
    setFades((current) => current.above === above && current.below === below ? current : { above, below })
  }, [])

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    updateFades()
    const observer = new ResizeObserver(updateFades)
    observer.observe(list)
    return () => observer.disconnect()
  }, [options, updateFades])

  if (!options.length) return null

  return (
    <div className={className}>
      <div className="relative">
        <ul
          ref={listRef}
          aria-label="Suggestions"
          className="max-h-[min(10rem,40dvh)] overflow-x-hidden overflow-y-auto [scrollbar-width:none]"
          onScroll={updateFades}
        >
          {options.map((option) => (
            <li key={option}>
              <button
                type="button"
                className={`btn-ghost btn w-full px-2 py-1.5 font-mono text-[12px] leading-[18px] focus:bg-raised focus:text-ink focus-visible:-outline-offset-2 ${
                  compact ? 'h-8' : ''
                }`}
                onClick={() => onSelect(option)}
              >
                <span className={compact ? 'truncate' : 'min-w-0 wrap-anywhere text-left'}>{option}</span>
              </button>
            </li>
          ))}
        </ul>
        {fades.above && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-linear-to-b from-change/25 to-transparent" />
        )}
        {fades.below && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-linear-to-t from-change/25 to-transparent" />
        )}
      </div>
    </div>
  )
}

export function filterSuggestions(options: string[], selected: string[], input: string) {
  return options.filter((option) => !selected.includes(option) && option.toLowerCase().includes(input.trim().toLowerCase()))
}

export function useSuggestionMenu() {
  const [isOpen, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const open = () => setOpen(true)
  const focusInput = () => inputRef.current?.focus()
  const close = () => {
    focusInput()
    setOpen(false)
  }

  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, menu: HTMLElement | null) => {
    if (event.nativeEvent.isComposing) return
    if (!menu) {
      if (event.target === inputRef.current && (event.key === 'ArrowDown' || event.key === 'Enter' && !event.repeat && inputRef.current?.value.trim() === '')) {
        event.preventDefault()
        open()
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

    const buttons = Array.from(menu.querySelectorAll('button'))
    if (!buttons.length) return

    const index = buttons.findIndex((button) => button === event.target)
    event.preventDefault()
    if (event.key === 'ArrowDown') {
      buttons[index + 1]?.focus()
    } else if (index === 0) {
      focusInput()
    } else {
      buttons[index < 0 ? buttons.length - 1 : index - 1]?.focus()
    }
  }

  return {
    isOpen,
    inputProps: { ref: inputRef, onFocus: open, onClick: open },
    open,
    close,
    focusInput,
    onBlur,
    onKeyDown,
  }
}
