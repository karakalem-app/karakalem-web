import { UserRound } from 'lucide-react'
import { useState } from 'react'

type RemoteAvatarProps = {
  pictureUrl: string
  /** e.g. h-10 w-10 veya h-16 w-16 shrink-0 */
  boxClassName: string
  iconClassName: string
}

/**
 * Profil görseli; yükleme hatasında monokrom placeholder’a düşer.
 * Üst bileşen `key={`${url}-${refreshToken}`}` vererek yenilemede yeniden denemeyi sağlamalıdır.
 */
export function RemoteAvatar({
  pictureUrl,
  boxClassName,
  iconClassName,
}: RemoteAvatarProps) {
  const [failed, setFailed] = useState(false)

  return !failed ? (
    <img
      src={pictureUrl}
      alt=""
      className={`rounded-full border border-gray-200 object-cover ${boxClassName}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <div
      className={`flex items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-400 ${boxClassName}`}
      aria-hidden
    >
      <UserRound className={iconClassName} />
    </div>
  )
}
