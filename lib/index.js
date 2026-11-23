/**
 * Host half of dsh-session-table: the renderer ships with every Session
 * summary except its creation time, so this single route supplies it.
 */
export function apply(ctx) {
  ctx.inject(['connection'], (scope) => {
    const connection = scope.get('connection')
    const register = typeof connection?.fetch?.register === 'function'
      ? connection.fetch.register.bind(connection.fetch)
      : undefined
    if (register === undefined) return
    scope.effect(() => register({
      path: '/api/dsh-session-table/created-at',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => createdAtResponse(scope, request),
    }), 'dsh-session-table: created-at route')
  })
}

/**
 * Map every known Session id to its header creation time (epoch ms).
 * @param scope - context carrying the session-query service.
 * @param request - authenticated Fetch request, used for cancellation.
 * @returns the map, or a 500 a client renders as "unknown".
 */
async function createdAtResponse(scope, request) {
  const query = scope.get('sessionQuery')
  if (query === undefined) return Response.json({
    ok: false,
    error: { code: 'dsh-session-table/unavailable', message: 'missing session-query service' },
  }, { status: 500 })
  try {
    const records = await query.listSessions(request.signal)
    const value = {}
    for (const record of records) value[record.header.id] = record.header.createdAt
    return Response.json({ ok: true, value }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    return Response.json({
      ok: false,
      error: {
        code: 'dsh-session-table/unavailable',
        message: error instanceof Error ? error.message : String(error),
      },
    }, { status: 500 })
  }
}
