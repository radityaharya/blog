import { Outlet, createFileRoute, redirect, useRouterState } from '@tanstack/react-router'
import { AdminShell } from '#/components/admin/admin-shell'
import { adminInboxQuery, adminMailCountsQuery, authQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin')({
  beforeLoad: async ({ context: { queryClient }, location }) => {
    const auth = await queryClient.ensureQueryData(authQuery())
    const isLogin = location.pathname === '/admin/login'
    if (isLogin) return
    if (!auth.authenticated) {
      throw redirect({
        to: '/admin/login',
        search: { redirect: location.href },
      })
    }
  },
  // The unread badges in the menu. prefetchQuery never throws, so a failure only hides the badge.
  loader: async ({ context: { queryClient }, location }) => {
    if (location.pathname === '/admin/login') return
    await Promise.all([
      queryClient.prefetchQuery({ ...adminMailCountsQuery(), staleTime: 60_000 }),
      queryClient.prefetchQuery({ ...adminInboxQuery(), staleTime: 60_000 }),
    ])
  },
  head: () => ({
    meta: [
      { title: 'Admin · Raditya Harya' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: AdminLayout,
})

function AdminLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  if (pathname === '/admin/login') return <Outlet />
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  )
}
