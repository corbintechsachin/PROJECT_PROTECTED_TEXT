import { createContext, useContext } from 'react'
import type { Notepad } from '../application/notepad'

export const NotepadContext = createContext<Notepad | null>(null)

export function useNotepad() {
  const notes = useContext(NotepadContext)
  if (!notes) throw new Error('Notepad provider is missing')
  return notes
}
