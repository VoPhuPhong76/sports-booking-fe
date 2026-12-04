import './brand-logo.css'

export function BrandLogo({ inverse = false }: { inverse?: boolean }) {
  return (
    <svg
      className={'brand-logo' + (inverse ? ' brand-logo-inverse' : '')}
      viewBox="40 125 2085 465"
      width="180"
      height="40"
      aria-hidden="true"
      focusable="false"
    >
      <image href="/brand/san-viet-logo-v1.png" width="2172" height="724" />
    </svg>
  )
}
