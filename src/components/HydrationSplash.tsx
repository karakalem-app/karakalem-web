/** Persist okunurken boşluklu, monokrom bekleme ekranı. */
export function HydrationSplash() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-white px-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="text-sm tracking-wide text-gray-400">karakalem</p>
    </div>
  )
}
