/**
 * Checks for the two pieces of real logic here: the table/filters derivation in
 * the browser half, and the created-at route in the Host half.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

let client
globalThis.window = {
  __ModuleLoader__: {
    load: ({ factory }) => {
      client = factory((id) => {
        if (id === 'react') return { createElement: () => null }
        throw new Error(`unexpected import: ${id}`)
      })
    },
  },
}

await import('./lib/client.js')
const { apply: applyHost } = await import('./lib/index.js')
const { recentSessions, buildRows, filterRows, sortRows, contentSnippets, tagsFor, markdownToHtml, plainText } = client.internals

const session = (id, updatedAt, extra = {}) => ({ id, title: id, updatedAt, ...extra })

test('newest interaction first; subagent children and blank drafts skipped', () => {
  const rows = recentSessions({
    ids: ['a', 'b', 'child', 'draft', 'missing'],
    byId: {
      a: session('a', 100),
      b: session('b', 300),
      child: session('child', 400, { origin: 'subagent' }),
      draft: session('draft', 500, { blank: true }),
    },
  })
  assert.deepEqual(rows.map((row) => row.id), ['b', 'a'])
})

test('rows carry workspace, tags, status and creation time', () => {
  const list = {
    ids: ['s1', 's2'],
    byId: {
      s1: session('s1', 100, { title: '修复 plugin 崩溃' }),
      s2: session('s2', 200, { title: 'Weekly notes' }),
    },
  }
  const workspaceState = {
    items: [{ workspaceId: 'w1', title: 'Harness', path: '/src/harness', sessionIds: ['s1'] }],
    archivedSessionIds: ['s2'],
  }
  const statuses = new Map([['s1', { running: true }]])
  const rows = buildRows(list, workspaceState, statuses, { s1: 10 })
  const [s2Row, s1Row] = rows
  assert.equal(s2Row.id, 's2')
  assert.equal(s2Row.workspaceTitle, '')
  assert.equal(s2Row.status, 'archived')
  assert.equal(s2Row.createdAt, undefined)
  assert.equal(s1Row.workspaceTitle, 'Harness')
  assert.equal(s1Row.status, 'running')
  assert.equal(s1Row.createdAt, 10)
  assert.deepEqual(s1Row.tags, ['troubleshoot', 'plugin'])
})

test('tags come from title keywords, at most two, none when nothing matches', () => {
  assert.deepEqual(tagsFor('排查 tidb 慢查询 并 review PR'), ['troubleshoot', 'review'])
  assert.deepEqual(tagsFor('写文档'), ['docs'])
  assert.deepEqual(tagsFor('继续'), [])
  assert.deepEqual(tagsFor(undefined), [])
})

const NOW = 1_700_000_000_000
const rows = [
  {
    id: 'a', title: 'Deploy plugin', workspaceId: 'w1', workspaceTitle: 'Harness',
    tags: ['plugin'], status: 'running', updatedAt: NOW - 1000, createdAt: NOW - 9000, archived: false,
  },
  {
    id: 'b', title: 'Weekly notes', workspaceId: '', workspaceTitle: '',
    tags: [], status: 'idle', updatedAt: NOW - 10 * 86_400_000, createdAt: NOW - 20 * 86_400_000, archived: false,
  },
  {
    id: 'c', title: 'Old bug', workspaceId: 'w1', workspaceTitle: 'Harness',
    tags: ['troubleshoot'], status: 'archived', updatedAt: NOW - 40 * 86_400_000, createdAt: undefined, archived: true,
  },
]
const base = { workspace: 'all', range: 'all', status: 'all', tag: 'all', query: '', contentIds: new Set() }
const ids = (list) => list.map((row) => row.id)

test('filters by workspace, status group, tag and range', () => {
  assert.deepEqual(ids(filterRows(rows, { ...base, workspace: 'w1' }, NOW)), ['a', 'c'])
  assert.deepEqual(ids(filterRows(rows, { ...base, status: 'active' }, NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, { ...base, status: 'waiting' }, NOW)), [])
  assert.deepEqual(ids(filterRows(rows, { ...base, tag: 'troubleshoot' }, NOW)), ['c'])
  assert.deepEqual(ids(filterRows(rows, { ...base, tag: 'none' }, NOW)), ['b'])
  assert.deepEqual(ids(filterRows(rows, { ...base, range: '3d' }, NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, { ...base, range: '7d' }, NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, { ...base, range: '30d' }, NOW)), ['a', 'b'])
})

test('custom range filters on the last interaction date, inclusive at both ends', () => {
  const day = (offset) => {
    const date = new Date(NOW + offset)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  const today = day(-3600 * 1000)
  const tenDaysAgo = day(-10 * 86_400_000)
  const custom = (extra) => ({ ...base, range: 'custom', ...extra })
  assert.deepEqual(ids(filterRows(rows, custom({ from: today }), NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, custom({ from: tenDaysAgo }), NOW)), ['a', 'b'])
  assert.deepEqual(ids(filterRows(rows, custom({ to: tenDaysAgo }), NOW)), ['b', 'c'])
  assert.deepEqual(ids(filterRows(rows, custom({ from: today, to: today }), NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, custom({}), NOW)), ['a', 'b', 'c'])
})

test('absolute range accepts exact datetimes, not just whole days', () => {
  const stamp = (offset) => {
    const date = new Date(NOW + offset)
    const pad = (value) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  const minuteAgo = stamp(-60_000)
  assert.deepEqual(ids(filterRows(rows, { ...base, range: 'custom', from: minuteAgo }, NOW)), ['a'])
  assert.deepEqual(ids(filterRows(rows, { ...base, range: 'custom', to: minuteAgo }, NOW)), ['b', 'c'])
})

test('header clicks sort by the clicked column and direction', () => {
  const byUpdatedDesc = sortRows(rows, { key: 'updatedAt', direction: 'desc' })
  assert.deepEqual(ids(byUpdatedDesc), ['a', 'b', 'c'])
  const byUpdatedAsc = sortRows(rows, { key: 'updatedAt', direction: 'asc' })
  assert.deepEqual(ids(byUpdatedAsc), ['c', 'b', 'a'])
  const byTitle = sortRows(rows, { key: 'title', direction: 'asc' })
  assert.deepEqual(ids(byTitle), ['a', 'c', 'b'])
  const byCreated = sortRows(rows, { key: 'createdAt', direction: 'desc' })
  assert.deepEqual(ids(byCreated), ['a', 'b', 'c'])
  const byStatus = sortRows(rows, { key: 'status', direction: 'asc' })
  assert.deepEqual(ids(byStatus), ['a', 'b', 'c'])
  assert.equal(sortRows(rows, { key: 'unknown', direction: 'asc' }), rows)
})

test('query matches titles and workspaces, or the Host content hits', () => {
  assert.deepEqual(ids(filterRows(rows, { ...base, query: 'weekly' }, NOW)), ['b'])
  assert.deepEqual(ids(filterRows(rows, { ...base, query: 'harness' }, NOW)), ['a', 'c'])
  assert.deepEqual(ids(filterRows(rows, { ...base, query: 'nothing' }, NOW)), [])
  assert.deepEqual(ids(filterRows(rows, { ...base, query: 'nothing', contentIds: new Set(['b']) }, NOW)), ['b'])
})

test('content hits keep their excerpt, collapsed to one line', () => {
  const snippets = contentSnippets({
    items: [
      { sessionId: 'a', snippet: 'first line\n  second   line' },
      { sessionId: 'b', snippet: '   ' },
      { sessionId: 'c' },
    ],
  })
  assert.deepEqual([...snippets.keys()], ['a'])
  assert.equal(snippets.get('a'), 'first line second line')
  assert.equal(contentSnippets({ items: [] }).size, 0)
  assert.equal(contentSnippets(undefined).size, 0)
})

test('markdown exports render structure and escape HTML', () => {
  const html = markdownToHtml('# Title\n\n> quote\n\n- one\n- two\n\n```js\nconst x = 1 < 2\n```\n\ntext `code` **bold**')
  assert.ok(html.includes('<h1>Title</h1>'))
  assert.ok(html.includes('<blockquote>quote</blockquote>'))
  assert.ok(html.includes('<ul>') && html.includes('<li>one</li>'))
  assert.ok(html.includes('const x = 1 &lt; 2'))
  assert.ok(html.includes('<code>code</code>'))
  assert.ok(html.includes('<strong>bold</strong>'))
  assert.ok(!html.includes('<script'))
})

test('plain text drops the markers', () => {
  assert.equal(plainText('# T\n> q\n- item\n`code` **b**'), 'T\nq\n· item\ncode b')
})

test('apply() fills the navigation row, the page, the header seat and the session menu', () => {
  const registered = []
  const menus = []
  const owner = { slot: '' }
  const calls = []
  const ctx = {
    effect: (run) => run(),
    locale: {
      register: (_namespace, dictionaries) => {
        ctx.dictionaries = dictionaries
        return () => {}
      },
      bind: () => (key) => ctx.dictionaries.zh[key] ?? key,
    },
    slots: {
      inject: (slot, install) => {
        owner.slot = slot
        install()
      },
      register: (options, component) => {
        registered.push({ slot: owner.slot, options, component })
        return () => {}
      },
    },
    sessions: { search: (...args) => calls.push(['search', ...args]) },
    workspaces: {
      archiveSession: (id) => calls.push(['archive', id]),
      unarchiveSession: (id) => calls.push(['unarchive', id]),
    },
    uiWorkspace: { openSession: (id) => calls.push(['open', id]) },
    layout: { selectPanel: (id) => calls.push(['panel', id]) },
    contextMenus: {
      register: (options) => {
        menus.push(options)
        return () => {}
      },
      notify: () => {},
      open: (target, point) => calls.push(['menu', target, point]),
    },
  }
  assert.deepEqual(client.inject, ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace', 'contextMenus', 'layout'])
  client.apply(ctx)

  const main = registered.find((entry) => entry.slot === 'main')
  const row = registered.find((entry) => entry.slot === 'sidebar.panellist')
  const header = registered.find((entry) => entry.slot === 'conversation.session.header.utilities')
  assert.equal(main.options.key, row.options.id)
  assert.equal(row.options.label(), '最近会话')
  assert.equal(row.options.order, 5)
  assert.equal(header.options.id, 'session-table-back')

  assert.equal(menus.length, 1)
  assert.equal(menus[0].target, 'session')
  const actions = menus[0].resolve({ sessionId: 's1', displayTitle: 'Title' })
  assert.equal(actions.length, 1)
  assert.equal(actions[0].label, '导出')
  assert.deepEqual(actions[0].children.map((action) => action.id), [
    'dsh-session-table.export.md',
    'dsh-session-table.export.txt',
    'dsh-session-table.export.html',
    'dsh-session-table.export.doc',
    'dsh-session-table.export.pdf',
  ])

  const props = main.options.inject()
  props.openSession('s1')
  props.archiveSession('s1')
  props.unarchiveSession('s1')
  props.search('q', undefined)
  props.openSessionMenu({ id: 's1', title: 'Title' }, { x: 5, y: 6 })
  assert.deepEqual(calls, [
    ['open', 's1'],
    ['archive', 's1'],
    ['unarchive', 's1'],
    ['search', 'q', undefined],
    ['menu', { kind: 'session', value: { sessionId: 's1', displayTitle: 'Title' } }, { x: 5, y: 6 }],
  ])

  header.options.inject('s1').back()
  assert.deepEqual(calls.at(-1), ['panel', 'session-table'])
})

/** Host context: capture the registered route and answer the query service. */
function hostContext(records, withQuery = true) {
  const routes = []
  const scope = {
    get: (name) => {
      if (name === 'connection') {
        return { fetch: { register: (route) => { routes.push(route); return () => {} } } }
      }
      if (name === 'sessionQuery' && withQuery) return { listSessions: async () => records }
      return undefined
    },
    effect: (run) => run(),
  }
  return { ctx: { inject: (_deps, run) => run(scope) }, routes }
}

test('Host route reports each session creation time', async () => {
  const { ctx, routes } = hostContext([
    { header: { id: 's1', createdAt: 1000 } },
    { header: { id: 's2', createdAt: 2000 } },
  ])
  applyHost(ctx)
  assert.equal(routes.length, 1)
  assert.equal(routes[0].path, '/api/dsh-session-table/created-at')
  const response = await routes[0].fetch({ signal: new AbortController().signal })
  assert.deepEqual(await response.json(), { ok: true, value: { s1: 1000, s2: 2000 } })
})

test('Host route fails visibly when session-query is absent', async () => {
  const { ctx, routes } = hostContext([], false)
  applyHost(ctx)
  const response = await routes[0].fetch({ signal: new AbortController().signal })
  assert.equal(response.status, 500)
  assert.equal((await response.json()).ok, false)
})
