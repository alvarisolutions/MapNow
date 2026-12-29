// Diagram keys for the library. All locations, lines and areas here are invented.
// A symbol is a topic cue only. The original PDF opens on the publisher's host.
export function MapKeys() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="map-keys" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern
          id="lots"
          width="85"
          height="46"
          patternTransform="rotate(-22)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="85" height="46" fill="#edf0e4" />
          <path
            d="M0 0H85V46H0ZM0 18H85M17 0V18M34 0V18M51 0V18M68 0V18M27 18V46M58 18V46"
            fill="none"
            stroke="#c4cfc1"
            strokeWidth=".75"
          />
          <path d="M0 41H85" stroke="#fff" strokeWidth="6" />
        </pattern>
        <pattern
          id="hatch"
          width="7"
          height="7"
          patternTransform="rotate(32)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="7" height="7" fill="#ffc871" fillOpacity=".64" />
          <path stroke="#a54614" strokeWidth="2" d="M1 0V7" />
        </pattern>
        <pattern id="trees" width="17" height="14" patternUnits="userSpaceOnUse">
          <rect width="17" height="14" fill="#bdd6ae" />
          <circle cx="5" cy="4" r="3" fill="#7eb08a" />
          <circle cx="13" cy="9" r="3.6" fill="#669b72" />
        </pattern>
        <g id="paper">
          <rect width="360" height="115" fill="url(#lots)" />
          <path d="M-5 5Q52 0 45 35T95 72L107 115H-4ZM270 0q-15 33 4 39t86 0V0Z" fill="#d0e3b8" />
          <path
            d="M-10 111L71 87Q82 82 83 69L87-10M71 87L295 64Q310 64 317 51L373-8"
            stroke="#bcc9bb"
            strokeWidth="11"
            fill="none"
          />
          <path
            d="M-10 111L71 87Q82 82 83 69L87-10M71 87L295 64Q310 64 317 51L373-8"
            stroke="#fffef9"
            strokeWidth="8"
            fill="none"
          />
        </g>
        <path
          id="site"
          d="M100 23L217 10 264 49 258 64 94 80Z"
          fill="none"
          stroke="#154d41"
          strokeWidth="2.4"
        />
        <path id="works" d="M126 10L163 51 315 35 321 63 154 83 104 29Z" />
        <path
          id="native"
          d="M69 56C95 40 86 41 90 13L135-3C129 32 185 5 182 44S229 64 213 85 154 81 131 91 95 94 69 56Z"
        />
        <path
          id="creek"
          d="M-9 28C23 23 34 61 80 48S162 30 190 77 248 48 284 84 333 94 370 77"
          fill="none"
        />
        <g id="surveys">
          <path d="M89 0H200Q138 30 165 47T139 115H89Z" fill="#55976a" />
          <path d="M199 0H274V115H139Q220 69 181 48T199 0Z" fill="#ebd477" />
          <path d="M265 0L212 44Q196 81 253 86L271 115H360V0Z" fill="#e59b72" />
          <use href="#site" />
        </g>
        <g id="plot">
          <circle r="5.5" fill="white" stroke="#133831" strokeWidth="2.5" />
          <circle r="1.8" fill="#133831" />
        </g>
        <symbol id="key-F01" viewBox="0 0 360 115">
          <use href="#paper" />
          <path d="M0 0H78C94 25 19 34 28 71T58 115H0Z" fill="#85bfc4" stroke="#4a94a8" />
          <use href="#site" />
          <path d="M181 45L250 30" stroke="#194a3b" strokeDasharray="3 3" strokeWidth="1.4" />
          <circle cx="178" cy="46" r="16" stroke="#fff" fill="#185642" strokeWidth="3" />
          <circle cx="178" cy="46" r="5" fill="white" />
          <rect x="250" y="10" width="96" height="73" rx="3" fill="#fff" stroke="#38604f" />
          <path fill="#b8daca" d="M255 15H310Q336 25 321 46T341 68V78H255Z" />
          <path stroke="white" d="M264 62L311 22M254 24L317 62" strokeWidth="3" />
          <rect x="275" y="30" width="28" height="19" fill="none" stroke="#b3502c" strokeWidth="2.4" />
        </symbol>
        <symbol id="key-F02" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#site" />
          <use
            href="#works"
            fill="#577cbe"
            fillOpacity=".48"
            stroke="#245394"
            strokeWidth="2"
            strokeDasharray="5 2"
          />
          <path d="M119 20L159 67 315 49" fill="none" stroke="#234f79" strokeWidth="4" />
          <path d="M194 35L236 31 238 48 196 52Z" fill="#e4b65d" stroke="#805609" strokeWidth="1.5" />
        </symbol>
        <symbol id="key-F03" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#creek" stroke="#9ccfc0" opacity=".65" strokeWidth="45" />
          <path
            d="M156 25C185-5 255 5 242 32S201 62 169 49Q147 42 156 25Z"
            fill="#71b4d2"
            stroke="#2a7891"
          />
          <use href="#creek" stroke="#186787" strokeWidth="3" />
          <use href="#site" />
          <path
            d="M232 71Q279 33 266-3"
            stroke="#186787"
            fill="none"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
        </symbol>
        <symbol id="key-F04" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#surveys" opacity=".86" />
          <path
            stroke="#ffffff"
            strokeWidth="2"
            strokeDasharray="6 4"
            fill="none"
            d="M94 0V94L269 74V0"
          />
          <use href="#plot" x="124" y="42" />
          <use href="#plot" x="189" y="59" />
          <use href="#plot" x="220" y="19" />
        </symbol>
        <clipPath id="coverage">
          <use href="#native" />
        </clipPath>
        <symbol id="key-F05" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#native" fill="#7baf79" stroke="#2c7251" />
          <use href="#works" fill="#fff5c5" fillOpacity=".55" stroke="#ac622c" strokeWidth="1.7" />
          <use href="#works" clipPath="url(#coverage)" fill="url(#hatch)" />
          <use href="#site" />
        </symbol>
        <symbol id="key-Field" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#native" fill="#a6cf9b" />
          <path d="M71 13L270 4 291 94 109 107Z" fill="none" stroke="#174436" strokeWidth="1.6" />
          <path
            d="M90 18L123 97 139 95 112 21 134 18 159 94 186 93 157 17 186 16 213 88 234 85 207 15 236 12 250 88"
            stroke="#16617c"
            fill="none"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <use href="#plot" x="121" y="44" />
          <use href="#plot" x="150" y="65" />
          <use href="#plot" x="194" y="38" />
          <use href="#plot" x="224" y="58" />
        </symbol>
        <symbol id="key-Ecology" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#native" fill="url(#trees)" />
          <path d="M239 3Q214 34 247 56T290 116H360V0Z" fill="url(#trees)" />
          <path d="M140 23Q151 92 277 45" fill="none" stroke="#604586" opacity=".36" strokeWidth="33" />
          <path
            d="M140 23Q151 92 277 45"
            fill="none"
            stroke="#603777"
            strokeDasharray="7 4"
            strokeWidth="2"
          />
          <use href="#site" />
          <use href="#plot" x="152" y="53" />
          <use href="#plot" x="259" y="41" />
        </symbol>
        <symbol id="key-Restoration" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#site" />
          <path d="M110 31L160 23 144 65 103 71Z" fill="url(#trees)" stroke="#16583a" strokeWidth="2" />
          <path
            d="M192 21L211 18 251 51 247 57 176 64Z"
            fill="#50a89a"
            stroke="#16583a"
            strokeWidth="2"
          />
          <path
            d="M135 105Q178 92 179 72T227 8"
            stroke="#a84828"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            fill="none"
          />
        </symbol>
        <symbol id="key-Change" viewBox="0 0 360 115">
          <use href="#paper" />
          <use href="#site" />
          <path d="M96 79L117 42 185 40 203 70Z" fill="url(#hatch)" stroke="#9c4e19" strokeWidth="2" />
          <path
            d="M100 23L126 62 222 53 234 68 258 64 264 49 217 10Z"
            fill="#7bbf9b"
            fillOpacity=".72"
            stroke="#226c58"
            strokeWidth="2"
            strokeDasharray="5 3"
          />
          <path d="M225 56V91H287" fill="none" stroke="#154d41" strokeWidth="1.5" />
          <use href="#plot" x="225" y="56" />
        </symbol>
      </defs>
    </svg>
  )
}
