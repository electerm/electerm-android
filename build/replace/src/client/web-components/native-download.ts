import type { DownloadPlatform } from './native-file-save.ts'

export const downloads: DownloadPlatform = {
  id: 'android',
  loadFileSharer: () => import('@capgo/capacitor-file-sharer')
}
