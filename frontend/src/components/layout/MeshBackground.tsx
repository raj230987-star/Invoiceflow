/** Decorative soft gradient background for auth/landing pages. */
export function MeshBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-linear-to-br from-brand-50 via-white to-pink-50" />
      <div className="absolute -top-24 left-1/4 h-96 w-96 animate-pulse rounded-full bg-brand-200 opacity-40 blur-3xl" />
      <div className="absolute right-1/4 -bottom-24 h-96 w-96 animate-pulse rounded-full bg-pink-200 opacity-40 blur-3xl" />
    </div>
  )
}

export default MeshBackground
