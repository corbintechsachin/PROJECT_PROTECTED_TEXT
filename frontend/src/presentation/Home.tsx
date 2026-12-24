import { useState, useRef } from 'react'
import { ArrowRight, Dice5, Link2, MonitorSmartphone, ShieldCheck, UserRoundX } from 'lucide-react'
import { normalizeName, validName } from '../domain/note'
import { useNotepad } from './context'
import { Header } from './ui'

const benefits = [
  { Icon: ShieldCheck, title: 'End-to-end encrypted', body: 'Your notes are encrypted in your browser before they’re saved.' },
  { Icon: UserRoundX, title: 'No account needed', body: 'No sign-up, no email, no tracking. Just your URL and password.' },
  { Icon: MonitorSmartphone, title: 'Access anywhere', body: 'Open your notes on any device with a web browser.' },
]

function Illustration() {
  return <div className="illustration" aria-hidden="true">
    <svg className="sky" viewBox="0 0 530 455" fill="none">
      <defs>
        <path id="star" d="M0-15Q1-2 12 0Q1 1 0 15Q-1 1-12 0Q-1-2 0-15" />
        <linearGradient id="wing" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#edf9ff"/><stop offset="1" stopColor="#72b7ff"/>
        </linearGradient>
      </defs>
      <g className="flight" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round">
        <path d="M47 314C-34 245 101 192 148 246C187 291 91 332 96 273C107 165 421 221 462 101"/>
        <path d="M428 156C608 154 493 359 245 365C127 368 75 346 47 314"/>
      </g>
      <g fill="#77baff">
        <use href="#star" transform="translate(78 128) scale(1.25)"/>
        <use href="#star" transform="translate(470 290) scale(1.3)"/>
        <use href="#star" transform="translate(227 417) scale(.68)"/>
        <circle cx="159" cy="45" r="3"/><circle cx="370" cy="36" r="2.5"/><circle cx="65" cy="360" r="3"/>
        <circle cx="500" cy="233" r="2.4"/><circle cx="105" cy="166" r="1.6"/><circle cx="416" cy="372" r="3"/>
      </g>
      <g fill="#ffcd55">
        <use href="#star" transform="translate(115 364) scale(1.06)"/>
        <use href="#star" transform="translate(394 72) scale(.8)"/>
      </g>
      <g fill="currentColor">
        <use href="#star" transform="translate(96 105) scale(.51)"/>
        <use href="#star" transform="translate(453 315) scale(.5)"/>
        <use href="#star" transform="translate(296 20) scale(.4)"/>
        <circle cx="177" cy="389" r="1.7"/><circle cx="41" cy="209" r="2.2"/><circle cx="433" cy="210" r="2"/>
      </g>
      <g transform="translate(440 42) rotate(-8 27 28)">
        <path d="M15 30L18 52L65 0Z" fill="#4085f0"/>
        <path d="M18 52L35 40L65 0L24 33Z" fill="#80b7ff"/>
        <path d="M0 20L65 0L16 31Z" fill="url(#wing)"/>
        <path d="M24 33L65 0L43 51Z" fill="url(#wing)"/>
      </g>
    </svg>
    <img className="notebook" alt="" src="/notebook.webp" width="1254" height="1254" fetchPriority="high"/>
  </div>
}

export default function Home({ problem }: { problem?: string }) {
  const notes = useNotepad()
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState(problem)
  const name = normalizeName(value)
  const host = window.location.host
  function go() {
    if (!validName(name)) {
      setError(!name ? 'Enter a name with letters or numbers.' : 'That name is reserved. Choose another one.')
      input.current?.focus()
      return
    }
    window.location.assign('/' + name)
  }
  return <div className="home">
    <Header/>
    <main className="wrap landing">
      <section className="hero">
        <div className="hero-copy">
          <h1>Your private<br/><span>online notepad.</span></h1>
          <p className="intro">Enter a name to create a new note or unlock an existing one with your password.</p>
          <form className="address-form" onSubmit={e => { e.preventDefault(); go() }}>
            <div className="address-box">
              <label htmlFor="address" title={host + '/'}>
                <Link2 size={21} aria-hidden="true"/><span>{host}/</span>
              </label>
              <input id="address" aria-label="Note name" ref={input} value={value} onChange={e => { setValue(e.target.value); setError('') }}
                placeholder="your-note-name" maxLength={80} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}/>
              <button type="submit" className="primary go">Go <ArrowRight size={20} strokeWidth={2.4}/></button>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {!error && value && name && value !== name && <p className="preview">Opens at /{name}</p>}
            <button type="button" className="random" onClick={() => {
              setValue(notes.randomName())
              setError('')
              input.current?.focus()
            }}><Dice5 size={18}/> Generate random name</button>
          </form>
        </div>
        <Illustration/>
      </section>
      <section className="benefits" aria-label="Features">
        {benefits.map(({ Icon, title, body }) => <div className="benefit" key={title}>
          <div className="feature-icon"><Icon size={26} strokeWidth={1.8}/></div>
          <div><h2>{title}</h2><p>{body}</p></div>
        </div>)}
      </section>
    </main>
  </div>
}
