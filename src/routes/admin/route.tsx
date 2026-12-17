import { Outlet, createFileRoute, redirect, useRouterState } from '@tanstack/react-router'
import { AdminShell } from '#/components/admin/admin-shell'
import { authQuery } from '#/lib/queries'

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
