import type { Periodo } from './periodo'

const AMARELO = '#FFC928'
const LARANJA = '#FF8A3D'

/** Sol nascendo, sol, pôr do sol ou lua, ao lado da saudação. */
export function IconePeriodo({ periodo, className }: { periodo: Periodo; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" strokeWidth="3.4" strokeLinecap="round" className={className} aria-hidden="true">
      {periodo === 'amanhecer' && (
        <>
          <path d="M13 33a11 11 0 0 1 22 0z" fill={AMARELO} />
          <path stroke={AMARELO} d="M8 33H3M12.7 21.7L9.2 18.2M24 17V12M35.3 21.7L38.8 18.2M40 33H45M5 39H43" />
        </>
      )}
      {periodo === 'dia' && (
        <>
          <circle cx="24" cy="24" r="10" fill={AMARELO} />
          <path stroke={AMARELO} d="M39.5 24H45M35 35L38.8 38.8M24 39.5V45M13 35L9.2 38.8M8.5 24H3M13 13L9.2 9.2M24 8.5V3M35 13L38.8 9.2" />
        </>
      )}
      {periodo === 'pordosol' && (
        <>
          <path d="M13 31a11 11 0 0 1 22 0z" fill={LARANJA} />
          <path stroke={LARANJA} d="M8 31H3M12.7 19.7L9.2 16.2M24 15V10M35.3 19.7L38.8 16.2M40 31H45M5 36H43M13 42H35" />
        </>
      )}
      {periodo === 'noite' && (
        <path
          fill={AMARELO}
          d="M31 35.5A15 15 0 1 1 23 8a12.5 12.5 0 0 0 8 27.5zM36 8q.8 5.2 6 6q-5.2.8-6 6q-.8-5.2-6-6q5.2-.8 6-6z"
        />
      )}
    </svg>
  )
}
