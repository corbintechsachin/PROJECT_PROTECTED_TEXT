import { createRoot } from 'react-dom/client'
import Home from './Home'
import Notepad from './Notepad'
import { SecureContextNotice } from './ui'
import { normalizeName, validName } from '../../shared/note'
import './styles.css'

try {
  if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light'
} catch { /* Theme preference is optional. */ }

// Some mobile browsers resize only the visual viewport when the keyboard opens.
const viewport = window.visualViewport
if (viewport && matchMedia('(any-pointer: coarse)').matches) {
  const updateHeight = () => {
    if (viewport.scale === 1) {
      document.documentElement.style.setProperty('--visible-height', viewport.height + 'px')
    }
  }
  viewport.addEventListener('resize', updateHeight)
  updateHeight()
}

function App() {
  let name = ''
  try { name = normalizeName(decodeURIComponent(location.pathname.slice(1))) } catch { /* invalid URL */ }
  const home = location.pathname === '/'
  if (!home && !validName(name)) return <Home problem="That address isn’t available. Choose another name."/>
  const path = home ? '/' : '/' + name
  if (path !== location.pathname || location.search || location.hash) history.replaceState(null, '', path)
  if (home) return <Home/>
  if (!globalThis.crypto?.subtle) return <SecureContextNotice/>
  return <Notepad name={name}/>
}

createRoot(document.getElementById('root')!).render(<App/>)
