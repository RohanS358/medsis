import qrcode from 'qrcode-generator'

/** An invitation as a picture. Medsis on a phone reads it, and any other scanner there offers to open Medsis with it. Always dark on white, or scanners fail. */
export function Invite({ code, name }: { code: string; name: string }) {
  const q = qrcode(0, 'M'); q.addData(`medsis://join/${code}`); q.make()
  const n = q.getModuleCount(), all = Array.from({ length: n * n }, (_, i) => i).filter(i => q.isDark(Math.floor(i / n), i % n))
  return <svg className="qr" role="img" aria-label={`QR code of the invitation for ${name}`} viewBox={`-4 -4 ${n + 8} ${n + 8}`} shapeRendering="crispEdges"><rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" /><path fill="#000" d={all.map(i => `M${i % n} ${Math.floor(i / n)}h1v1h-1z`).join('')} /></svg>
}
