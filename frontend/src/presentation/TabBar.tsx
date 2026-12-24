import { useLayoutEffect, useRef, useState } from 'react'
import { Check, List, Pencil, Plus, Trash2, X } from 'lucide-react'
import { maxTabs } from '../domain/note'
import { tabName, titleLimit, type NoteTab } from '../domain/tabs'
import { Modal } from './ui'

type Props = {
  tabs: NoteTab[]
  active: number
  busy: boolean
  select: (index: number) => void
  add: () => void
  rename: (index: number) => void
  remove: (index: number) => void
  list: () => void
}

export function TabBar({ tabs, active, busy, select, add, rename, remove, list }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const label = tabName(tabs[active], active)
  useLayoutEffect(() => {
    const row = strip.current!
    const selected = row.querySelector<HTMLElement>('.tab-slot.selected')!
    function updateEdges() {
      row.classList.toggle('more-left', row.scrollLeft > 1)
      row.classList.toggle('more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 1)
    }
    function reveal() {
      // Only scroll the tab strip, leaving the editor and mobile keyboard in place.
      const bounds = row.getBoundingClientRect()
      const tab = selected.getBoundingClientRect()
      const margin = Math.min(16, Math.max(0, (bounds.width - tab.width) / 2))
      if (tab.right > bounds.right - margin) row.scrollLeft += tab.right - bounds.right + margin
      else if (tab.left < bounds.left + margin) row.scrollLeft += tab.left - bounds.left - margin
      updateEdges()
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(row)
    observer.observe(selected)
    row.addEventListener('scroll', updateEdges, { passive: true })
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', updateEdges)
    }
  }, [active, label, tabs.length])

  return <div className="tabs-row">
    <div className="tabs" ref={strip} role="tablist" aria-label="Note tabs">
      {tabs.map((tab, i) => {
        const selected = active === i
        const title = tabName(tab, i)
        return <div className={'tab-slot' + (selected ? ' selected' : '')} role="presentation" key={i}>
          <button role="tab" aria-selected={selected} title={title} tabIndex={selected ? 0 : -1}
            aria-controls="note-panel" id={'tab-' + i} onClick={() => select(i)}
            onDoubleClick={() => { if (!busy) rename(i) }}
            onKeyDown={e => {
              if (e.key === 'F2' && !busy) {
                e.preventDefault()
                rename(i)
                return
              }
              const destinations: Record<string, number> = {
                ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length,
                Home: 0, End: tabs.length - 1,
              }
              const next = destinations[e.key]
              if (typeof next !== 'number') return
              e.preventDefault()
              select(next)
              strip.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[next]?.focus()
            }}>
            <span dir="auto">{title}</span>
          </button>
          {selected && <button className="tab-pencil" aria-label="Rename tab" title="Rename tab (F2)"
            disabled={busy} onClick={() => rename(i)}><Pencil size={15}/></button>}
        </div>
      })}
    </div>
    <button className="icon add-tab" title="Add tab" aria-label="Add tab" disabled={busy || tabs.length >= maxTabs}
      onClick={add}><Plus size={20}/></button>
    {tabs.length > 1 && <>
      <button className="icon list-tabs" title="All tabs" aria-label="All tabs" onClick={list} disabled={busy}>
        <List size={19}/><span>{tabs.length}</span>
      </button>
      <button className="icon remove-tab" title="Remove current tab" aria-label="Remove current tab"
        disabled={busy} onClick={() => remove(active)}><X size={18}/></button>
    </>}
  </div>
}

export function TabList({ tabs, active, select, rename, remove, close }:
  Pick<Props, 'tabs' | 'active' | 'select' | 'rename' | 'remove'> & { close: () => void }) {
  return <Modal title="All tabs" close={close}>
    <div className="tab-list">
      {tabs.map((tab, index) => {
        const title = tabName(tab, index)
        return <div key={index} className="tab-list-row">
          <button aria-current={active === index} className="pick-tab" onClick={() => { select(index); close() }}>
            {active === index ? <Check size={17}/> : <small>{index + 1}</small>}
            <span dir="auto">{title}</span>
          </button>
          <button className="icon" aria-label={'Rename ' + title} onClick={() => rename(index)}><Pencil size={17}/></button>
          <button className="icon" aria-label={'Remove ' + title} onClick={() => remove(index)}><Trash2 size={17}/></button>
        </div>
      })}
    </div>
  </Modal>
}

export function RenameTab({ tab, index, apply, close }: {
  tab: NoteTab, index: number, apply: (title: string) => void, close: () => void
}) {
  const [value, setValue] = useState(tab.title || '')
  const automatic = tabName({ text: tab.text }, index)
  return <Modal title="Rename tab" close={close}>
    <form onSubmit={e => { e.preventDefault(); apply(value.trim()) }}>
      <div className="form-field">
        <label htmlFor="tab-title">Tab name</label>
        <input className="title-input" id="tab-title" data-focus dir="auto" autoComplete="off" spellCheck={false}
          enterKeyHint="done" maxLength={titleLimit} placeholder={automatic} aria-describedby="rename-hint"
          value={value} onFocus={e => e.target.select()} onChange={e => setValue(e.target.value)} />
      </div>
      <p className="rename-hint" id="rename-hint">Leave blank to use the first line of your note.</p>
      <div className="confirm">
        <button type="button" className="secondary" onClick={close}>Cancel</button>
        <button className="primary" type="submit">{tab.title && !value.trim() ? 'Use automatic name' : 'Rename'}</button>
      </div>
    </form>
  </Modal>
}
