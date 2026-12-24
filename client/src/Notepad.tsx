import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, Check, CircleAlert, Copy, Download, FilePlus2, FileLock2, FileUp,
  KeyRound, Link2, LoaderCircle, LockKeyhole, MoreHorizontal, Save, ShieldCheck, Trash2, X,
} from 'lucide-react'
import { Conflict, RateLimit, loadNote, removeNote, writeNote } from './api'
import { derive, randomHex, seal, TooLarge, unseal } from './crypto'
import type { Access } from './crypto'
import type { Envelope } from '../../shared/note'
import { Brand, Modal, PasswordField, ThemeButton } from './ui'
import { createBackup, downloadFile } from './backup'
import { Restore } from './Restore'
import { RenameTab, TabBar, TabList } from './TabBar'
import { exportText, tabName, type NoteTab } from './tabs'
import './editor.css'

type Opened = { tabs: NoteTab[], access?: Access }
type Status = 'loading' | 'failed' | 'locked' | 'open'
type Popup = 'password' | 'change' | 'menu' | 'delete' | 'lock' | 'close' | 'conflict' | 'link' | 'download' | 'restore' | 'rename' | 'tabs'
const throttled = 'Too many requests. Wait a minute and try again.'

function Centered({ children }: { children: ReactNode }) {
  return <div className="editor-shell">
    <header className="editor-header"><Brand/><ThemeButton/></header>
    <main className="center"><div className="panel">{children}</div></main>
  </div>
}

function Unlock({ name, note, open }: { name: string, note: Envelope, open: (data: Opened) => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    setBusy(true)
    try {
      open(await unseal(name, note, password))
    } catch {
      setError('Couldn’t unlock this note. Check your password or reload to get the latest version.')
      setBusy(false)
    }
  }
  return <Centered>
    <div className="feature-icon"><LockKeyhole size={27}/></div>
    <h1>Unlock your note</h1>
    <p className="note-path">/{name}</p>
    <form onSubmit={e => { e.preventDefault(); void submit() }}>
      <PasswordField label="Password" current value={password} onChange={v => { setPassword(v); setError('') }} disabled={busy}/>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy} className="primary full">{busy ? 'Unlocking…' : 'Unlock note'} <ArrowRight size={18}/></button>
    </form>
    <p className="hint"><ShieldCheck size={16}/> Decrypted only in this browser</p>
    <a href="/" className="link"><ArrowLeft size={16}/>Back to home</a>
  </Centered>
}

export default function Notepad({ name }: { name: string }) {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('')
  const [note, setNote] = useState<Envelope | null>(null)
  const [opened, setOpened] = useState<Opened>({ tabs: [{ text: '' }] })
  useEffect(() => {
    document.title = 'Private notepad — NoteLock'
    loadNote(name).then(result => {
      setNote(result)
      setStatus(result ? 'locked' : 'open')
    }).catch(err => {
      setStatus('failed')
      setMessage(err instanceof RateLimit ? throttled : 'Check your connection and try again. Your note hasn’t been changed.')
    })
  }, [name])
  if (status === 'loading') return <Centered><LoaderCircle className="spin" aria-label="Loading note"/><p>Opening note…</p></Centered>
  if (status === 'failed') return <Centered>
    <CircleAlert size={32}/><h1>Can’t open this note</h1><p role="alert">{message}</p>
    <button className="primary full" onClick={() => location.reload()}>Try again</button>
    <a className="link" href="/">Back to home</a>
  </Centered>
  if (status === 'locked' && note) return <Unlock name={name} note={note} open={data => {
    setOpened(data)
    setStatus('open')
  }}/>
  return <Editor initial={opened} initialName={name}/>
}

function SetPassword({ change, save, busy, close, error }: {
  change: boolean, save: (password: string) => void, busy: boolean, close: () => void, error: string
}) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [invalid, setInvalid] = useState('')
  return <Modal title={change ? 'Change password' : 'Protect your note'} icon={<KeyRound/>} close={close} busy={busy}>
    <p>Use a unique passphrase of at least 10 characters. If you forget it, your note can’t be recovered.</p>
    <form onSubmit={e => {
      e.preventDefault()
      if (first.trim().length < 10) return setInvalid('Use at least 10 characters, excluding outer spaces.')
      if (first !== second) return setInvalid('The passwords don’t match.')
      save(first)
    }}>
      <PasswordField label="New password" value={first} onChange={v => { setFirst(v); setInvalid('') }} disabled={busy}/>
      <PasswordField label="Confirm password" repeat value={second} onChange={v => { setSecond(v); setInvalid('') }} disabled={busy}/>
      {(invalid || error) && <p className="error" role="alert">{invalid || error}</p>}
      <button className="primary full" disabled={busy}><LockKeyhole size={17}/>{busy ? 'Saving…' : change ? 'Change password and save' : 'Encrypt and save'}</button>
    </form>
  </Modal>
}

function Editor({ initial, initialName }: { initial: Opened, initialName: string }) {
  const [name, setName] = useState(initialName)
  const [tabs, setTabs] = useState(initial.tabs)
  const [active, setActive] = useState(0)
  const [access, setAccess] = useState(initial.access)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const discard = useRef(false)
  const editor = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const url = location.origin + '/' + name
  const text = tabs[active].text
  const words = text.match(/\S+/g)?.length || 0

  function show(next: Popup | null) {
    setError('')
    setPopup(next)
  }
  function close() { show(null) }

  function notify(value: string) {
    setToast(value)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3500)
  }

  useEffect(() => {
    if (matchMedia('(pointer: fine)').matches) editor.current?.focus()
  }, [])

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if ((dirty || busy) && !discard.current) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    const hide = () => { document.documentElement.classList.add('hidden-note') }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        discard.current = true
        location.reload()
      }
    }
    window.addEventListener('beforeunload', guard)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('beforeunload', guard)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
    }
  }, [dirty, busy])

  async function save(password?: string) {
    if (busy) return
    if (!password && !access) return show('password')
    if (!password && !dirty) return notify('All changes are saved')
    setError('')
    setBusy(true)
    try {
      const key = password ? await derive(password) : access!
      const next = await seal(name, tabs, key)
      await writeNote(name, next.body, access)
      setAccess(next.access)
      setDirty(false)
      close()
      notify(password && access ? 'Password changed and note saved' : 'Note encrypted and saved')
    } catch (err) {
      if (err instanceof Conflict) show('conflict')
      else if (err instanceof TooLarge) setError('This note exceeds 1 MiB. Shorten the text and try again.')
      else setError(err instanceof RateLimit ? throttled : 'Save wasn’t confirmed. Keep this page open and try again.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key === 'F2' && e.target === editor.current && !popup && !busy) {
        e.preventDefault()
        renameTab(active)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!popup && !busy) void save()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  function reload() {
    discard.current = true
    location.reload()
  }

  async function destroy() {
    if (!access) return
    setBusy(true)
    try {
      await removeNote(name, access)
      discard.current = true
      location.replace('/')
    } catch (err) {
      if (err instanceof Conflict) show('conflict')
      else setError(err instanceof RateLimit ? throttled : 'Deletion wasn’t confirmed. Check your connection and try again.')
      setBusy(false)
    }
  }

  function edit(next: NoteTab[]) {
    setTabs(next)
    setDirty(true)
    setError('')
    setToast('')
  }

  function addTab() {
    edit([...tabs, { text: '' }])
    setActive(tabs.length)
    if (matchMedia('(pointer: fine)').matches) requestAnimationFrame(() => editor.current?.focus())
  }

  function renameTab(index: number) {
    setActive(index)
    show('rename')
  }

  function applyTitle(title: string) {
    if (title !== (tabs[active].title || '')) {
      edit(tabs.map((tab, i) => i === active ? { text, title: title || undefined } : tab))
    }
    close()
  }

  function removeTab(index: number) {
    if (tabs[index].text || tabs[index].title) {
      setActive(index)
      show('close')
    } else closeTab(index)
  }

  function closeTab(index: number) {
    edit(tabs.filter((_, i) => i !== index))
    setActive(index <= active ? Math.max(0, active - 1) : active)
    close()
  }

  function newAddress() {
    const fresh = randomHex(8)
    history.replaceState(null, '', '/' + fresh)
    setName(fresh)
    setAccess(undefined)
    setDirty(true)
    show('password')
  }

  function download() {
    downloadFile(name + '.txt', exportText(tabs), 'text/plain;charset=utf-8')
    close()
  }

  async function backup() {
    if (!access) return
    close()
    setBusy(true)
    try {
      const contents = await createBackup(tabs, access)
      downloadFile('backup-' + new Date().toISOString().slice(0, 10) + '.notelock', contents, 'application/json')
    } catch (err) {
      setError(err instanceof TooLarge ? 'This note exceeds 1 MiB.' : 'Couldn’t create an encrypted backup.')
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      notify('Note link copied')
    } catch {
      show('link')
    }
  }

  const status = busy ? 'Working…' : dirty ? 'Unsaved changes' : access ? 'Saved' : 'New note'
  return <div className="editor-shell">
    <header className="editor-header">
      <Brand/>
      <button className="address-link" onClick={copyLink} title={'Copy link to ' + url} aria-label="Copy note link">
        <span>/{name}</span><Copy size={15}/>
      </button>
      <div className="actions">
        <ThemeButton/>
        <button className="icon" aria-label="More options" title="More options" onClick={() => show('menu')} disabled={busy}><MoreHorizontal/></button>
        {access && <button className="secondary" aria-label="Lock note" disabled={busy} onClick={() => dirty ? show('lock') : reload()}>
          <LockKeyhole size={16}/><span>Lock</span>
        </button>}
        <button className="primary" aria-label="Save" title="Save (Ctrl or ⌘ + S)" disabled={busy} onClick={() => void save()}>
          {busy ? <LoaderCircle className="spin" size={17}/> : <Save size={17}/>}Save
        </button>
      </div>
    </header>
    <main className="workspace">
      <TabBar tabs={tabs} active={active} busy={busy} select={setActive}
        add={addTab} rename={renameTab} remove={removeTab} list={() => show('tabs')}/>
      <div className="paper" role="tabpanel" id="note-panel" aria-labelledby={'tab-' + active}>
        <textarea key={active} ref={editor} dir="auto" value={text} aria-label="Note text"
          autoCorrect="off" autoComplete="off" spellCheck={false} autoCapitalize="off"
          readOnly={busy} placeholder={access || active > 0 ? 'Start writing…' : 'Start writing here. Save to set a password and claim this address.'}
          onChange={e => edit(tabs.map((t, i) => i === active ? { ...t, text: e.target.value } : t))}/>
        <footer className="statusbar">
          <span className={dirty ? 'pending' : ''} role="status">{dirty ? <span className="dot"/> : access ? <ShieldCheck size={16}/> : <FilePlus2 size={15}/>}{status}</span>
          <span>{words.toLocaleString()} {words === 1 ? 'word' : 'words'} <b>·</b> {text.length.toLocaleString()} {text.length === 1 ? 'character' : 'characters'}</span>
        </footer>
      </div>
    </main>
    {error && !popup && <div role="alert" className="toast failure">{error}<button className="icon" aria-label="Dismiss" onClick={() => setError('')}><X size={18}/></button></div>}
    {toast && !popup && !error && <div role="status" className="toast"><Check size={17}/>{toast}</div>}

    {(popup === 'password' || popup === 'change') && <SetPassword change={popup === 'change'} busy={busy} save={save} error={error} close={close}/>}
    {popup === 'rename' && <RenameTab tab={tabs[active]} index={active} apply={applyTitle} close={close}/>}
    {popup === 'tabs' && <TabList tabs={tabs} active={active} select={setActive} rename={renameTab} remove={removeTab} close={close}/>}
    {popup === 'menu' && <Modal title="Note options" close={close}>
      <p className="note-path">/{name}</p>
      <div className="option-list">
        <button onClick={() => { close(); void copyLink() }}><Link2/>Copy link</button>
        {access && <button onClick={backup}><FileLock2/>Download encrypted backup</button>}
        {!access && tabs.length === 1 && !text && !tabs[0].title && <button onClick={() => show('restore')}><FileUp/>Import encrypted backup</button>}
        <button onClick={() => show('download')}><Download/>Download as text</button>
        {access && <>
          <button onClick={() => show('change')}><KeyRound/>Change password</button>
          <button className="danger-text" onClick={() => show('delete')}><Trash2/>Delete note</button>
        </>}
      </div>
    </Modal>}
    {popup === 'restore' && <Restore close={close} restore={data => {
      edit(data)
      setActive(0)
      close()
      notify('Backup imported. Save to keep your changes.')
    }}/>}
    {popup === 'link' && <Modal title="Copy note link" icon={<Link2/>} close={close}>
      <p>Copy this address. You’ll need the password to open a saved note.</p>
      <input className="manual-copy" value={url} readOnly onFocus={e => e.target.select()} data-focus/>
    </Modal>}
    {popup === 'conflict' && <Modal title="This note has changed" icon={<AlertTriangle/>} close={close}>
      <p>Someone saved or deleted this note, or claimed this address first. Your draft is still here. Save a copy at a new address or download your text before reloading.</p>
      <div className="option-list">
        <button onClick={newAddress}><FilePlus2/>Save at a new address</button>
        <button onClick={() => show('download')}><Download/>Download as text</button>
        <button onClick={() => show('lock')}><LockKeyhole/>Discard draft and reload…</button>
      </div>
    </Modal>}
    {(popup === 'lock' || popup === 'close' || popup === 'delete' || popup === 'download') &&
      <Modal title={{ lock: 'Discard unsaved changes?', close: 'Remove this tab?', delete: 'Delete this note?', download: 'Download unencrypted text?' }[popup]}
        icon={popup === 'download' ? <Download/> : <AlertTriangle/>} close={close} busy={busy}>
        <p>{{
          lock: 'Reloading closes this draft and clears all unsaved changes across all tabs.',
          close: 'This removes “' + tabName(tabs[active], active) + '” and its text. Save the note to make the change permanent.',
          delete: 'All tabs at /' + name + ' will be deleted. The address will be available to anyone. This cannot be undone.',
          download: 'All tabs will be saved in a plain text file. Anyone with access to the file can read it.',
        }[popup]}</p>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="confirm">
          <button className="secondary" onClick={close} disabled={busy}>Cancel</button>
          <button className={popup === 'download' ? 'primary' : 'danger'} disabled={busy}
            onClick={{ lock: reload, close: () => closeTab(active), delete: destroy, download }[popup]}>
            {busy ? 'Working…' : { lock: 'Discard and reload', close: 'Remove tab', delete: 'Delete note', download: 'Download' }[popup]}
          </button>
        </div>
      </Modal>}
  </div>
}
