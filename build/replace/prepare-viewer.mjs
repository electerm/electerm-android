import { readFileSync, writeFileSync } from 'node:fs'

// The source installer also runs standalone and rebuilds the renderer
// from the installed npm copy. Keep both copies in sync, including when
// install.js skips the download or regenerates src/ after an npm install.
const changes = [
  ['bookmark-form/config/electerm-remote.js', ['desktopOnly: true', 'desktopOnly: false']],
  // An external invitation is invisible to the synchronous in-app cache.
  // The menu's Paste action reads the clipboard only when the user clicks.
  ['common/input-context-menu.jsx', [
    'disabled: !hasClipboard || isReadOnly',
    "disabled: isReadOnly || !(hasClipboard || (element.closest('.quick-connect-input') && navigator.clipboard?.readText))"
  ]],
  // The WebRTC data channel bypasses the app's authenticated sockets.
  ['electerm-remote/peer.js', [
    'channel.send(JSON.stringify(message))',
    "channel.send(JSON.stringify(message))\n    if (message.type !== 'release') window.api.remoteViewerActivity(id)"
  ]],
  ['session/session.jsx', [
    `if (type === terminalRemoteType && window.et.isWebApp) {
        return <div className='pd2' role='alert'>{e('openBookmarkInDesktop')}</div>`,
    `if (type === terminalRemoteType && window.api.remoteViewerError()) {
        return <div className='pd2' role='alert'>{window.api.remoteViewerError()}</div>`
  ]],
  // The keyboard belongs to the browser computer, not the Node server.
  ['electerm-remote/viewer-input.js', ["import { isMac } from '../../common/platform.js'", "import { isMacJs as isMac } from '../../common/platform.js'"]],
  ['vnc/vnc-session.jsx', ["from './clipboard-sync.js'", "from '../../../web-components/vnc-clipboard.js'"]]
]

for (const [file, [anchor, replacement]] of changes) {
  const installed = `node_modules/@electerm/electerm-react/client/components/${file}`
  const source = readFileSync(installed, 'utf8')
  const patched = source.includes(replacement)
  if (!patched && source.split(anchor).length !== 2) throw new Error(`Electerm Web hook did not match ${file}`)
  const result = patched ? source : source.replace(anchor, replacement)
  if (!patched) writeFileSync(installed, result)
  writeFileSync(`src/client/electerm-react/components/${file}`, result)
}
