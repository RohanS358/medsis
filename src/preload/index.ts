import { contextBridge, ipcRenderer } from 'electron'
import type { Stream } from '../shared/types.ts'

contextBridge.exposeInMainWorld('medsis', {
  call: (name: string, args: unknown[]) => ipcRenderer.invoke('api', name, args),
  sound: (samples: Float32Array, rate: number) => ipcRenderer.send('sound', samples, rate),
  arrival: () => ipcRenderer.invoke('arrival'),
  update: () => ipcRenderer.invoke('update'),
  install: () => ipcRenderer.send('install'),
  gone: () => ipcRenderer.send('gone'),
  language: (l: string) => ipcRenderer.send('language', l),
  onStream: (fn: (s: Stream) => void) => {
    const on = (_: unknown, s: Stream) => fn(s)
    ipcRenderer.on('stream', on)
    return () => { ipcRenderer.off('stream', on) }
  },
  platform: process.platform,
})
