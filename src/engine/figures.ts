export interface Figure {
  value: number
  unit: string
  what: string
  source: { title: string; url: string } | null
  /** Set when there is no good source, or the number depends on a choice we made. */
  assumption?: string
}

const figure = (value: number, unit: string, what: string): Figure => ({ value, unit, what, source: null })

export const FIGURES = {
  bounceMs: figure(1.6, 'ms', 'Contact bounce when a switch closes'),
  holdMs: figure(90, 'ms', 'How long a person holds a mouse button down'),
  osInputMs: figure(1, 'ms', 'Operating system and browser process handing over the event'),
  hitTestMs: figure(0.1, 'ms', 'Finding which element is under the pointer'),
  handlerMs: figure(1.5, 'ms', 'Running the shop page’s click handler'),
  dnsMs: figure(20, 'ms', 'Asking a nearby resolver that already knows the answer'),
  cryptoMs: figure(0.3, 'ms', 'Key agreement and certificate checks'),
  encodeMs: figure(0.05, 'ms', 'Compressing and sealing the request'),
  refractiveIndex: figure(1.468, '', 'How much slower light is in fiber'),
  detour: figure(1.5, '×', 'How much longer the cable is than the straight line'),
  accessMs: figure(4, 'ms', 'Wi-Fi and the last mile, each way'),
  balancerMs: figure(0.5, 'ms', 'A load balancer choosing a server'),
  serverMs: figure(2, 'ms', 'Application code'),
  pageReadMs: figure(0.0001, 'ms', 'Reading a database page already in memory'),
  flushDatacentreMs: figure(0.03, 'ms', 'Flushing the log to a drive with capacitors'),
  flushConsumerMs: figure(1.5, 'ms', 'Flushing the log to a laptop drive'),
  programMs: figure(0.6, 'ms', 'Programming one page of flash'),
  renderMs: figure(4, 'ms', 'Style, layout, paint and composite'),
  pixelMs: figure(3, 'ms', 'A liquid crystal pixel changing'),
} satisfies Record<string, Figure>
