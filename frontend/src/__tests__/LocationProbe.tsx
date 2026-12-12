import { useLocation } from 'react-router-dom'

/** Exposes the router's current URL in a hidden `data-testid="location"` element. */
export function LocationProbe() {
  const location = useLocation()
  return (
    <output data-testid="location" hidden>
      {`${location.pathname}${location.search}`}
    </output>
  )
}
