/**
 * Host half of dsh-session-table: two read-only routes the page needs and the
 * renderer cannot compute — Session creation times, and content search that
 * also matches inside a word (the Host's own search is FTS whole-token, so a
 * Chinese phrase is one token and never matches).
 */
const CREATED_AT_ROUTE = '/api/dsh-session-table/created-at'
const SEARCH_ROUTE = '/api/dsh-session-table/search'
/** Same ceiling as the Host's own content search. */
const HIT_LIMIT = 20
/** Wall-clock budget for one sweep; a cold sweep reports `partial` instead. */
const SCAN_BUDGET_MS = 1200
/** Reuse one Session's extracted text for this long before re-reading its log.
 * ponytail: a message newer than this can be missed by the substring path; the
 * indexed half of the route still finds it at once. Shortening the window means
 * re-reading every log far more often than the sweep budget allows. */
const CACHE_TTL_MS = 5 * 60_000
/** Characters kept per Session; the tail of a huge log is not worth the memory. */
const CACHE_TEXT_LIMIT = 200_000
/** Message events whose text is searchable; structural events carry no prose. */
const MESSAGE_TYPES = new Set(['user/message', 'assistant/message'])

export function apply(ctx) {
  ctx.inject(['connection'], (scope) => {
    const connection = scope.get('connection')
    const register = typeof connection?.fetch?.register === 'function'
      ? connection.fetch.register.bind(connection.fetch)
      : undefined
    if (register === undefined) return
    const index = createSearchIndex()
    scope.effect(() => register({
      path: CREATED_AT_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => createdAtResponse(scope, request),
    }), 'dsh-session-table: created-at route')
    scope.effect(() => register({
      path: SEARCH_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => searchResponse(scope, index, request),
    }), 'dsh-session-table: search route')
    warmIndex(scope, index)
  })
}

/**
 * Read Session logs in idle slices so the first real query finds a warm cache.
 * A cold read of one Session takes ~82ms, so an interactive budget only reaches
 * a handful of them; the cost is paid here instead, between user actions.
 * ponytail: one 0.5s slice every 1.5s, capped at 200 slices. A cold corpus of a
 * few hundred Sessions warms in about a minute; a warm one finishes the first
 * slice and stops.
 * @param scope - context carrying the session-query service.
 * @param index - the same text cache the search route uses.
 */
function warmIndex(scope, index) {
  let slices = 0
  let stopped = false
  const finish = () => {
    stopped = true
  }
  const tick = async () => {
    if (stopped) return
    if (++slices > 200) return finish()
    const provider = scope.get('sessionQuery')
    if (provider === undefined) return finish()
    let warmed
    try {
      warmed = await index.warm(provider, { budgetMs: 700 })
    } catch {
      return finish()
    }
    if (!warmed.partial) return finish()
    setTimeout(tick, 1500).unref?.()
  }
  setTimeout(tick, 1500).unref?.()
}

/**
 * Map every known Session id to its header creation time (epoch ms).
 * @param scope - context carrying the session-query service.
 * @param request - authenticated Fetch request, used for cancellation.
 * @returns the map, or a 500 a client renders as "unknown".
 */
async function createdAtResponse(scope, request) {
  const query = scope.get('sessionQuery')
  if (query === undefined) return failure('missing session-query service')
  try {
    const records = await query.listSessions(request.signal)
    const value = {}
    for (const record of records) value[record.header.id] = record.header.createdAt
    return Response.json({ ok: true, value }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    return failure(messageOf(error))
  }
}

/**
 * Answer one content query: the Host's indexed hits first, then a substring
 * sweep over the remaining Sessions inside the time budget.
 * @param scope - context carrying the session-query service.
 * @param index - per-plugin text cache reused across queries.
 * @param request - authenticated Fetch request carrying `?q=`.
 */
async function searchResponse(scope, index, request) {
  const query = scope.get('sessionQuery')
  if (query === undefined) return failure('missing session-query service')
  const text = (new URL(request.url).searchParams.get('q') ?? '').trim()
  if (text === '') return Response.json({ ok: true, value: { items: [], hasMore: false, partial: false } })
  try {
    const signal = request.signal
    const records = await query.listSessions(signal)
    const visible = new Set(records.filter((record) => record.header.cwd !== undefined).map((record) => record.header.id))
    const allowed = (sessionId) => scope.get('remoteAccess')?.allows?.({ kind: 'session', id: sessionId }) ?? true
    const items = []
    const seen = new Set()
    const accept = (sessionId, snippet) => {
      if (items.length >= HIT_LIMIT || seen.has(sessionId) || !visible.has(sessionId)) return
      if (!allowed(sessionId)) return
      seen.add(sessionId)
      items.push({ sessionId, snippet: buildExcerpt(snippet, text) })
    }

    for (const hit of await indexedHits(query, text, signal)) {
      accept(hit.sessionId, hit.snippet)
    }
    const swept = await index.sweep(query, {
      query: text,
      skip: seen,
      limit: HIT_LIMIT - items.length,
      budgetMs: SCAN_BUDGET_MS,
      signal,
    })
    for (const hit of swept.items) accept(hit.sessionId, hit.snippet)
    const hasMore = swept.hasMore || swept.partial || items.length >= HIT_LIMIT
    return Response.json({
      ok: true,
      value: { items: items.slice(0, HIT_LIMIT), hasMore, partial: swept.partial },
    })
  } catch (error) {
    if (request.signal.aborted) return failure('aborted')
    return failure(messageOf(error))
  }
}

/**
 * The Host's own indexed search, kept for the English case where it answers
 * instantly and covers Sessions this sweep has not reached yet.
 * @param query - the session-query service.
 * @param text - caller query.
 * @param signal - cancellation.
 * @returns hits carrying an excerpt, empty when the provider refuses.
 */
async function indexedHits(query, text, signal) {
  try {
    const page = await query.searchSessions({
      query: text,
      eventFilters: [
        { kind: 'type', values: [...MESSAGE_TYPES] },
        { kind: 'surface', values: ['current'] },
      ],
      limit: HIT_LIMIT,
    }, { signal })
    return (page?.items ?? []).map((hit) => ({
      sessionId: hit.header?.id ?? hit.bestMatch?.sessionId,
      snippet: hit.bestMatch?.snippet ?? '',
    })).filter((hit) => typeof hit.sessionId === 'string' && hit.snippet !== '')
  } catch {
    return []
  }
}

/**
 * Substring scan over Session message text with a per-Session text cache.
 * @returns `sweep(provider, options)` and the cache it keeps.
 */
export function createSearchIndex(now = Date.now) {
  const cache = new Map()
  return {
    cache,
    /**
     * Fill the cache without answering a query.
     * @param provider - session-query service.
     * @param options - `{ budgetMs, signal }`.
     * @returns `{ partial, failures, cached }`; `partial` means the budget ran out.
     */
    async warm(provider, options) {
      const deadline = now() + options.budgetMs
      const records = await provider.listSessions(options.signal)
      let failures = 0
      let partial = false
      for (const record of records) {
        const id = record.header?.id
        if (typeof id !== 'string' || record.header?.cwd === undefined) continue
        if (cache.has(id)) continue
        if (now() > deadline) {
          partial = true
          break
        }
        try {
          await documentsOf(provider, cache, id, now, options.signal)
        } catch {
          cache.set(id, { at: now(), docs: [] })
          failures += 1
        }
      }
      return { partial, failures, cached: cache.size }
    },
    async sweep(provider, options) {
      const { query, skip, limit, budgetMs, signal } = options
      const deadline = now() + budgetMs
      const items = []
      let partial = false
      let failures = 0
      const records = await provider.listSessions(signal)
      for (const record of records) {
        signal?.throwIfAborted()
        const id = record.header?.id
        if (typeof id !== 'string' || record.header?.cwd === undefined || skip.has(id)) continue
        if (items.length >= limit) return { items, hasMore: true, partial }
        if (now() > deadline) {
          partial = true
          break
        }
        const docs = await documentsOf(provider, cache, id, now, signal).catch(() => {
          // An unreadable log must not blind the whole search.
          cache.set(id, { at: now(), docs: [] })
          failures += 1
          return []
        })
        const hit = docs.find((doc) => doc.lower.includes(query.toLowerCase()))
        if (hit !== undefined) {
          const at = hit.lower.indexOf(query.toLowerCase())
          items.push({ sessionId: id, snippet: hit.text.slice(Math.max(0, at - 60), at + 180) })
        }
      }
      return { items, hasMore: false, partial, failures }
    },
  }
}

/**
 * Read one Session's searchable text, reusing the cache while it is fresh.
 * ponytail: no surface filter, so messages a compaction has since shadowed stay
 * searchable — that is the point of "search the history". Upgrade path: fold the
 * surface like session-query does and label shadowed hits.
 */
async function documentsOf(provider, cache, id, now, signal) {
  const cached = cache.get(id)
  if (cached !== undefined && now() - cached.at < CACHE_TTL_MS) return cached.docs
  const snapshot = await provider.readSession(id, signal)
  const docs = []
  let kept = 0
  for (const event of snapshot?.events ?? []) {
    const text = messageText(event)
    if (text === '') continue
    if (kept >= CACHE_TEXT_LIMIT) break
    kept += text.length
    docs.push({ text, lower: text.toLowerCase() })
  }
  cache.set(id, { at: now(), docs })
  return docs
}

/** Prose of one message event; mirrors session-query's own extraction. */
function messageText(event) {
  const content = event?.type === 'user/message'
    ? event.data?.content
    : event?.type === 'assistant/message' ? event.data?.message?.content : undefined
  if (!Array.isArray(content)) return ''
  return content
    .flatMap((block) => (block?.type === 'text' && typeof block.text === 'string' ? [block.text] : []))
    .join('\n')
    .trim()
}

/**
 * Clip one excerpt to a single line around the match.
 * @param text - document text or the Host's own snippet.
 * @param query - caller query, located inside `text`.
 * @returns at most 240 characters ending with an ellipsis when clipped.
 */
export function buildExcerpt(text, query) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (flat.length <= 240) return flat
  const at = flat.toLowerCase().indexOf(String(query ?? '').toLowerCase())
  const start = at <= 60 ? 0 : at - 60
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + 240)}…`
}

function failure(message) {
  return Response.json({
    ok: false,
    error: { code: 'dsh-session-table/unavailable', message },
  }, { status: 500 })
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}
