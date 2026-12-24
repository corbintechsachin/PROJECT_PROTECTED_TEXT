import { useState } from 'react'
import { FileUp } from 'lucide-react'
import { useNotepad } from './context'
import { Modal, PasswordField } from './ui'
import type { NoteTab } from '../domain/tabs'

export function Restore({ close, restore }: { close: () => void, restore: (tabs: NoteTab[]) => void }) {
  const notes = useNotepad()
  const [file, setFile] = useState<File>()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (!file || busy) return
    if (file.size > 1400 * 1024) return setError('This file is too large to be a NoteLock backup.')
    setBusy(true)
    try {
      restore(await notes.restore(await file.text(), password))
    } catch {
      setError('Cannot open this backup. Check the file and password.')
      setBusy(false)
    }
  }
  return <Modal title="Import encrypted backup" icon={<FileUp/>} close={close} busy={busy}>
    <p>Choose a NoteLock backup and enter its original password. Review the imported tabs before saving them to this address.</p>
    <form onSubmit={e => { e.preventDefault(); void submit() }}>
      <input data-focus required className="backup-file" aria-label="Backup file" disabled={busy}
        type="file" accept=".notelock,application/json" onChange={e => { setFile(e.target.files?.[0]); setError('') }}/>
      <PasswordField label="Backup password" disabled={busy} value={password} onChange={v => { setPassword(v); setError('') }}/>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full" disabled={busy}>{busy ? 'Opening…' : 'Import tabs'}</button>
    </form>
  </Modal>
}
