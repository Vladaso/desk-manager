import { type ConfigPlugin, withPlugins } from '@expo/config-plugins'

import { withXcode } from './withXcode'

const withAppClip: ConfigPlugin = (config) => {
  const bundleIdentifier = `${config.ios?.bundleIdentifier}.watchkitapp`
  const targetName = `DeskManagerWatchApp`

  config = withPlugins(config, [
    [
      withXcode,
      {
        name: 'watchkitapp',
        targetName,
        bundleIdentifier,
        deploymentTarget: '26.0',
      },
    ],
  ])

  return config
}

export default withAppClip
