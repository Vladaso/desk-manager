import type { SettingsDialogSection } from '@/components/dialogs/settings/settings-dialog'
import { create } from 'zustand'

interface ConfirmationDialogStore {
  open: boolean
  title: string | null
  description: string | null
  onConfirm: (() => void) | null
  setOpen: (
    open: boolean,
    title?: string | null,
    description?: string | null,
    onConfirm?: (() => void) | null
  ) => void
}

const useConfirmationDialog = create<ConfirmationDialogStore>((set) => ({
  open: false,
  title: null,
  description: null,
  onConfirm: () => {
    set({ open: false })
    setTimeout(() => set({ title: null, description: null, onConfirm: null }), 200)
  },
  setOpen: (open, title = null, description = null, onConfirm = null) => {
    if (!open) {
      set({ open })
      setTimeout(() => set({ title: null, description: null, onConfirm: null }), 200)
    } else {
      set({
        open,
        title,
        description,
        onConfirm:
          onConfirm ??
          (() => {
            set({ open: false })
            setTimeout(() => set({ title: null, description: null, onConfirm: null }), 200)
          }),
      })
    }
  },
}))

interface SettingsDialogStore {
  open: boolean
  startingSection?: SettingsDialogSection
  setOpen: (open: boolean, startingSection: SettingsDialogSection | undefined) => void
}

const useSettingsDialog = create<SettingsDialogStore>((set) => ({
  open: false,
  startingSection: undefined,
  setOpen: (open, startingSection) => set({ open, startingSection }),
}))

export const Modals = {
  useConfirmationDialog,
  useSettingsDialog,
}
