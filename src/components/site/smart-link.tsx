import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'

/** Router link for internal paths, plain anchor for external URLs. For CMS-authored hrefs. */
export function SmartLink({ href, children, ...props }: { href: string } & Omit<ComponentProps<'a'>, 'href'>) {
  if (/^(https?:|mailto:|tel:)/i.test(href)) {
    const external = /^https?:/i.test(href)
    return (
      <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...props}>
        {children}
      </a>
    )
  }
  return (
    <Link to={href} {...(props as object)}>
      {children}
    </Link>
  )
}
