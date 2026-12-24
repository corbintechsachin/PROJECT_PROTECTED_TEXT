import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleHelp, Eye, EyeOff, Info, KeyRound, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react'

export function Brand() {
  return <a className="brand" href="/" aria-label="NoteLock home"><img src="/mark.svg" alt="" width="36" height="40" />NoteLock</a>
}

export function ThemeButton() {
  const [light, setLight] = useState(document.documentElement.dataset.theme === 'light')
  function toggle() {
    const theme = light ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('theme', theme) } catch { /* storage may be disabled */ }
    setLight(!light)
  }
  const label = 'Switch to ' + (light ? 'dark' : 'light') + ' mode'
  return <button className="icon theme" type="button" title={label} aria-label={label} onClick={toggle}>
    {light ? <Moon size={21}/> : <Sun size={22}/>}
  </button>
}

export function Modal({ title, icon, children, close, busy }: {
  title: string, icon?: ReactNode, children: ReactNode, close?: () => void, busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const focus = element.querySelector<HTMLElement>('[data-focus]')
    focus?.focus()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={e => {
    e.preventDefault()
    if (!busy) close?.()
  }} onClick={e => {
    if (e.target === dialog.current && !busy) close?.()
  }}>
    <div className="dialog-content">
      {close && <button type="button" disabled={busy} aria-label="Close" className="icon close" onClick={close}><X size={20}/></button>}
      {icon && <div className="feature-icon">{icon}</div>}
      <h2 id="dialog-title">{title}</h2>
      {children}
    </div>
  </dialog>
}

export function PasswordField({ label, value, onChange, repeat, current, disabled }: {
  label: string, value: string, onChange: (value: string) => void, repeat?: boolean, current?: boolean, disabled: boolean
}) {
  const [visible, setVisible] = useState(false)
  return <div className="form-field">
    <label htmlFor={label}>{label}</label>
    <div className="password">
      <input id={label} autoFocus={current} data-focus={!repeat || undefined} type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        disabled={disabled} required autoComplete={current ? 'current-password' : 'new-password'}
        autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={512} />
      <button className="icon" type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
      </button>
    </div>
  </div>
}

const questions = [
  ['How do I rename a tab?', 'Select a tab and tap its pencil, or double-click its name. Enter a title and choose Rename, then save your note. Clear the title to use the first line again. The All tabs list lets you switch, rename or remove tabs.'],
  ['How do I get back to my note?', 'Bookmark its address, or type the same name on the homepage. Then enter your password. There is no account or list of your notes.'],
  ['What if I forget my password?', 'There is no password reset or recovery. Save your password in a password manager. If the note is still unlocked, you can change the password in the editor.'],
  ['Can I share a note?', 'Copy the link in the editor and send the password separately. Anyone with both can read, change or delete the note.'],
  ['What happens if two people edit at once?', 'The first save succeeds. The second editor keeps their draft and can download it or save it at a new address.'],
  ['How do I back up my notes?', 'In a saved note, select More options and Download encrypted backup. To restore, open a new blank note, select More options, then Import encrypted backup. Use the password you had when you made the backup.'],
  ['How much can I write?', 'Each notepad holds up to 50 tabs and 1 MiB of encoded data in total. Some characters need more space than others.'],
  ['Can I delete my note?', 'Unlock it, open the More menu and choose Delete note. This removes all tabs and frees the address. Anyone can then create a new note there.'],
]

const guides = {
  'How it works': <ol className="steps">
    <li><strong>Choose a note name</strong><p>Enter a name or generate a random one. Select Go to open that address.</p></li>
    <li><strong>Write and save</strong><p>For a new note, start typing. Select Save and set a unique password to claim the address. Until you save, your draft only exists in this tab.</p></li>
    <li><strong>Return from any device</strong><p>Bookmark the URL and keep the password safe. You need both to reopen the note. Save your changes before you lock it.</p></li>
  </ol>,
  Security: <div className="security-info">
    <h3>Encryption on your device</h3>
    <p>Your browser derives a key from your password with PBKDF2-SHA-256 and encrypts all tabs with AES-256-GCM. The app never sends your password or readable note text to the server.</p>
    <h3>Keep the name private</h3>
    <p>The note address is visible to the server and may appear in browser history. Someone who knows it can download the encrypted data and try to guess the password offline.</p>
    <h3>Use a unique passphrase</h3>
    <p>Keep it in a password manager. There is no reset option. Lock the note before leaving a shared device and use a trusted browser.</p>
  </div>,
  FAQ: <div className="faq">{questions.map(([q,a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>,
}

export function Header() {
  const [guide, setGuide] = useState<keyof typeof guides | null>(null)
  const [expanded, setExpanded] = useState(false)
  return <header className="site-header">
    <div className="wrap header-inner">
      <Brand/>
      <nav aria-label="Main" className={expanded ? 'expanded' : ''}>
        {(Object.keys(guides) as Array<keyof typeof guides>).map(label =>
          <button key={label} onClick={() => { setExpanded(false); setGuide(label) }}>{label}</button>)}
      </nav>
      <ThemeButton/>
      <button className="icon menu-button" aria-label="Navigation" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X/> : <Menu/>}
      </button>
    </div>
    {guide && <Modal title={guide} close={() => setGuide(null)} icon={guide === 'Security' ? <ShieldCheck/> : guide === 'FAQ' ? <CircleHelp/> : <Info/>}>
      {guides[guide]}
    </Modal>}
  </header>
}

export function SecureContextNotice() {
  return <main className="center"><div className="panel">
    <KeyRound size={32}/><h1>Secure connection required</h1>
    <p>Open NoteLock over HTTPS or on localhost in a browser with Web Crypto support.</p>
  </div></main>
}
