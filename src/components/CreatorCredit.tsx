const KARAKALEM_ORG_GITHUB = 'https://github.com/karakalem-app'

type CreatorCreditProps = {
  className?: string
  /** Giriş uyarısı altında: üstteki `text-xs` ile aynı boyut. */
  variant?: 'default' | 'auth'
}

/**
 * README ile uyumlu — [karakalem-app](https://github.com/karakalem-app) GitHub organizasyonu.
 */
export function CreatorCredit({
  className = '',
  variant = 'default',
}: CreatorCreditProps) {
  const wrapClass =
    variant === 'auth'
      ? 'text-xs leading-relaxed text-gray-600'
      : 'text-[10px] text-gray-500'

  const linkClass =
    variant === 'auth'
      ? 'font-semibold text-black underline decoration-gray-400 underline-offset-2 hover:decoration-black'
      : 'font-medium text-gray-800 underline-offset-2 hover:text-black hover:underline'

  return (
    <p className={`text-center ${wrapClass} ${className}`.trim()}>
      <a
        href={KARAKALEM_ORG_GITHUB}
        target="_blank"
        rel="noopener noreferrer"
        className={`normal-case tracking-normal ${linkClass}`}
      >
        karakalem
      </a>
    </p>
  )
}
