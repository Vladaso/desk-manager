import ConfirmationDialog from '@/components/dialogs/confirmation-dialog'
import SettingsDialog from '../components/dialogs/settings/settings-dialog'

export default function ModalsProvider() {
  return (
    <>
      <ConfirmationDialog />
      <SettingsDialog />
    </>
  )
}
