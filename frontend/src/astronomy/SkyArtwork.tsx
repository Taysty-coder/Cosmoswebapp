import { useId } from 'react'
import type { Category } from './types'

/** Decorative orbital study; deliberately independent of the event's visibility and timing. */
export function SkyArtwork({ category = 'eclipse' }: { category?: Category }) {
  const id = useId().replace(/:/g, '')
  return <svg className="sky-artwork" viewBox="0 0 600 400" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id={`${id}-halo`}>
        <stop stopColor="#a8dfff" stopOpacity=".23" />
        <stop offset=".5" stopColor="#7cb5e9" stopOpacity=".1" />
        <stop offset="1" stopColor="#5269a9" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-body`} cx=".74" cy=".82" r=".9">
        <stop stopColor="#142b48" /><stop offset=".62" stopColor="#071322" /><stop offset="1" stopColor="#020713" />
      </radialGradient>
      <linearGradient id={`${id}-rim`} x1=".15" y1="0" x2=".9" y2="1">
        <stop stopColor="#c8edff" /><stop offset=".45" stopColor="#8eb9d8" stopOpacity=".15" /><stop offset="1" stopColor="#6889be" stopOpacity=".55" />
      </linearGradient>
      <linearGradient id={`${id}-trail`} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#b2cdf9" stopOpacity="0" /><stop offset="1" stopColor="#d9e8ff" />
      </linearGradient>
    </defs>
    <circle cx="325" cy="200" r="200" fill={`url(#${id}-halo)`} />
    <g stroke="#82a5cb" strokeWidth=".65">
      <ellipse cx="325" cy="200" rx="252" ry="108" transform="rotate(-27 325 200)" opacity=".25" />
      <ellipse cx="325" cy="200" rx="213" ry="86" transform="rotate(-27 325 200)" opacity=".38" />
      <circle cx="325" cy="200" r="147" opacity=".16" strokeDasharray="2 6" />
      <path d="M325 29v23m0 296v23M154 200h23m296 0h23" opacity=".4" />
    </g>
    <g fill="#a7c7e6">
      <circle cx="126" cy="89" r="1.5" /><circle cx="483" cy="72" r="2" />
      <circle cx="506" cy="294" r="1.3" /><circle cx="97" cy="280" r="1.8" />
      <circle cx="385" cy="36" r="1" /><circle cx="437" cy="354" r="1" />
      <circle cx="209" cy="336" r="1.4" /><circle cx="555" cy="164" r="1.5" />
      <circle cx="71" cy="175" r="1" /><circle cx="260" cy="61" r="1" />
    </g>
    {category === 'eclipse' && <>
      <circle cx="325" cy="200" r="104" fill={`url(#${id}-body)`} stroke={`url(#${id}-rim)`} strokeWidth="1.6" />
      <path d="M244 134a104 104 0 0 1 132-25" stroke="#c2eaff" strokeWidth="2.2" opacity=".75" />
      <circle cx="487" cy="118" r="4" fill="#d9f2ff" />
      <circle cx="487" cy="118" r="9" stroke="#c2eaff" opacity=".2" />
    </>}
    {category === 'meteor' && <g stroke={`url(#${id}-trail)`} strokeLinecap="round">
      <path d="m168 83 182 168" strokeWidth="2.5" /><circle cx="350" cy="251" r="4" fill="#eadbff" stroke="none" />
      <path d="m265 67 145 132" strokeWidth="1.5" /><circle cx="410" cy="199" r="2.5" fill="#eadbff" stroke="none" />
      <path d="m152 179 122 111" strokeWidth="1" /><circle cx="274" cy="290" r="2" fill="#eadbff" stroke="none" />
    </g>}
    {category === 'launch' && <g transform="translate(278 137) rotate(30 47 65)" stroke="#e9d4bd" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M47 0C22 25 23 76 28 112h38c5-36 6-87-19-112Z" fill="#142439" />
      <circle cx="47" cy="46" r="11" fill="#071322" /><path d="M27 75 10 102v25l21-15m36-37 17 27v25l-21-15M33 113v13h28v-13" />
      <path d="m37 137 10 33 10-33" stroke="#f1be91" /><path d="M47 143v43" stroke="#f1be91" opacity=".3" />
    </g>}
    <g stroke="#96bddd" opacity=".6"><path d="M118 118h10m-5-5v10M493 254h8m-4-4v8" /></g>
  </svg>
}
