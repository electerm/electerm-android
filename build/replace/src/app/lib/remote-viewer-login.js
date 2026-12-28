// Viewer half of Electerm desktop's OPAQUE exchange (electerm-remote/2 and /3).
import { createHmac, timingSafeEqual } from 'node:crypto'

// Bind both proofs to this TLS connection before exchanging WebRTC
// descriptions. The self-signed certificate alone does not identify a host.
function proof (sessionKey, socket, role) {
  const binding = socket.exportKeyingMaterial(32, 'EXPORTER-Electerm-Remote-v2')
  return createHmac('sha256', Buffer.from(sessionKey, 'base64url'))
    .update(role).update(binding).digest('base64url')
}

function verify (actual, expected) {
  if (typeof actual !== 'string' || Buffer.byteLength(actual) !== expected.length ||
    !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) {
    throw new Error('Authentication failed.')
  }
}

// The WebView runs the OPAQUE library. Keep TLS channel binding and the
// host proof check on the embedded server, exactly as in Electerm Web.
export function viewerLogin (requests) {
  if (!Array.isArray(requests) || requests.length !== 2 ||
    !requests.every(value => typeof value === 'string' && value.length > 0 && value.length <= 1024)) {
    throw new Error('Invalid login requests.')
  }
  let dual
  return {
    start (both) {
      dual = both
      return both ? requests : requests[0]
    },
    finish (socket, { finishLoginRequest, sessionKey, temporary }) {
      if (typeof finishLoginRequest !== 'string' || typeof sessionKey !== 'string' ||
        typeof temporary !== 'boolean' || (temporary && !dual)) throw new Error('Invalid login result.')
      return {
        request: { finishLoginRequest, viewerProof: proof(sessionKey, socket, 'viewer'), temporary },
        check: hostProof => verify(hostProof, proof(sessionKey, socket, 'host'))
      }
    }
  }
}
