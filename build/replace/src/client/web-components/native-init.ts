// Android only: is this the Google Play build?
//
// The GitHub/APK build self-checks for updates and then sends the user to a new
// APK on electerm.org; the Play build must not (Play owns updates there, and
// Play policy forbids steering users to a download outside the store). Both
// build from the *same* web bundle — publish-google-play.yml runs the same
// `npm run build:android` — so the answer cannot be baked into index.html at
// build time. It is a property of how the app got onto the device, and
// PackageManager knows it: `window.ElectermInstallSource` (see
// ElectermInstallSource.java) reports the installer package, `com.android.vending`
// for Google Play.
//
// `disableUpgradeCheck` is the same switch desktop builds use to hide the whole
// upgrade flow: upgrade.jsx never registers itself (so the auto check on start
// and the sys-menu entry become no-ops) and info-modal.jsx drops its "check for
// update" button.
//
// Absent on a plain browser (dev server), where the check stays on as before.
const installSource = window.ElectermInstallSource
if (installSource && typeof installSource.isPlayInstall === 'function') {
  try {
    if (installSource.isPlayInstall()) {
      Object.assign(window.et, { disableUpgradeCheck: true })
    }
  } catch (e) {
    // Bridge call failed — leave the updater alone rather than silently
    // disabling it for sideloaded users.
  }
}

// Ensure window.et.packInfo has all fields required by info-modal.jsx
// On Android/Capacitor the packInfo is minimal and missing author/bugs/releases/etc.
const _packInfoDefaults = {
  author: {
    name: 'ZHAO Xudong',
    email: 'zxdong@gmail.com',
    url: 'https://github.com/zxdong262'
  },
  homepage: 'https://electerm.org',
  bugs: {
    url: 'https://github.com/electerm/electerm/issues'
  },
  releases: 'https://github.com/electerm/electerm/releases',
  sponsorLink: 'https://electerm.org/sponsor-electerm/',
  langugeRepo: 'https://github.com/electerm/electerm-languages'
}
if ('packInfo' in window.et && window.et.packInfo) {
  window.et.packInfo = {
    ...window.et.packInfo,
    ..._packInfoDefaults
  }
}
