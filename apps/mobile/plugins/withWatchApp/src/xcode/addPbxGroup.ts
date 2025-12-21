import type { XcodeProject } from '@expo/config-plugins'

export function addPbxGroup(
  xcodeProject: XcodeProject,
  { targetName }: { targetName: string; projectRoot: string }
) {
  // Path relative to the ios directory pointing to the watch app folder
  const watchAppPath = `"../watch/${targetName}"`

  const { uuid: pbxGroupUuid } = xcodeProject.addPbxGroup(
    [
      'ContentView.swift',
      'Desk.swift',
      'DeskManagerWatchApp.swift',
      'DeskSelector.swift',
      'LongPressButton.swift',
      'ViewModel.swift',
      'WatchData.swift',
      'Info.plist',
      'LoggedOutView.swift',
      'Constants.swift',
      'Assets.xcassets',
    ],
    `"${targetName}"`,
    watchAppPath,
    '"<group>"' // Source tree relative to group
  )

  const groups = xcodeProject.hash.project.objects['PBXGroup']
  if (pbxGroupUuid) {
    Object.keys(groups).forEach((key) => {
      if (groups[key].name === undefined && groups[key].path === undefined) {
        xcodeProject.addToPbxGroup(pbxGroupUuid, key)
      }
    })
  }
}
