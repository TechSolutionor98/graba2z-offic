import { useState } from "react"
import { Globe, RefreshCw, Search, CheckCircle2, XCircle, AlertTriangle, Loader2 } from "lucide-react"
import useEdgeRedirects, { STATIC_RULE_COUNT } from "../../hooks/useEdgeRedirects"

// Shared by both redirect screens (/admin/blog-redirects and
// /admin/seo-settings/redirects). One component so the two pages cannot drift:
// if the edge banner changes, it changes everywhere.
//
// The banner answers the question an admin actually has after saving a
// redirect: "is it live?" The honest answer is "the edge picked it up within
// five minutes", which is why the refresh button and the timestamp are here.
export const EdgeStatusBanner = () => {
  const { edge, refresh } = useEdgeRedirects()
  const [refreshing, setRefreshing] = useState(false)

  const onRefresh = async () => {
    setRefreshing(true)
    await refresh()
    setRefreshing(false)
  }

  return (
    <div
      className={`rounded-lg border p-4 mb-6 ${
        edge.loading
          ? "bg-gray-50 border-gray-200"
          : edge.reachable
            ? "bg-green-50 border-green-200"
            : "bg-amber-50 border-amber-200"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {edge.loading ? (
            <Loader2 size={20} className="text-gray-400 animate-spin mt-0.5" />
          ) : edge.reachable ? (
            <CheckCircle2 size={20} className="text-green-600 mt-0.5" />
          ) : (
            <AlertTriangle size={20} className="text-amber-600 mt-0.5" />
          )}
          <div>
            <p className="font-semibold text-sm text-gray-900 flex items-center gap-2">
              <Globe size={14} className="text-gray-500" />
              Server-side redirects (edge middleware)
            </p>
            {edge.loading ? (
              <p className="text-sm text-gray-600 mt-1">Checking the edge…</p>
            ) : edge.reachable ? (
              <p className="text-sm text-gray-700 mt-1">
                Live and answering <strong>301/302</strong> before the page loads: {edge.active} admin rule
                {edge.active === 1 ? "" : "s"} + {STATIC_RULE_COUNT} built-in SEO category rules. A new or edited
                redirect is picked up within 5 minutes — no deploy needed.
              </p>
            ) : (
              <p className="text-sm text-amber-800 mt-1">
                The edge cannot reach the redirects endpoint ({edge.error}). Admin rules keep working from the last
                cached list; new ones wait until it reconnects.
              </p>
            )}
          </div>
        </div>
        <button
          onClick={onRefresh}
          disabled={refreshing || edge.loading}
          className="shrink-0 flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50"
          title="Re-check the edge status"
        >
          <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>
    </div>
  )
}

// Read-only check. A path goes in, the API's public check endpoint says
// whether an admin-managed redirect covers it. This is a preview of what the
// edge will do, not a guarantee of the HTTP status: the edge adds the static
// category rules and its own 5-minute cache on top.
export const RedirectTester = () => {
  const { testing, testResult, testPath } = useEdgeRedirects()
  const [path, setPath] = useState("")

  const submit = (e) => {
    e.preventDefault()
    if (path.trim()) testPath(path)
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
      <p className="text-sm font-semibold text-gray-900 mb-1">Test a redirect</p>
      <p className="text-xs text-gray-500 mb-3">
        Checks the admin-managed list. The built-in category rules live only in the edge middleware, so a path that
        only they cover shows as “no redirect” here but still 301s on the site.
      </p>
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="/old-category-page"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={testing || !path.trim()}
          className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-900 disabled:opacity-50 text-sm"
        >
          {testing ? "Checking…" : "Check"}
        </button>
      </form>

      {testResult && (
        <div
          className={`mt-3 flex items-start gap-2 p-3 rounded-lg text-sm ${
            testResult.error
              ? "bg-red-50 text-red-800"
              : testResult.found
                ? "bg-green-50 text-green-800"
                : "bg-gray-50 text-gray-700"
          }`}
        >
          {testResult.error ? (
            <XCircle size={16} className="mt-0.5 shrink-0" />
          ) : testResult.found ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-green-600" />
          ) : (
            <XCircle size={16} className="mt-0.5 shrink-0 text-gray-400" />
          )}
          <div>
            {testResult.error ? (
              <p>Check failed: {testResult.error}</p>
            ) : testResult.found ? (
              <p>
                <code className="font-mono">{testResult.path}</code> →{" "}
                <code className="font-mono font-semibold">{testResult.to}</code>{" "}
                <span className="ml-1 px-1.5 py-0.5 text-xs font-semibold rounded bg-green-100 text-green-800">
                  {testResult.type}
                </span>
              </p>
            ) : (
              <p>
                No admin-managed redirect for <code className="font-mono">{testResult.path}</code>. If it is one of the
                SEO category URLs, the edge middleware still redirects it.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
