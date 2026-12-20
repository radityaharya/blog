// Server-only. Import ONLY from inside server fn handlers / middleware `.server()`
// bodies so the client bundle tree-shakes it away.
import { getRequestHeaders } from '@tanstack/react-start/server'
import { getAuth } from './better-auth'

export const readSession = async () => !!(await getAuth().api.getSession({ headers: getRequestHeaders() }))

/** For raw request handlers (OAuth connect callbacks) that don't go through server fn context. */
export async function readSessionFromRequest(request: Request) {
  return !!(await getAuth().api.getSession({ headers: request.headers }))
}
