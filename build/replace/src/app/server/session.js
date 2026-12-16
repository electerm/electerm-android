// Literal import paths let esbuild include every protocol while deferring
// initialization until the first connection or connection test.
const sessionLoaders = {
  ftp: () => import('./session-ftp.js'),
  ssh: () => import('./session-ssh.js'),
  telnet: () => import('./session-telnet.js'),
  serial: () => import('./session-serial.js'),
  local: () => import('./session-local.js'),
  rdp: () => import('./session-rdp.js'),
  vnc: () => import('./session-vnc.js'),
  spice: () => import('./session-spice.js')
}

function getType (initOptions) {
  const type = initOptions.termType || initOptions.type
  const tail = [
    'telnet',
    'serial',
    'local',
    'rdp',
    'vnc',
    'ftp',
    'spice'
  ].includes(type)
    ? type
    : 'ssh'
  return tail
}

export const terminal = async function (initOptions, ws, sshPageOwner) {
  const type = getType(initOptions)
  if (initOptions.shareFrom !== undefined && type !== 'ssh') throw new Error('Source SSH connection unavailable')
  const { terminal } = await sessionLoaders[type]()
  return terminal(initOptions, ws, sshPageOwner)
}

export const testConnection = async (initOptions, ws) => {
  const type = getType(initOptions)
  const { testConnection } = await sessionLoaders[type]()
  return testConnection(initOptions, ws)
}
