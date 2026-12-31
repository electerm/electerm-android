import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { isMobileClient } from '@electerm/electerm-react/client/common/mobile-client.js'
import { installWindowChromeSync } from '../build/replace/src/client/web-components/window-chrome.js'

const calls = []
const bridge = {
  et: {},
  api: { runGlobalAsync: async (...args) => calls.push(args) },
  screen: { width: 393, height: 852 },
  location: { href: 'http://127.0.0.1:5577/' }
}

let installDownloads
before(async () => {
  globalThis.window = bridge
  // Use the tracked overlays without the generated web tree or a JSX loader.
  const hook = registerHooks({
    resolve (id, context, next) {
      if (id === '../common/runtime-constants.js') return next('data:text/javascript,export const packInfo = {}, extIconPath = ""', context)
      if (id === '../common/fs-functions.js') return next('data:text/javascript,export default []', context)
      if (id === './path.js') return next('node:path', context)
      if (id === '../electerm-react/components/common/message') {
        return next('data:text/javascript,export default { success(text) { window.toast = text } }', context)
      }
      return next(id, context)
    }
  })
  try {
    const { buildViewData } = await import('../build/replace/src/app/lib/view-data.js')
    bridge.et = buildViewData()._global
    await import('../build/replace/src/client/web-components/web-pre.js')
    const saver = await import('../build/replace/src/client/web-components/native-file-save.js')
    installDownloads = saver.installDownloadFromBrowserHook
  } finally {
    hook.deregister()
  }
})

after(() => {
  delete globalThis.window
  delete globalThis.document
  delete globalThis.MutationObserver
  delete globalThis.getComputedStyle
})

test('the app shell leaves input detection to the renderer', t => {
  bridge.store = { isMobile: false, isTouchDevice: false }
  t.after(() => {
    delete bridge.store
    delete bridge.matchMedia
  })
  assert.equal(bridge.et.isTouchDevice, undefined)
  bridge.matchMedia = () => ({ matches: false })
  assert.equal(isMobileClient(), false)
  bridge.matchMedia = query => ({ matches: query === '(pointer: coarse)' })
  assert.equal(isMobileClient(), true)
  assert.equal(bridge.store.isTouchDevice, false)
})

test('keyboard resize and rotation avoid backend calls while other actions still reach the server', async () => {
  const run = bridge.pre.runGlobalAsync
  assert.deepEqual(await run('getScreenSize'), { width: 393, height: 852 })
  bridge.screen = { width: 852, height: 393 }
  assert.deepEqual(await run('getScreenSize'), bridge.screen)
  assert.equal(await run('setWindowSize', { height: 200 }), 1)
  assert.deepEqual(calls, [])
  await run('saveUserConfig', { language: 'zh_cn' })
  assert.deepEqual(calls, [['saveUserConfig', { language: 'zh_cn' }]])
})

test('keyboard offsets avoid style recalculation while theme changes repaint the bars', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const observers = new Map()
  const colors = { '--main-dark': '#222', '--main': '#ddd' }
  const style = { getPropertyValue: name => colors[name] }
  const root = { style }
  const theme = {}
  const paints = []
  let reads = 0
  globalThis.document = { documentElement: root, getElementById: () => theme }
  bridge.ElectermChrome = { setWindowChrome: (...args) => paints.push(args) }
  globalThis.getComputedStyle = () => {
    reads++
    return style
  }
  globalThis.MutationObserver = class {
    constructor (callback) { this.callback = callback }
    observe (element) { observers.set(element, this.callback) }
  }
  installWindowChromeSync()
  assert.equal(reads, 1)
  colors['--shortcut-bar-kb-offset'] = '40px'
  observers.get(root)([{ attributeName: 'style' }])
  t.mock.timers.tick(1)
  assert.equal(reads, 1)
  colors['--main-dark'] = '#333'
  observers.get(root)([{ attributeName: 'style' }])
  t.mock.timers.tick(1)
  assert.deepEqual(paints.at(-1), ['#ff333333', '#ffdddddd'])
  colors['--main'] = '#ccc'
  observers.get(theme)()
  t.mock.timers.tick(1)
  assert.deepEqual(paints.at(-1), ['#ff333333', '#ffcccccc'])
  observers.get(root)([{ attributeName: 'class' }])
  t.mock.timers.tick(1)
  assert.equal(reads, 4)
  assert.equal(paints.length, 3)
})

test('the renderer installs native downloads without running startup diagnostics', async () => {
  let probes = 0
  bridge.ElectermNative = {
    getVersion () { probes++ },
    saveUrl (url, name, id) {
      assert.equal(url, 'http://127.0.0.1:5577/api/download?path=%2Ffile.txt')
      bridge.__etNativeSaveResult(id, true, JSON.stringify({ location: 'saved/' + name }))
    }
  }
  installDownloads()
  assert.equal(probes, 0)
  assert.equal(await bridge.et.downloadFromBrowser('/file.txt'), 'saved/file.txt')
  assert.match(bridge.toast, /file\.txt/)
})
