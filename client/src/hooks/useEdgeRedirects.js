import { useCallback, useEffect, useState } from "react"
import axios from "axios"
import config from "../config/config"
import { getSeoUnlockTokenIfValid } from "../utils/seoUnlock"

// How long the edge middleware holds the admin redirect list before asking
// the API again. Shown in the admin UI so an admin adding a redirect knows
// why the change is not live the instant they hit save.
export const EDGE_CACHE_SECONDS = 300

// Static rules baked into client/middleware.ts at build time. They are the
// SEO expert's category consolidation and cannot be edited from here: this
// count only reports how many are deployed, so the admin can see the edge is
// carrying them without opening the file.
export const STATIC_RULE_COUNT = 216

/**
 * Everything the two admin redirect screens need to reflect the edge layer.
 *
 * The list itself still comes from /api/redirects (auth + SEO unlock, full
 * rows). What this adds is the edge's view of the same data: how many active
 * rules it is serving, whether it can reach the API, and a status tester that
 * sends a HEAD-ish check through the public check endpoint. That is read-only
 * and safe to call from either screen.
 */
export default function useEdgeRedirects() {
  const [edge, setEdge] = useState({ loading: true, reachable: false, active: 0, error: "" })
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const refresh = useCallback(async () => {
    setEdge((s) => ({ ...s, loading: true, error: "" }))
    try {
      const { data } = await axios.get(`${config.API_URL}/api/redirects/public`, { timeout: 10000 })
      setEdge({ loading: false, reachable: true, active: Array.isArray(data) ? data.length : 0, error: "" })
    } catch (error) {
      setEdge({
        loading: false,
        reachable: false,
        active: 0,
        error: error?.message || "Could not reach the redirects endpoint",
      })
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Ask the API whether a path has a DB redirect. The edge middleware also
  // carries the static category rules, which this endpoint does not know
  // about, so a "no" here means "no admin-managed rule", not "no redirect at
  // all". The banner copy spells that out.
  const testPath = useCallback(async (path) => {
    const clean = String(path || "").trim()
    if (!clean) return null
    setTesting(true)
    setTestResult(null)
    try {
      const { data } = await axios.get(`${config.API_URL}/api/redirects/check`, {
        params: { path: clean },
        timeout: 10000,
      })
      const result = {
        path: clean,
        found: Boolean(data?.found),
        to: data?.redirectTo || "",
        type: data?.redirectType || "",
      }
      setTestResult(result)
      return result
    } catch (error) {
      const result = { path: clean, found: false, error: error?.message || "Check failed" }
      setTestResult(result)
      return result
    } finally {
      setTesting(false)
    }
  }, [])

  // After a create/update/delete the edge still serves the old list for up to
  // EDGE_CACHE_SECONDS. Callers use this to show that wait honestly instead of
  // claiming the change is live.
  const edgeLagNote = useCallback(
    () => `The edge serves the saved list for up to ${Math.round(EDGE_CACHE_SECONDS / 60)} minutes before it refetches.`,
    [],
  )

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem("adminToken")
    const seoUnlockToken = getSeoUnlockTokenIfValid()
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(seoUnlockToken ? { "X-SEO-Unlock-Token": seoUnlockToken } : {}),
    }
  }, [])

  return { edge, refresh, testing, testResult, testPath, edgeLagNote, authHeaders, STATIC_RULE_COUNT }
}
