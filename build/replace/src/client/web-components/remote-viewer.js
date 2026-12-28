// The shared viewer owns the RTCPeerConnection. This bridge implements only
// its outgoing signaling calls, with one browser socket per peer.
const viewers = new Map()
const listeners = new Set()

export function remoteViewerError () {
  if (!window.isSecureContext) return 'Open Electerm Web over HTTPS or on localhost to use Electerm Remote.'
  if (!window.crypto?.randomUUID || !window.RTCPeerConnection) return 'Electerm Remote requires a browser with WebRTC support.'
  return ''
}

export function onRemoteDesktop (listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Count actual WebRTC input towards the web session's idle timeout. Never
// forward the input itself or keep a passive viewer signed in with a timer.
export function remoteViewerActivity (id) {
  const viewer = viewers.get(id)
  if (!viewer || viewer.ws.readyState !== 1) return
  const now = performance.now()
  if (now < viewer.nextActivity) return
  viewer.nextActivity = now + 30000
  viewer.ws.send('activity')
}

export function remoteViewer (action, id, data) {
  // Browser focus is already handled by the viewer's input listeners.
  if (action === 'focus') return
  if (action === 'stop') return viewers.get(id)?.stop()
  if (action !== 'connect') throw new Error('Electerm Remote hosting is unavailable in the web app.')
  const error = remoteViewerError()
  if (error) throw new Error(error)
  if (viewers.has(id)) throw new Error('Electerm Remote is already connected.')

  const { host, port, password, sdp } = data
  if (!password || typeof password !== 'string' || password.length > 256) throw new Error('Enter a remote password.')
  const url = window.et.buildWsUrl('', undefined, null, 'connect', 'remote-viewer')
  const ws = new window.WebSocket(url)
  const timer = setTimeout(() => stop({ messageKey: 'remoteTimedOut' }), 50000)
  const viewer = { ws, stop, nextActivity: Infinity }
  viewers.set(id, viewer)

  function notify (type, value) {
    for (const listener of listeners) listener({ id, type, value })
  }

  function stop (reason) {
    if (viewers.get(id) !== viewer) return
    viewers.delete(id)
    clearTimeout(timer)
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null
    ws.close()
    if (reason) notify('closed', reason)
  }

  // Android Node lacks ICU and cannot create the strict UTF-8 decoder
  // required by OPAQUE. Use WebView and keep the password on this side.
  let logins
  let opaque
  ws.onopen = async () => {
    ws.onopen = null
    try {
      opaque = await import('@serenity-kit/opaque')
      await opaque.ready
      if (viewers.get(id) !== viewer) return
      logins = [opaque.client.startLogin({ password }), opaque.client.startLogin({ password })]
      const requests = logins.map(item => item.startLoginRequest)
      ws.send(JSON.stringify({ action, host, port, requests, sdp }))
    } catch {
      stop({ messageKey: 'remoteAuthenticationFailed' })
    }
  }
  ws.onclose = ws.onerror = () => stop({ messageKey: 'connectionEnded' })
  ws.onmessage = event => {
    let message
    try { message = JSON.parse(event.data) } catch {}
    if (message?.type === 'challenge' && logins) {
      const states = logins
      logins = null
      const responses = Array.isArray(message.value) ? message.value : [message.value]
      try {
        for (const [i, loginResponse] of responses.entries()) {
          const { clientLoginState } = states[i]
          const result = opaque.client.finishLogin({ clientLoginState, loginResponse, password })
          if (!result) continue
          const { finishLoginRequest, sessionKey } = result
          return ws.send(JSON.stringify({ action: 'finish', finishLoginRequest, sessionKey, temporary: i === 1 }))
        }
      } catch {}
      return stop({ messageKey: 'remoteAuthenticationFailed' })
    }
    if (message?.type === 'answer' && typeof message.value === 'string') {
      clearTimeout(timer)
      viewer.nextActivity = 0
      notify('answer', message.value)
    } else if (message?.type === 'closed' && message.value) {
      stop(message.value)
    } else {
      stop({ messageKey: 'connectionEnded' })
    }
  }
}
