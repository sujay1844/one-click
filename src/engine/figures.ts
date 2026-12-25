export interface Figure {
  value: number
  unit: string
  what: string
  source: { title: string; url: string } | null
  /** Set when there is no good source, or the number depends on a choice we made. */
  assumption?: string
}

const figure = (value: number, unit: string, what: string): Figure => ({ value, unit, what, source: null })

const measured = (value: number, unit: string, what: string, source: { title: string; url: string }): Figure => ({ value, unit, what, source })

const assumed = (value: number, unit: string, what: string, assumption: string): Figure => ({ value, unit, what, source: null, assumption })

const LATENCY_STUDY = {
  title: 'Casiez and others, Characterizing Latency in Touch and Button-Equipped Interactive Systems (2017)',
  url: 'https://www.thomaspietrzak.com/bibliography/casiez17.pdf',
}

const NAPKIN = { title: 'Simon Eskildsen, Napkin Math', url: 'https://github.com/sirupsen/napkin-math' }
const FLUSH_TEST = {
  title: 'Tanel Poder, Testing low latency writes with pg_test_fsync',
  url: 'https://tanelpoder.com/posts/using-pg-test-fsync-for-testing-low-latency-writes/',
}
const FLASH_SURVEY = { title: 'Survey of 3D NAND flash (2025)', url: 'https://arxiv.org/pdf/2507.10573' }

export const FIGURES = {
  bounceMs: measured(1.6, 'ms', 'Contact bounce when a switch closes, on average', {
    title: 'Jack Ganssle, A Guide to Debouncing', url: 'https://my.eng.utah.edu/%7Ecs5780/debouncing.pdf',
  }),
  holdMs: assumed(100, 'ms', 'How long a person holds a mouse button down', 'Used only if we could not time you. One site’s logs put most clicks between 80 and 160 ms.'),
  releaseMs: assumed(5, 'ms', 'The mouse making sure the button is really up', 'Mouse makers do not publish this. 5 ms is the default in QMK, an open source keyboard firmware.'),
  osInputMs: measured(1, 'ms', 'The operating system passing the event to an app', LATENCY_STUDY),
  hitTestMs: assumed(0.1, 'ms', 'Finding which element is under the pointer', 'We found no published figure. It depends on the page.'),
  handlerMs: assumed(2, 'ms', 'Running the shop page’s click handler', 'A small handler. Many real ones take far longer.'),
  dnsMs: figure(20, 'ms', 'Asking a nearby resolver that already knows the answer'),
  cryptoMs: figure(0.3, 'ms', 'Key agreement and certificate checks'),
  encodeMs: figure(0.05, 'ms', 'Compressing and sealing the request'),
  refractiveIndex: figure(1.468, '', 'How much slower light is in fiber'),
  detour: figure(1.5, '×', 'How much longer the cable is than the straight line'),
  accessMs: figure(4, 'ms', 'Wi-Fi and the last mile, each way'),
  balancerMs: assumed(0.1, 'ms', 'A load balancer choosing a server', 'Published figures run from about 0.03 ms to 0.4 ms, depending on the proxy and how busy it is.'),
  serverMs: assumed(2, 'ms', 'The shop’s own code', 'It depends entirely on the shop.'),
  zoneTripMs: measured(0.3, 'ms', 'A round trip between two machines in one data center zone', {
    title: 'AWS Architecture Blog, Availability Zone affinity',
    url: 'https://aws.amazon.com/blogs/architecture/improving-performance-and-reducing-cost-using-availability-zone-affinity/',
  }),
  queryMs: measured(0.04, 'ms', 'Finding one row by its key, with the pages already in memory', NAPKIN),
  ssdReadMs: measured(0.075, 'ms', 'Reading one page from a data center SSD', {
    title: 'Solidigm D7-P5520 specifications', url: 'https://solidigm.com/products/data-center/d7/p5520.html',
  }),
  flushDatacentreMs: measured(0.024, 'ms', 'Flushing the log to a drive with backup power', FLUSH_TEST),
  flushConsumerMs: measured(1.643, 'ms', 'Flushing the log to a fast consumer drive', FLUSH_TEST),
  programMs: measured(1, 'ms', 'Programming one row of flash cells', FLASH_SURVEY),
  renderMs: assumed(3, 'ms', 'Style, layout and paint for one small change', 'It depends on the page.'),
  display60Ms: measured(34.8, 'ms', 'From an app drawing to light leaving a 60 Hz screen', LATENCY_STUDY),
  display120Ms: measured(19.2, 'ms', 'From an app drawing to light leaving a 120 Hz screen', LATENCY_STUDY),
} satisfies Record<string, Figure>
