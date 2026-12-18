import type { Weapon } from '../shared/game'

// Scarf and hair colours follow the same seat palette as the character rig.
export const pilot = `<svg class="pilot" viewBox="0 0 120 120" aria-hidden="true">
<circle cx="60" cy="60" r="52" fill="#080d19" stroke="#080b12" stroke-width="9"/>
<circle cx="60" cy="60" r="48" fill="#223244" stroke="#d3ae70" stroke-width="2"/>
<path fill="#405769" d="M15 68Q30 18 82 20L47 67 86 43 50 102Z"/>
<g stroke="#0a1120" stroke-linejoin="round" stroke-width="1.8">
<path fill="var(--hair)" d="M35 41Q10 51 18 78L8 92 25 86 19 96 53 89 90 83 105 93 98 72 102 77Q103 50 85 34Z"/>
<path fill="#be7962" d="M43 69L42 92 63 102 77 91 73 66Z"/>
<path fill="#ffd7b1" d="M31 40Q26 67 42 79L55 87Q59 89 65 85L81 72 87 45 64 29Z"/>
<path fill="#e9a47e" stroke="none" d="M32 46L35 65 40 56 52 54 45 47 64 57 64 44 79 60 75 74 61 86 81 72 88 43 57 31Z"/>
<path fill="#fff" d="M34 57L49 60Q43 73 36 64ZM61 60L77 54Q73 68 64 65Z"/>
<path class="iris" fill="#117c94" d="M39 59L45 60Q44 69 40 65ZM65 59L72 57Q72 67 66 64Z"/>
<path fill="#0c1222" stroke="none" d="M31 53L51 59 50 62 35 58ZM60 59L80 50 75 57 61 62ZM33 48L49 55 48 52ZM61 55L74 46 64 50Z"/>
<path stroke="#854f47" stroke-width="1.2" fill="none" d="M54 65L52 69 55 70M51 76L61 75M67 71L70 68"/>
<path fill="var(--hair)" d="M27 72L18 60 21 43 12 49 23 28 17 30 39 15 35 10 54 12 70 3 68 10 90 13 83 17 102 31 94 30 104 56 95 49 96 75 88 65 82 79 80 46 74 35 63 51 65 36 53 62 49 40 34 52 38 38 29 55 33 76Z"/>
<path fill="var(--sheen)" stroke="none" d="M18 45L32 25 51 17 34 33 43 29 26 48 30 37ZM42 33L59 14 69 11 56 28 61 26 53 47 50 30ZM74 17L87 21 96 34 80 25 86 39ZM85 42L92 48 92 64Z"/>
<path stroke="#9cd5e0" opacity=".7" fill="none" stroke-width="1.2" d="M22 37L38 21 51 16M50 25L60 15M77 18L91 26"/>
<path fill="var(--scarf)" d="M19 85L40 78Q58 92 80 74L97 81 89 91 103 102 83 100 65 114 38 103 23 105 30 95Z"/>
<path fill="#240e20" opacity=".65" stroke="none" d="M27 88L60 98 89 84 81 96 64 105 43 99 53 106Z"/>
<path d="M30 84L53 91 73 86" stroke="#fff" opacity=".5" fill="none"/>
</g>
<circle class="lifeTrack" cx="60" cy="60" r="54" pathLength="100" transform="rotate(143 60 60)" fill="none" stroke="#070d18" stroke-width="11" stroke-dasharray="79 100"/>
<circle class="lifeArc" cx="60" cy="60" r="54" pathLength="100" transform="rotate(143 60 60)" fill="none" stroke-width="7"/>
</svg>`

const shapes: Record<Weapon | 'fist', string> = {
  katana: 'M6 48L37 36 33 27 38 25 43 34Q84 22 121 4Q109 20 46 41L49 49 44 51 40 43 9 55ZM49 36L96 18 48 38Z',
  pistol:
    'M27 14H35L37 10H43L46 14H94V11H99V14H105V29H94L90 32H72Q70 46 55 42L50 57H28L36 33 26 29ZM58 32L56 39Q68 42 68 32ZM38 19L36 26H40L42 19ZM45 19L43 26H47L49 19ZM54 18H99V20H54Z',
  shotgun:
    'M3 39L30 28 41 28 44 22H112V19H117V22H125V27L86 29 84 36H58L53 34H41L34 40 29 37 7 54ZM61 29V32H80V29Z',
  rifle:
    'M4 23H22L32 27 38 21H49L51 14H69L73 20H90V16H95V21H105V25H123V30H94L90 34H71L78 49 62 54 56 35 49 36 45 51H34L38 33 26 32 5 44ZM54 17V21H67L65 17ZM72 25V28H86V25Z',
  mg: 'M3 24H30L39 18H52V12H75V18H85V22H103V26H125V31H92L90 35H75L73 53H47V35H42L38 49H27L31 34 17 36 4 43ZM56 15V18H71V15ZM54 38V47H57V38ZM62 38V47H65V38ZM78 26V29H92V26Z',
  fist: 'M37 33L32 19 40 13 46 26 42 10 52 6 57 22 55 5 67 4 69 20 70 7 81 9 81 29 89 20 97 25 84 44 73 54 48 52ZM49 32L70 28 63 41 65 33Z',
}
export function armoryIcon(key: keyof typeof shapes) {
  return `<svg viewBox="0 0 128 60" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${shapes[key]}"/></svg>`
}
