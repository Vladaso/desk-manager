const { withXcodeProject } = require('@expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')
const plist = require('plist')

const getEnvVars = () => ({
  BACKEND_URL: process.env.EXPO_PUBLIC_BACKEND_URL,
})

/**
 * Plugin that generates the watch app's Info.plist file from JS object + env vars
 * @param {import('@expo/config-plugins').ExpoConfig} config
 * @returns {import('@expo/config-plugins').ExpoConfig}
 */
module.exports = function withWatchInfoPlistEnv(config) {
  const envVars = getEnvVars()

  return withXcodeProject(config, async (config) => {
    if (!config.modRequest.projectRoot) {
      console.warn('Could not find project root, skipping watch app Info.plist generation')
      return config
    }

    const infoPlistPath = path.join(
      config.modRequest.projectRoot,
      './watch/DeskManagerWatchApp/Info.plist'
    )

    // Required watchOS Info.plist keys
    const infoPlist = {
      CFBundleDevelopmentRegion: '$(DEVELOPMENT_LANGUAGE)',
      CFBundleDisplayName: 'Desk Manager',
      CFBundleExecutable: '$(EXECUTABLE_NAME)',
      CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
      CFBundleInfoDictionaryVersion: '6.0',
      CFBundleName: '$(PRODUCT_NAME)',
      CFBundlePackageType: '$(PRODUCT_BUNDLE_PACKAGE_TYPE)',
      CFBundleShortVersionString: '$(MARKETING_VERSION)',
      CFBundleVersion: '$(CURRENT_PROJECT_VERSION)',
      UISupportedInterfaceOrientations: [
        'UIInterfaceOrientationPortrait',
        'UIInterfaceOrientationPortraitUpsideDown',
      ],
      WKApplication: true,
      WKCompanionAppBundleIdentifier: 'com.deskmanager.app',
    }

    // Add environment variables
    for (const [key, value] of Object.entries(envVars)) {
      if (value) {
        infoPlist[key] = value
      }
    }

    // Write the generated Info.plist file
    fs.writeFileSync(infoPlistPath, plist.build(infoPlist))

    return config
  })
}
