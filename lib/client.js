/**
 * Browser half of dsh-session-table: one page listing every Session once,
 * newest interaction first, with workspace, tags, status and dates; it filters,
 * searches titles and message content, archives in bulk, and exports.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-table',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-session-table'
    const PANEL_ID = 'session-table'
    const CREATED_AT_ROUTE = 'api/dsh-session-table/created-at'
    const SEARCH_ROUTE = 'api/dsh-session-table/search'
    const MARKDOWN_ROUTE = 'api/session.markdown'
    const EMPTY_CONTENT = { query: '', items: [], hasMore: false, partial: false }
    const DAY_MS = 86_400_000
    /** Host caps one content search at 20 Sessions (SESSION_SEARCH_RESULT_LIMIT). */
    const CONTENT_HIT_LIMIT = 20
    const RANGE_MS = { '1d': DAY_MS, '3d': 3 * DAY_MS, '7d': 7 * DAY_MS, '30d': 30 * DAY_MS }
    const BULK_FORMATS = ['md', 'txt', 'html', 'doc']
    const EXPORT_FORMATS = ['md', 'txt', 'html', 'doc', 'pdf']

    const dictionaries = {
      zh: {
        panel: '最近会话',
        title: '最近会话',
        hint: '所有工作区放在一起，按最后一次交互时间倒序；可筛选、搜索、批量归档与导出。',
        count: '{shown} / {total} 条',
        'search.placeholder': '搜索标题或消息内容',
        'column.session': '会话',
        'column.workspace': '工作区',
        'column.tags': '标签',
        'column.status': '状态',
        'column.updated': '最后交互',
        'column.created': '创建',
        'column.export': '导出',
        'select.all': '全选当前结果',
        'bulk.selected': '已选 {n} 项',
        'bulk.archive': '归档',
        'bulk.unarchive': '取消归档',
        'bulk.clear': '取消选择',
        'filter.workspace': '工作区',
        'filter.range': '时间范围',
        'filter.status': '状态',
        'filter.tag': '标签',
        'filter.all': '全部',
        'filter.tagNone': '无标签',
        'range.all': '不限时间',
        'range.1d': '最近 24 小时',
        'range.3d': '最近 3 天',
        'range.7d': '最近 7 天',
        'range.30d': '最近 30 天',
        'status.all': '全部',
        'status.active': '进行中',
        'status.waiting': '待处理',
        'status.unread': '未读完成',
        'status.idle': '空闲',
        'status.archived': '已归档',
        'status.running': '运行中',
        'status.approval': '待审批',
        'status.planReview': '待确认计划',
        'status.question': '待回答',
        'tag.troubleshoot': '排障',
        'tag.plugin': '插件',
        'tag.review': '评审',
        'tag.research': '调研',
        'tag.deploy': '部署',
        'tag.data': '数据',
        'tag.docs': '文档',
        'tag.test': '测试',
        'tag.frontend': '前端',
        'tag.none': '—',
        'export.placeholder': '导出…',
        'export.md': 'Markdown (.md)',
        'export.txt': '纯文本 (.txt)',
        'export.html': '网页 (.html)',
        'export.doc': 'Word (.doc)',
        'export.pdf': 'PDF（打印另存）',
        empty: '没有符合条件的会话。',
        untitled: '未命名',
        'workspace.ungrouped': '未分组',
        'notice.archived': '已归档 {n} 个会话。',
        'notice.unarchived': '已取消归档 {n} 个会话。',
        'notice.failed': '{n} 个没有成功：{message}',
        'notice.exported': '已导出「{name}」。',
        'notice.exportFailed': '导出失败：{message}',
        'action.archive': '归档',
        'action.export': '导出',
        'bulk.confirmArchive': '归档所选',
        'bulk.confirmExport': '导出所选',
        'bulk.cancel': '取消',
        'bulk.exportFormat': '格式',
        'bulk.hintArchive': '勾选会话后点「归档所选」；已归档的行不能重复归档。',
        'bulk.hintExport': '勾选会话后选格式并点「导出所选」；PDF 请用右键菜单逐个导出。',
        'search.label': '关键字',
        'search.hit': '内容',
        'search.truncated': '内容命中只显示前 {n} 个会话',
        'search.loading': '搜索中…',
        'search.partial': '内容只扫描了部分会话，再搜一次会覆盖更多',
        'notice.searchFailed': '内容搜索失败：{message}',
        'range.quick': '快捷范围',
        'range.absolute': '自定义时间区间',
        'range.apply': '应用',
        'filter.workspaceSearch': '搜索工作区',
        'filter.noMatch': '没有匹配的工作区',
        'filter.customFrom': '从',
        'filter.customTo': '到',
        'range.custom': '自定义',
        'export.menu': '导出',
        'sort.hint': '点击按此列排序',
        'back.title': '返回最近会话',
        'notice.bulkExported': '已导出 {n} 个会话。',
        'notice.bulkExportFailed': '{n} 个导出失败：{message}',
        'notice.archivedNotOpenable': '该会话已归档，取消归档后才能打开。',
      },
      en: {
        panel: 'Recent sessions',
        title: 'Recent sessions',
        hint: 'Every workspace together, latest interaction first. Filter, search, archive in bulk, and export.',
        count: '{shown} of {total}',
        'search.placeholder': 'Search titles or message content',
        'column.session': 'Session',
        'column.workspace': 'Workspace',
        'column.tags': 'Tags',
        'column.status': 'Status',
        'column.updated': 'Last interaction',
        'column.created': 'Created',
        'column.export': 'Export',
        'select.all': 'Select every shown session',
        'bulk.selected': '{n} selected',
        'bulk.archive': 'Archive',
        'bulk.unarchive': 'Unarchive',
        'bulk.clear': 'Clear selection',
        'filter.workspace': 'Workspace',
        'filter.range': 'Time range',
        'filter.status': 'Status',
        'filter.tag': 'Tag',
        'filter.all': 'All',
        'filter.tagNone': 'No tag',
        'range.all': 'Any time',
        'range.1d': 'Last 24 hours',
        'range.3d': 'Last 3 days',
        'range.7d': 'Last 7 days',
        'range.30d': 'Last 30 days',
        'status.all': 'All',
        'status.active': 'Running',
        'status.waiting': 'Needs you',
        'status.unread': 'Unread result',
        'status.idle': 'Idle',
        'status.archived': 'Archived',
        'status.running': 'Running',
        'status.approval': 'Awaiting approval',
        'status.planReview': 'Plan awaiting review',
        'status.question': 'Awaiting answer',
        'tag.troubleshoot': 'Troubleshooting',
        'tag.plugin': 'Plugin',
        'tag.review': 'Review',
        'tag.research': 'Research',
        'tag.deploy': 'Deploy',
        'tag.data': 'Data',
        'tag.docs': 'Docs',
        'tag.test': 'Test',
        'tag.frontend': 'Frontend',
        'tag.none': '—',
        'export.placeholder': 'Export…',
        'export.md': 'Markdown (.md)',
        'export.txt': 'Plain text (.txt)',
        'export.html': 'Web page (.html)',
        'export.doc': 'Word (.doc)',
        'export.pdf': 'PDF (print to file)',
        empty: 'No session matches these filters.',
        untitled: 'Untitled',
        'workspace.ungrouped': 'Ungrouped',
        'notice.archived': 'Archived {n} session(s).',
        'notice.unarchived': 'Unarchived {n} session(s).',
        'notice.failed': '{n} did not succeed: {message}',
        'notice.exported': 'Exported "{name}".',
        'notice.exportFailed': 'Export failed: {message}',
        'action.archive': 'Archive',
        'action.export': 'Export',
        'bulk.confirmArchive': 'Archive selected',
        'bulk.confirmExport': 'Export selected',
        'bulk.cancel': 'Cancel',
        'bulk.exportFormat': 'Format',
        'bulk.hintArchive': 'Tick sessions, then archive them; archived rows cannot be archived again.',
        'bulk.hintExport': 'Tick sessions, pick a format, then export; use the context menu for PDF.',
        'search.label': 'Keyword',
        'search.hit': 'Content',
        'search.truncated': 'Content matches are capped at {n} sessions',
        'search.loading': 'Searching…',
        'search.partial': 'Content scanned only part of the history; search again to go further',
        'notice.searchFailed': 'Content search failed: {message}',
        'range.quick': 'Quick ranges',
        'range.absolute': 'Absolute time range',
        'range.apply': 'Apply',
        'filter.workspaceSearch': 'Search workspaces',
        'filter.noMatch': 'No workspace matches',
        'filter.customFrom': 'From',
        'filter.customTo': 'To',
        'range.custom': 'Custom',
        'export.menu': 'Export',
        'sort.hint': 'Sort by this column',
        'back.title': 'Back to recent sessions',
        'notice.bulkExported': 'Exported {n} session(s).',
        'notice.bulkExportFailed': '{n} failed to export: {message}',
        'notice.archivedNotOpenable': 'This session is archived; unarchive it to open it.',
      },
    }

    /**
     * Auto-tag rules: the title is the only per-Session text the client holds
     * without a Host round trip, so tags are title keywords.
     * ponytail: heuristic on the title only — a session named "继续" gets no tag.
     * Upgrade path: classify from message content through the Host search index.
     */
    const TAG_RULES = [
      ['troubleshoot', /\b(bug|fix|error|crash|panic|fail)/i, /报错|异常|失败|故障|排查|修复|崩溃/],
      ['plugin', /\bplugin|extension\b/i, /插件/],
      ['review', /\breview\b/i, /评审|复核/],
      ['research', /\bresearch|investigat|explore|compare\b/i, /调研|研究|分析|对比|探索/],
      ['deploy', /\bdeploy|release|rollout\b/i, /部署|上线|发布/],
      ['data', /\bsql|tidb|tikv|database|query|metric|slow\b/i, /数据库|查询|慢查询|指标|监控/],
      ['docs', /\breadme|doc(s|umentation)?\b/i, /文档|方案|说明/],
      ['test', /\btest|e2e|spec\b/i, /测试|用例/],
      ['frontend', /\breact|css|frontend|ui\b/i, /前端|界面|页面|样式/],
    ]

    const STATUS_ORDER = ['running', 'approval', 'planReview', 'question', 'unread', 'idle', 'archived']

    const SORTERS = {
      title: (left, right) => left.title.localeCompare(right.title) || left.id.localeCompare(right.id),
      workspace: (left, right) => left.workspaceTitle.localeCompare(right.workspaceTitle) || left.id.localeCompare(right.id),
      status: (left, right) => STATUS_ORDER.indexOf(left.status) - STATUS_ORDER.indexOf(right.status) || left.id.localeCompare(right.id),
      updatedAt: (left, right) => left.updatedAt - right.updatedAt || left.id.localeCompare(right.id),
      createdAt: (left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0) || left.id.localeCompare(right.id),
    }

    /**
     * Order rows by one header key.
     * @param rows - table rows.
     * @param sort - `{ key, direction }` from a header click.
     * @returns a new ordered array; the input order when the key is unknown.
     */
    function sortRows(rows, sort) {
      const compare = SORTERS[sort?.key]
      if (compare === undefined) return rows
      const ordered = [...rows].sort(compare)
      return sort.direction === 'desc' ? ordered.reverse() : ordered
    }

    const STATUS_GROUPS = {
      running: 'active',
      approval: 'waiting',
      planReview: 'waiting',
      question: 'waiting',
      unread: 'unread',
      idle: 'idle',
      archived: 'archived',
    }

    /**
     * Sessions worth listing: no subagent children and no unsent blank drafts.
     * @param list - Session list snapshot from the `useSessions` slot hook.
     * @returns rows newest `updatedAt` first (the Host's last prompt-or-steer time).
     */
    function recentSessions(list) {
      const byId = list?.byId ?? {}
      const rows = []
      for (const id of list?.ids ?? []) {
        const session = byId[id]
        if (session === undefined || session.origin === 'subagent' || session.blank) continue
        if (typeof session.updatedAt !== 'number') continue
        rows.push(session)
      }
      return rows.sort((left, right) => right.updatedAt - left.updatedAt)
    }

    /** Auto tags for one title, at most two so the column stays readable. */
    function tagsFor(title) {
      const text = title ?? ''
      const tags = []
      for (const [tag, english, chinese] of TAG_RULES) {
        if (english.test(text) || chinese.test(text)) tags.push(tag)
      }
      return tags.slice(0, 2)
    }

    /** One row status key from the live status entry and the archive set. */
    function statusOf(session, status, archived) {
      if (archived) return 'archived'
      if ((status?.running ?? session?.running) === true) return 'running'
      const kind = status?.pendingInteraction?.kind
      if (kind === 'approval') return 'approval'
      if (kind === 'plan-review') return 'planReview'
      if (kind === 'question') return 'question'
      if (status?.completionUnread === true) return 'unread'
      return 'idle'
    }

    /**
     * Project the Client snapshots into table rows.
     * @param list - Session list snapshot.
     * @param workspaceState - Workspace catalog snapshot (items, archived, pinned).
     * @param statuses - `useSessionStatus` map.
     * @param createdAt - Session id to header creation time, from the Host route.
     */
    function buildRows(list, workspaceState, statuses, createdAt) {
      const archived = new Set(workspaceState?.archivedSessionIds ?? [])
      const workspaceOf = new Map()
      for (const workspace of workspaceState?.items ?? []) {
        for (const id of workspace.sessionIds ?? []) workspaceOf.set(id, workspace)
      }
      const rows = []
      for (const session of recentSessions(list)) {
        const workspace = workspaceOf.get(session.id)
        const status = statuses?.get?.(session.id)
        rows.push({
          id: session.id,
          title: session.title?.trim() ?? '',
          workspaceId: workspace?.workspaceId ?? '',
          workspaceTitle: (workspace?.title ?? '').trim() || (workspace?.path ?? ''),
          tags: tagsFor(session.title),
          status: statusOf(session, status, archived.has(session.id)),
          updatedAt: session.updatedAt,
          createdAt: createdAt?.[session.id],
          archived: archived.has(session.id),
        })
      }
      return rows
    }

    /**
     * Read one time bound. A bare date covers that whole local day; a datetime-local
     * value is already the exact instant the user picked.
     * @param value - `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`.
     * @param endOfDay - whether a bare date means the end of that day.
     */
    function parseBound(value, endOfDay) {
      if (typeof value !== 'string' || value.trim() === '') return Number.NaN
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return Date.parse(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00'}`)
      return Date.parse(value)
    }

    /**
     * Snippet per Session from the Host content search, whitespace-collapsed so a
     * multi-line excerpt stays on one row.
     * @param content - content search state; `items` carry `{ sessionId, snippet }`.
     * @returns Session id to excerpt, empty when the query has no content results.
     */
    function contentSnippets(content) {
      const snippets = new Map()
      for (const item of content?.items ?? []) {
        const text = typeof item?.snippet === 'string' ? item.snippet.replace(/\s+/g, ' ').trim() : ''
        if (text !== '') snippets.set(item.sessionId, text)
      }
      return snippets
    }

    /**
     * Apply the workspace, range, status, tag and query filters.
     * @param rows - table rows.
     * @param filters - `{ workspace, range, status, tag, query, contentIds }`; `contentIds`
     *   holds the Sessions the Host content search matched.
     * @param now - clock for the range filter.
     */
    function filterRows(rows, filters, now = Date.now()) {
      const query = filters.query.trim().toLowerCase()
      const limit = RANGE_MS[filters.range]
      const from = parseBound(filters.from, false)
      const to = parseBound(filters.to, true)
      return rows.filter((row) => {
        if (filters.workspace !== 'all' && row.workspaceId !== filters.workspace) return false
        if (filters.status !== 'all' && STATUS_GROUPS[row.status] !== filters.status) return false
        if (filters.tag === 'none') {
          if (row.tags.length > 0) return false
        } else if (filters.tag !== 'all' && !row.tags.includes(filters.tag)) return false
        if (filters.range === 'custom') {
          if (!Number.isNaN(from) && row.updatedAt < from) return false
          if (!Number.isNaN(to) && row.updatedAt > to) return false
        } else if (limit !== undefined && now - row.updatedAt > limit) return false
        if (query === '') return true
        const local = row.title.toLowerCase().includes(query) || row.workspaceTitle.toLowerCase().includes(query)
        return local || (filters.contentIds?.has(row.id) ?? false)
      })
    }

    /**
     * Line-based Markdown to HTML: headings, fences, quotes, bullets and
     * paragraphs, with inline code and bold. Everything else stays literal.
     * ponytail: deliberately not a full CommonMark parser — tables, nested lists
     * and reference links render as text. Upgrade path: swap in a real renderer.
     */
    function markdownToHtml(markdown) {
      const out = []
      let fence = false
      let list = false
      const closeList = () => {
        if (!list) return
        out.push('</ul>')
        list = false
      }
      for (const line of (markdown ?? '').split('\n')) {
        if (/^```/.test(line)) {
          closeList()
          fence = !fence
          out.push(fence ? '<pre><code>' : '</code></pre>')
          continue
        }
        if (fence) {
          out.push(`${escapeHtml(line)}\n`)
          continue
        }
        if (line.trim() === '') {
          closeList()
          continue
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading !== null) {
          closeList()
          const level = heading[1].length
          out.push(`<h${level}>${inline(heading[2])}</h${level}>`)
          continue
        }
        const quote = /^>\s?(.*)$/.exec(line)
        if (quote !== null) {
          closeList()
          out.push(`<blockquote>${inline(quote[1])}</blockquote>`)
          continue
        }
        const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
        if (bullet !== null) {
          if (!list) {
            out.push('<ul>')
            list = true
          }
          out.push(`<li>${inline(bullet[1])}</li>`)
          continue
        }
        closeList()
        out.push(`<p>${inline(line)}</p>`)
      }
      closeList()
      if (fence) out.push('</code></pre>')
      return out.join('\n')
    }

    function escapeHtml(text) {
      return String(text).replace(/[&<>"]/g, (character) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]
      )
    }

    function inline(text) {
      return escapeHtml(text)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    }

    /** Strip Markdown markers for the plain-text export. */
    function plainText(markdown) {
      return (markdown ?? '')
        .replace(/^```.*$/gm, '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^>\s?/gm, '')
        .replace(/^(\s*)[-*]\s+/gm, '$1· ')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
    }

    function htmlDocument(title, body) {
      return [
        '<!doctype html><html><head><meta charset="utf-8">',
        `<title>${escapeHtml(title)}</title>`,
        '<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;',
        'max-width:820px;margin:32px auto;padding:0 24px;line-height:1.65;color:#1f2328}',
        'h1,h2,h3{line-height:1.3}pre{background:#f6f8fa;padding:12px;border-radius:8px;overflow:auto}',
        'code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}',
        'blockquote{margin:0;padding:2px 14px;border-left:3px solid #d0d7de;color:#57606a}</style>',
        '</head><body>',
        body,
        '</body></html>',
      ].join('\n')
    }

    function fileBase(row) {
      const name = (row.title || row.id).replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)
      return `dsh-session-${name}`
    }

    function download(name, text, mime) {
      const url = URL.createObjectURL(new Blob([text], { type: mime }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = name
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    /**
     * PDF through the system print dialog, because the page has no PDF writer.
     * ponytail: needs the user to pick "Save as PDF"; an in-page PDF would mean
     * shipping a font-embedding library. Upgrade path: a Host-side PDF renderer.
     */
    function printPdf(html) {
      const frame = document.createElement('iframe')
      frame.setAttribute('aria-hidden', 'true')
      frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:820px;height:1000px;border:0'
      frame.srcdoc = html
      frame.addEventListener('load', () => {
        frame.contentWindow?.focus()
        frame.contentWindow?.print()
        setTimeout(() => frame.remove(), 60_000)
      })
      document.body.appendChild(frame)
    }

    /** Read the Host's Markdown transcript and write the requested format. */
    async function exportSession(row, format) {
      const response = await fetch(`${MARKDOWN_ROUTE}?sessionId=${encodeURIComponent(row.id)}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const markdown = await response.text()
      const title = row.title || row.id
      const base = fileBase(row)
      if (format === 'md') {
        download(`${base}.md`, markdown, 'text/markdown;charset=utf-8')
        return
      }
      if (format === 'txt') {
        download(`${base}.txt`, plainText(markdown), 'text/plain;charset=utf-8')
        return
      }
      const document = htmlDocument(title, markdownToHtml(markdown))
      if (format === 'html') download(`${base}.html`, document, 'text/html;charset=utf-8')
      else if (format === 'doc') download(`${base}.doc`, document, 'application/msword')
      else if (format === 'pdf') printPdf(document)
    }

    const absoluteTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    const absoluteDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
    const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

    function ago(milliseconds) {
      const minutes = Math.round((Date.now() - milliseconds) / 60_000)
      if (minutes < 60) return relativeTime.format(-Math.max(minutes, 1), 'minute')
      const hours = Math.round(minutes / 60)
      if (hours < 24) return relativeTime.format(-hours, 'hour')
      return relativeTime.format(-Math.round(hours / 24), 'day')
    }

    const CSS = [
      '.dsh-rs-page{box-sizing:border-box;height:100%;overflow:auto;padding:calc(var(--dsh-frame-top-clearance,0px) + 20px) 24px 48px;color:var(--dsw-alias-label-primary)}',
      '.dsh-rs-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}',
      '.dsh-rs-title{margin:0;font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.2px}',
      '.dsh-rs-hint{margin:6px 0 0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
      '.dsh-rs-actions{display:flex;gap:8px;flex:none}',
      '.dsh-rs-toolbar{display:flex;flex-direction:column;gap:6px;margin-top:18px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-rs-toolbar-row{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;min-width:0}',
      '.dsh-rs-search-field{flex:1 1 240px;max-width:560px;min-width:180px}',
      '.dsh-rs-search-wrap{position:relative;display:flex;flex:1;align-items:center;min-width:0;height:28px;border-radius:var(--dsw-radius-sm,8px)}',
      '.dsh-rs-search-wrap:focus-within{box-shadow:0 0 0 1px var(--dsw-alias-state-business-primary)}',
      '.dsh-rs-search-icon{position:absolute;left:9px;display:flex;color:var(--dsw-alias-label-caption);pointer-events:none}',
      '.dsh-rs-search-spin{position:absolute;right:8px;display:flex;align-items:center;color:var(--dsw-alias-label-tertiary)}',
      '.dsh-rs-spinner{box-sizing:border-box;width:12px;height:12px;border:1.5px solid var(--dsw-alias-border-l3);border-top-color:var(--dsw-alias-label-secondary);border-radius:50%;animation:dsh-rs-spin .7s linear infinite}',
      '@keyframes dsh-rs-spin{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion:reduce){.dsh-rs-spinner{animation:none}}',
      '.dsh-rs-loading{display:flex;align-items:center;gap:8px}',
      '.dsh-rs-search{box-sizing:border-box;width:100%;height:28px;padding:0 26px 0 28px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;font-size:13px}',
      '.dsh-rs-search:focus-visible,.dsh-rs-select:focus-visible,.dsh-rs-btn:focus-visible,.dsh-rs-open:focus-visible,.dsh-rs-date:focus-visible,.dsh-rs-ws-trigger:focus-visible,.dsh-rs-ws-search:focus-visible,.dsh-rs-ws-item:focus-visible,.dsh-rs-back:focus-visible,.dsh-rs-sort:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dsh-rs-count{margin-left:auto;padding-right:2px;color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.dsh-rs-filters{display:flex;align-items:center;gap:4px 10px;flex-wrap:wrap}',
      '.dsh-rs-filter{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.dsh-rs-select{height:28px;max-width:180px;padding:0 4px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
      '.dsh-rs-date{box-sizing:border-box;width:100%;height:28px;padding:0 6px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}',
      '@media (hover:hover){.dsh-rs-select:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-rs-tr{position:relative}',
      '.dsh-rs-tr-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:6px;min-width:120px;max-width:260px;height:28px;padding:0 4px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
      '@media (hover:hover){.dsh-rs-tr-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-rs-tr-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.dsh-rs-tr-panel{position:absolute;z-index:30;top:calc(100% + 4px);left:0;box-sizing:border-box;display:flex;gap:12px;width:auto;min-width:190px;max-width:calc(100vw - 120px);padding:10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg,14px);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px rgb(0 0 0 / 18%)}',
      '.dsh-rs-tr-panel-wide{width:470px}',
      '.dsh-rs-tr-col{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-rs-tr-quick{flex:0 0 150px;max-height:240px;overflow:auto}',
      '.dsh-rs-tr-absolute{flex:1 1 auto}',
      '.dsh-rs-tr-title{margin:0 0 4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
      '.dsh-rs-tr-field{display:flex;flex-direction:column;gap:3px;margin-bottom:6px;font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.dsh-rs-tr-apply{align-self:flex-start;margin-top:2px}',
      '.dsh-rs-ws{position:relative}',
      '.dsh-rs-ws-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:6px;min-width:96px;max-width:180px;height:28px;padding:0 4px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}',
      '@media (hover:hover){.dsh-rs-ws-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-rs-ws-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-rs-caret{flex:none;color:var(--dsw-alias-label-tertiary);font-size:10px}',
      '.dsh-rs-ws-panel{position:absolute;z-index:30;top:calc(100% + 4px);left:0;box-sizing:border-box;width:260px;padding:6px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px rgb(0 0 0 / 18%)}',
      '.dsh-rs-ws-search{box-sizing:border-box;width:100%;height:26px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;font-size:12px}',
      '.dsh-rs-ws-list{display:flex;flex-direction:column;gap:1px;max-height:240px;margin-top:6px;overflow:auto}',
      '.dsh-rs-ws-item{display:block;width:100%;padding:5px 8px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-rs-ws-item-active{background:var(--dsw-alias-interactive-bg-hover)}',
      '@media (hover:hover){.dsh-rs-ws-item:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-rs-bulk{display:flex;align-items:center;gap:8px;margin-top:12px;padding:6px 10px;border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-interactive-bg-hover));font-size:12px;flex-wrap:wrap}',
      '.dsh-rs-btn{height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;font-size:12px;font-weight:500;cursor:pointer}',
      '.dsh-rs-btn-active{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}',
      '.dsh-rs-btn:disabled{opacity:.5;cursor:default}',
      '@media (hover:hover){.dsh-rs-btn:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-rs-notice{margin:10px 0 0;font-size:12px;line-height:18px}',
      '.dsh-rs-notice-ok{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-secondary))}',
      '.dsh-rs-notice-error{color:var(--dsw-alias-state-error-primary)}',
      '.dsh-rs-scroll{margin-top:14px;overflow-x:auto}',
      '.dsh-rs-row{display:grid;grid-template-columns:26px minmax(200px,1fr) 140px 150px 110px 110px 100px;gap:10px;align-items:center;min-width:820px;padding:7px 4px;border-bottom:0.5px solid var(--dsw-alias-border-l1,transparent);font-size:13px;line-height:20px}',
      '.dsh-rs-header{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
      '.dsh-rs-sort{display:inline-flex;align-items:center;gap:3px;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}',
      '.dsh-rs-sort-active{color:var(--dsw-alias-label-primary)}',
      '@media (hover:hover){.dsh-rs-sort:hover{color:var(--dsw-alias-label-primary)}}',
      '.dsh-rs-sort-arrow{font-size:8px;line-height:1}',
      '.dsh-rs-titlecell{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-rs-open{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '.dsh-rs-snippet{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
      '.dsh-rs-tag-hit{flex:none;background:var(--dsw-alias-state-business-tertiary,var(--dsw-alias-interactive-bg-hover));color:var(--dsw-alias-state-business-primary)}',
      '@media (hover:hover){.dsh-rs-row:not(.dsh-rs-header):hover{background:var(--dsw-alias-interactive-bg-hover);border-radius:var(--dsw-radius-sm,8px)}}',
      '.dsh-rs-open:hover{text-decoration:underline}',
      '.dsh-rs-workspace{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dsh-rs-tags{display:flex;gap:4px;overflow:hidden}',
      '.dsh-rs-tag{padding:1px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-interactive-bg-hover));color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;white-space:nowrap}',
      '.dsh-rs-dim{color:var(--dsw-alias-label-caption);font-size:11px}',
      '.dsh-rs-status{font-size:12px;white-space:nowrap}',
      '.dsh-rs-status-running{color:var(--dsw-alias-state-business-primary)}',
      '.dsh-rs-status-approval,.dsh-rs-status-planReview,.dsh-rs-status-question{color:var(--dsw-alias-state-warn-primary,var(--dsw-alias-label-primary))}',
      '.dsh-rs-status-unread{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-label-primary))}',
      '.dsh-rs-status-idle{color:var(--dsw-alias-label-tertiary)}',
      '.dsh-rs-status-archived{color:var(--dsw-alias-label-caption)}',
      '.dsh-rs-time{color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.dsh-rs-empty{margin:24px 0 0;color:var(--dsw-alias-label-tertiary);font-size:13px}',
      '.dsh-rs-back{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-right:4px;padding:0;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '@media (hover:hover){.dsh-rs-back:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
    ].join('\n')

    function PanelIcon({ size }) {
      return h('svg', {
        width: size ?? 16,
        height: size ?? 16,
        viewBox: '0 0 16 16',
        fill: 'none',
        focusable: 'false',
        'aria-hidden': true,
      },
        h('circle', { cx: 8, cy: 8, r: 5.75, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', {
          d: 'M8 4.6V8.2l2.6 1.6',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    /** One-line failure text for notices and menus. */
    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    /** Snapshot store shared by the page and the Session header. */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        set: (next) => {
          if (next === value) return
          value = next
          for (const listener of listeners) listener()
        },
      }
    }

    /** Back to the recent-sessions panel, only for a Session opened from it. */
    function BackButton({ sessionId, store, back, t }) {
      const marker = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
      if (marker === null || marker !== sessionId) return null
      return h('button', {
        type: 'button',
        className: 'dsh-rs-back',
        title: t('back.title'),
        'aria-label': t('back.title'),
        onClick: back,
      }, h('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
      }, h('path', {
        d: 'M10 3.5 5.5 8l4.5 4.5',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      })))
    }

    /** Searchable workspace picker: a trigger button plus a filtered option list. */
    function WorkspaceFilter({ label, options, value, onChange, t }) {
      const [open, setOpen] = useState(false)
      const [text, setText] = useState('')
      const box = useRef(null)
      useEffect(() => {
        if (!open) return
        const dismiss = (event) => {
          if (box.current !== null && !box.current.contains(event.target)) setOpen(false)
        }
        const escape = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', dismiss)
        document.addEventListener('keydown', escape)
        return () => {
          document.removeEventListener('mousedown', dismiss)
          document.removeEventListener('keydown', escape)
        }
      }, [open])
      const current = options.find((option) => option.value === value) ?? options[0]
      const needle = text.trim().toLowerCase()
      const matches = needle === ''
        ? options
        : options.filter((option) => option.label.toLowerCase().includes(needle))
      return h('div', { className: 'dsh-rs-filter' }, label,
        h('div', { className: 'dsh-rs-ws', ref: box },
          h('button', {
            type: 'button',
            className: 'dsh-rs-ws-trigger',
            'aria-label': label,
            'aria-haspopup': 'listbox',
            'aria-expanded': open,
            title: current?.label ?? '',
            onClick: () => setOpen((openNow) => !openNow),
          },
            h('span', { className: 'dsh-rs-ws-label' }, current?.label ?? ''),
            h('span', { className: 'dsh-rs-caret', 'aria-hidden': true }, '▾')),
          open ? h('div', { className: 'dsh-rs-ws-panel' },
            h('input', {
              className: 'dsh-rs-ws-search',
              type: 'search',
              value: text,
              placeholder: t('filter.workspaceSearch'),
              'aria-label': t('filter.workspaceSearch'),
              autoFocus: true,
              onChange: (event) => setText(event.target.value),
            }),
            h('div', { className: 'dsh-rs-ws-list', role: 'listbox', 'aria-label': label },
              matches.length === 0
                ? h('span', { className: 'dsh-rs-dim' }, t('filter.noMatch'))
                : matches.map((option) => h('button', {
                  key: option.value === '' ? '__ungrouped__' : option.value,
                  type: 'button',
                  role: 'option',
                  'aria-selected': option.value === value,
                  className: `dsh-rs-ws-item${option.value === value ? ' dsh-rs-ws-item-active' : ''}`,
                  title: option.label,
                  onClick: () => {
                    onChange(option.value)
                    setOpen(false)
                    setText('')
                  },
                }, option.label)))) : null))
    }

    /**
     * Open the browser's own date/time popup when the field is clicked, not only
     * when its calendar button is. Segments stay clickable for typing because a
     * refused `showPicker()` (no gesture, already open) is ignored.
     */
    function openNativePicker(event) {
      try {
        event.currentTarget.showPicker?.()
      } catch {}
    }

    /** Grafana-style time picker: quick ranges beside an absolute from/to range. */
    function TimeRangeFilter({ value, from, to, onChange, t }) {
      const [open, setOpen] = useState(false)
      const [local, setLocal] = useState(value)
      const [draftFrom, setDraftFrom] = useState(from)
      const [draftTo, setDraftTo] = useState(to)
      const box = useRef(null)
      useEffect(() => {
        if (!open) return
        const dismiss = (event) => {
          if (box.current !== null && !box.current.contains(event.target)) setOpen(false)
        }
        const escape = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', dismiss)
        document.addEventListener('keydown', escape)
        return () => {
          document.removeEventListener('mousedown', dismiss)
          document.removeEventListener('keydown', escape)
        }
      }, [open])
      useEffect(() => {
        if (!open) return
        setLocal(value)
        setDraftFrom(from)
        setDraftTo(to)
      }, [open, from, to, value])
      const label = value === 'custom' && (from !== '' || to !== '')
        ? `${from.replace('T', ' ') || '…'} → ${to.replace('T', ' ') || '…'}`
        : t(`range.${value}`)
      const pick = (next) => {
        onChange(next)
        setOpen(false)
      }
      return h('div', { className: 'dsh-rs-filter' }, t('filter.range'),
        h('div', { className: 'dsh-rs-tr', ref: box },
          h('button', {
            type: 'button',
            className: 'dsh-rs-tr-trigger',
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            'aria-label': `${t('filter.range')}: ${label}`,
            title: label,
            onClick: () => setOpen((openNow) => !openNow),
          },
            h('span', { className: 'dsh-rs-tr-label' }, label),
            h('span', { className: 'dsh-rs-caret', 'aria-hidden': true }, '▾')),
          open ? h('div', {
            className: `dsh-rs-tr-panel${local === 'custom' ? ' dsh-rs-tr-panel-wide' : ''}`,
            role: 'dialog',
            'aria-label': t('range.absolute'),
          },
            h('div', { className: 'dsh-rs-tr-col dsh-rs-tr-quick' },
              h('p', { className: 'dsh-rs-tr-title' }, t('range.quick')),
              ['all', '1d', '3d', '7d', '30d'].map((key) => h('button', {
                key,
                type: 'button',
                className: `dsh-rs-ws-item${local === key ? ' dsh-rs-ws-item-active' : ''}`,
                onMouseEnter: () => setLocal(key),
                onFocus: () => setLocal(key),
                onClick: () => pick({ range: key, from: '', to: '' }),
              }, t(`range.${key}`))),
              h('button', {
                type: 'button',
                className: `dsh-rs-ws-item${local === 'custom' ? ' dsh-rs-ws-item-active' : ''}`,
                'aria-expanded': local === 'custom',
                onMouseEnter: () => setLocal('custom'),
                onFocus: () => setLocal('custom'),
                onClick: () => setLocal('custom'),
              }, t('range.custom'))),
            local === 'custom' ? h('div', { className: 'dsh-rs-tr-col dsh-rs-tr-absolute' },
              h('p', { className: 'dsh-rs-tr-title' }, t('range.absolute')),
              h('label', { className: 'dsh-rs-tr-field' }, t('filter.customFrom'),
                h('input', {
                  className: 'dsh-rs-date',
                  type: 'datetime-local',
                  step: 60,
                  value: draftFrom,
                  onClick: openNativePicker,
                  onChange: (event) => setDraftFrom(event.target.value),
                })),
              h('label', { className: 'dsh-rs-tr-field' }, t('filter.customTo'),
                h('input', {
                  className: 'dsh-rs-date',
                  type: 'datetime-local',
                  step: 60,
                  value: draftTo,
                  onClick: openNativePicker,
                  onChange: (event) => setDraftTo(event.target.value),
                })),
              h('button', {
                type: 'button',
                className: 'dsh-rs-btn dsh-rs-tr-apply',
                onClick: () => pick({ range: 'custom', from: draftFrom, to: draftTo }),
              }, t('range.apply'))) : null) : null))
    }

    function RecentSessionsPage({ useSessions, useSessionStatus, useWorkspaces, search, openSession, openSessionMenu, archiveSession, unarchiveSession, exportOne, t }) {
      const list = useSessions((state) => state)
      const statuses = useSessionStatus((state) => state)
      const workspaceState = useWorkspaces((state) => state)
      const [createdAt, setCreatedAt] = useState({})
      const [query, setQuery] = useState('')
      const [content, setContent] = useState(EMPTY_CONTENT)
      const [filters, setFilters] = useState({ workspace: 'all', range: 'all', status: 'all', tag: 'all', from: '', to: '' })
      const [sort, setSort] = useState({ key: 'updatedAt', direction: 'desc' })
      const [mode, setMode] = useState(null)
      const [format, setFormat] = useState('md')
      const [selected, setSelected] = useState(() => new Set())
      const [notice, setNotice] = useState(null)
      const [searching, setSearching] = useState(false)
      const [busy, setBusy] = useState(false)
      const searchRef = useRef(search)
      searchRef.current = search

      useEffect(() => {
        let live = true
        fetch(CREATED_AT_ROUTE)
          .then((response) => response.json())
          .then((body) => {
            if (live && body?.ok === true) setCreatedAt(body.value ?? {})
          })
          .catch(() => {})
        return () => {
          live = false
        }
      }, [])

      useEffect(() => {
        const wanted = query.trim()
        if (wanted === '') {
          setSearching(false)
          setContent(EMPTY_CONTENT)
          return
        }
        const controller = new AbortController()
        const ask = (depth) => {
          let pending
          try {
            setSearching(true)
            pending = searchRef.current(wanted, controller.signal)
          } catch {
            setSearching(false)
            return
          }
          Promise.resolve(pending)
            .then((result) => {
              if (controller.signal.aborted) return
              setSearching(false)
              if (result?.ok === true) {
                const items = result.value?.items ?? []
                const partial = result.value?.partial === true
                setContent({
                  query: wanted,
                  items,
                  hasMore: result.value?.hasMore === true,
                  partial,
                })
                // A partial answer means the Host ran out of scan budget; asking
                // again reads only what is still uncached, so it usually completes.
                if (partial && depth < 1 && items.length === 0) {
                  setTimeout(() => {
                    if (!controller.signal.aborted) ask(depth + 1)
                  }, 700)
                }
                return
              }
              // A refused or broken content search must not look like "no match".
              setNotice({ tone: 'error', text: t('notice.searchFailed', { message: result?.error?.message ?? 'HTTP' }) })
            })
            .catch((error) => {
              // Every keystroke aborts the request before it; that is not a failure.
              if (controller.signal.aborted || error?.name === 'AbortError') return
              setSearching(false)
              setNotice({ tone: 'error', text: t('notice.searchFailed', { message: messageOf(error) }) })
            })
        }
        const timer = setTimeout(() => ask(0), 250)
        return () => {
          clearTimeout(timer)
          controller.abort()
        }
      }, [query])

      useEffect(() => {
        if (notice === null) return
        const timer = setTimeout(() => setNotice(null), 6000)
        return () => clearTimeout(timer)
      }, [notice])

      const rows = useMemo(
        () => buildRows(list, workspaceState, statuses, createdAt),
        [list, workspaceState, statuses, createdAt],
      )
      const contentIds = useMemo(
        () => new Set(content.items.map((item) => item.sessionId)),
        [content],
      )
      const snippets = useMemo(() => contentSnippets(content), [content])
      const visible = useMemo(
        () => filterRows(rows, { ...filters, query, contentIds }),
        [rows, filters, query, contentIds],
      )
      const ordered = useMemo(() => sortRows(visible, sort), [visible, sort])
      const selectable = useMemo(
        () => (mode === 'archive' ? ordered.filter((row) => !row.archived) : ordered),
        [ordered, mode],
      )

      // Keep bulk actions on the rows the user can still see: a filtered-away
      // selection must not be archived by a click the list no longer shows.
      useEffect(() => {
        setSelected((current) => {
          if (current.size === 0) return current
          const shown = new Set(visible.map((row) => row.id))
          const next = new Set([...current].filter((id) => shown.has(id)))
          return next.size === current.size ? current : next
        })
      }, [visible])

      const toggle = (id) => setSelected((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      const allSelected = selectable.length > 0 && selectable.every((row) => selected.has(row.id))
      const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map((row) => row.id)))
      const leaveMode = () => {
        setMode(null)
        setSelected(new Set())
      }
      const enterMode = (next) => {
        setMode((current) => (current === next ? null : next))
        setSelected(new Set())
      }

      const runBulk = async () => {
        const ids = [...selected]
        if (ids.length === 0 || mode === null) return
        setBusy(true)
        let done = 0
        let failure = ''
        for (const id of ids) {
          if (mode === 'archive') {
            try {
              const result = await archiveSession(id)
              if (result?.ok === true) done++
              else failure = result?.error?.message ?? failure
            } catch (error) {
              failure = messageOf(error)
            }
          } else {
            const row = rows.find((candidate) => candidate.id === id)
            if (row === undefined) continue
            try {
              await exportOne(row, format)
              done++
            } catch (error) {
              failure = messageOf(error)
            }
          }
        }
        setBusy(false)
        setNotice(failure === ''
          ? { tone: 'ok', text: t(mode === 'archive' ? 'notice.archived' : 'notice.bulkExported', { n: done }) }
          : {
            tone: 'error',
            text: t(mode === 'archive' ? 'notice.failed' : 'notice.bulkExportFailed', { n: ids.length - done, message: failure }),
          })
        leaveMode()
      }

      const open = (row) => {
        if (row.archived) {
          setNotice({ tone: 'error', text: t('notice.archivedNotOpenable') })
          return
        }
        openSession(row.id)
      }

      const workspaceOptions = [{ value: 'all', label: t('filter.all') }]
        .concat((workspaceState?.items ?? []).map((workspace) => ({
          value: workspace.workspaceId,
          label: (workspace.title ?? '').trim() || workspace.path || workspace.workspaceId,
        })))
      if (rows.some((row) => row.workspaceId === '')) {
        workspaceOptions.push({ value: '', label: t('workspace.ungrouped') })
      }

      const filterSelect = (name, label, value, options) => h('label', { className: 'dsh-rs-filter' },
        label,
        h('select', {
          className: 'dsh-rs-select',
          value,
          'aria-label': label,
          onChange: (event) => setFilters((current) => ({ ...current, [name]: event.target.value })),
        }, options.map((option) => h('option', { key: option.value, value: option.value }, option.label))))

      const statusOptions = [
        ['all', 'status.all'], ['active', 'status.active'], ['waiting', 'status.waiting'],
        ['unread', 'status.unread'], ['idle', 'status.idle'], ['archived', 'status.archived'],
      ].map(([value, key]) => ({ value, label: t(key) }))

      const sortHeader = (key, label) => h('button', {
        type: 'button',
        className: `dsh-rs-sort${sort.key === key ? ' dsh-rs-sort-active' : ''}`,
        title: t('sort.hint'),
        onClick: () => setSort((current) => (current.key === key
          ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
          : { key, direction: key === 'title' || key === 'workspace' ? 'asc' : 'desc' })),
      }, label, sort.key === key
        ? h('span', { className: 'dsh-rs-sort-arrow', 'aria-hidden': true }, sort.direction === 'asc' ? '▲' : '▼')
        : null)

      const tagOptions = [{ value: 'all', label: t('filter.all') }]
        .concat(TAG_RULES.map(([tag]) => ({ value: tag, label: t(`tag.${tag}`) })))
        .concat([{ value: 'none', label: t('filter.tagNone') }])

      return h('div', { className: 'dsh-rs-page' },
        h('style', null, CSS),
        h('div', { className: 'dsh-rs-head' },
          h('div', null,
            h('h1', { className: 'dsh-rs-title' }, t('title')),
            h('p', { className: 'dsh-rs-hint' }, t('hint'))),
          h('div', { className: 'dsh-rs-actions' },
            h('button', {
              type: 'button',
              className: `dsh-rs-btn${mode === 'archive' ? ' dsh-rs-btn-active' : ''}`,
              disabled: busy,
              onClick: () => enterMode('archive'),
            }, t('action.archive')),
            h('button', {
              type: 'button',
              className: `dsh-rs-btn${mode === 'export' ? ' dsh-rs-btn-active' : ''}`,
              disabled: busy,
              onClick: () => enterMode('export'),
            }, t('action.export')))),
        h('div', { className: 'dsh-rs-toolbar' },
          h('div', { className: 'dsh-rs-toolbar-row' },
            h('label', { className: 'dsh-rs-filter dsh-rs-search-field' }, t('search.label'),
              h('div', { className: 'dsh-rs-search-wrap' },
                h('span', { className: 'dsh-rs-search-icon', 'aria-hidden': true },
                  h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none' },
                    h('circle', { cx: 7, cy: 7, r: 4.5, stroke: 'currentColor', strokeWidth: 1.4 }),
                    h('path', { d: 'M10.4 10.4 13.5 13.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))),
                h('input', {
                  className: 'dsh-rs-search',
                  type: 'search',
                  value: query,
                  placeholder: t('search.placeholder'),
                  'aria-label': t('search.placeholder'),
                  onChange: (event) => setQuery(event.target.value),
                })),
                searching ? h('span', { className: 'dsh-rs-search-spin', role: 'status', 'aria-label': t('search.loading') },
                  h('span', { className: 'dsh-rs-spinner', 'aria-hidden': true })) : null),
            h('span', { className: 'dsh-rs-count' },
              t('count', { shown: ordered.length, total: rows.length }),
              content.hasMore ? ` · ${t('search.truncated', { n: CONTENT_HIT_LIMIT })}` : '',
              !content.hasMore && content.partial ? ` · ${t('search.partial')}` : '')),
          h('div', { className: 'dsh-rs-toolbar-row' },
            h('div', { className: 'dsh-rs-filters' },
              h(WorkspaceFilter, {
                label: t('filter.workspace'),
                options: workspaceOptions,
                value: filters.workspace,
                onChange: (next) => setFilters((current) => ({ ...current, workspace: next })),
                t,
              }),
              h(TimeRangeFilter, {
                value: filters.range,
                from: filters.from,
                to: filters.to,
                onChange: (next) => setFilters((current) => ({ ...current, ...next })),
                t,
              }),
              filterSelect('status', t('filter.status'), filters.status, statusOptions),
              filterSelect('tag', t('filter.tag'), filters.tag, tagOptions)))),
        mode !== null ? h('div', { className: 'dsh-rs-bulk' },
          h('span', null, t('bulk.selected', { n: selected.size })),
          mode === 'export' ? h('label', { className: 'dsh-rs-filter' }, t('bulk.exportFormat'),
            h('select', {
              className: 'dsh-rs-select',
              value: format,
              'aria-label': t('bulk.exportFormat'),
              onChange: (event) => setFormat(event.target.value),
            }, BULK_FORMATS.map((value) => h('option', { key: value, value }, t(`export.${value}`))))) : null,
          h('button', {
            type: 'button',
            className: 'dsh-rs-btn',
            disabled: busy || selected.size === 0,
            onClick: runBulk,
          }, t(mode === 'archive' ? 'bulk.confirmArchive' : 'bulk.confirmExport')),
          h('button', {
            type: 'button',
            className: 'dsh-rs-btn',
            disabled: busy,
            onClick: leaveMode,
          }, t('bulk.cancel')),
          h('span', { className: 'dsh-rs-dim' }, t(mode === 'archive' ? 'bulk.hintArchive' : 'bulk.hintExport'))) : null,
        notice !== null ? h('p', { className: `dsh-rs-notice dsh-rs-notice-${notice.tone}`, role: 'status' }, notice.text) : null,
        searching && ordered.length === 0
          ? h('p', { className: 'dsh-rs-empty dsh-rs-loading' },
            h('span', { className: 'dsh-rs-spinner', 'aria-hidden': true }),
            t('search.loading'))
          : ordered.length === 0
          ? h('p', { className: 'dsh-rs-empty' }, t('empty'))
          : h('div', { className: 'dsh-rs-scroll' },
            h('div', { className: 'dsh-rs-row dsh-rs-header' },
              mode === null ? h('span') : h('input', {
                type: 'checkbox',
                checked: allSelected,
                'aria-label': t('select.all'),
                onChange: toggleAll,
              }),
              sortHeader('title', t('column.session')),
              sortHeader('workspace', t('column.workspace')),
              h('span', null, t('column.tags')),
              sortHeader('status', t('column.status')),
              sortHeader('updatedAt', t('column.updated')),
              sortHeader('createdAt', t('column.created'))),
            ordered.map((row) => h('div', {
              className: 'dsh-rs-row',
              key: row.id,
              onContextMenu: (event) => {
                event.preventDefault()
                openSessionMenu(row, { x: event.clientX, y: event.clientY })
              },
            },
              mode === null ? h('span') : h('input', {
                type: 'checkbox',
                checked: selected.has(row.id),
                disabled: mode === 'archive' && row.archived,
                'aria-label': row.title || row.id,
                onChange: () => toggle(row.id),
              }),
              h('div', { className: 'dsh-rs-titlecell' },
                h('button', {
                  type: 'button',
                  className: 'dsh-rs-open',
                  title: row.title || t('untitled'),
                  onClick: () => open(row),
                }, row.title || t('untitled')),
                snippets.has(row.id) ? h('span', { className: 'dsh-rs-snippet', title: snippets.get(row.id) },
                  h('span', { className: 'dsh-rs-tag dsh-rs-tag-hit' }, t('search.hit')),
                  snippets.get(row.id)) : null),
              h('span', { className: 'dsh-rs-workspace', title: row.workspaceTitle }, row.workspaceTitle || t('workspace.ungrouped')),
              h('span', { className: 'dsh-rs-tags' }, row.tags.length === 0
                ? h('span', { className: 'dsh-rs-dim' }, t('tag.none'))
                : row.tags.map((tag) => h('span', { key: tag, className: 'dsh-rs-tag' }, t(`tag.${tag}`)))),
              h('span', { className: `dsh-rs-status dsh-rs-status-${row.status}` }, t(`status.${row.status}`)),
              h('span', { className: 'dsh-rs-time', title: absoluteTime.format(row.updatedAt) }, ago(row.updatedAt)),
              h('span', { className: 'dsh-rs-time', title: row.createdAt === undefined ? '' : absoluteDay.format(row.createdAt) },
                row.createdAt === undefined ? '—' : absoluteDay.format(row.createdAt))))),
      )
    }


    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-session-table: dictionaries')
      const t = ctx.locale.bind(NS)
      const returnTo = createStore(null)
      const message = (text, success) => ctx.contextMenus.notify(text, success)

      ctx.effect(() => ctx.contextMenus.register({
        id: 'dsh-session-table.export',
        target: 'session',
        order: 700,
        resolve: (target) => [{
          id: 'dsh-session-table.export',
          label: t('export.menu'),
          separatorBefore: true,
          afterContent: true,
          children: EXPORT_FORMATS.map((format) => ({
            id: `dsh-session-table.export.${format}`,
            label: t(`export.${format}`),
            run: () => {
              exportSession({ id: target.sessionId, title: target.displayTitle }, format)
                .then(() => message(t('notice.exported', { name: target.displayTitle || target.sessionId }), true))
                .catch((error) => message(t('notice.exportFailed', { message: messageOf(error) }), false))
            },
          })),
        }],
      }), 'dsh-session-table: session export menu')

      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: 'session-table-back',
        order: -10,
        locale: NS,
        inject: (sessionId) => ({
          sessionId,
          store: returnTo,
          back: () => {
            returnTo.set(null)
            try {
              ctx.layout.selectPanel(PANEL_ID)
            } catch {}
          },
        }),
      }, BackButton))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({
          search: async (query, signal) => {
            const response = await fetch(`${SEARCH_ROUTE}?q=${encodeURIComponent(query)}`, { signal })
            return await response.json()
          },
          openSession: (sessionId) => {
            returnTo.set(sessionId)
            ctx.uiWorkspace.openSession(sessionId)
          },
          openSessionMenu: (row, point) => ctx.contextMenus.open({
            kind: 'session',
            value: { sessionId: row.id, displayTitle: row.title || row.id },
          }, point),
          archiveSession: (sessionId) => ctx.workspaces.archiveSession(sessionId),
          unarchiveSession: (sessionId) => ctx.workspaces.unarchiveSession(sessionId),
          exportOne: (row, format) => exportSession(row, format),
        }),
      }, RecentSessionsPage))

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 5,
        locale: NS,
        label: () => t('panel'),
      }, PanelIcon))
    }

    return {
      inject: ['slots', 'locale', 'workspaces', 'uiWorkspace', 'contextMenus', 'layout'],
      apply,
      internals: { recentSessions, buildRows, filterRows, sortRows, contentSnippets, tagsFor, markdownToHtml, plainText },
    }
  },
})
