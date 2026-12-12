import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import axios from 'axios'
import config from '../config/config'

// Redirects are full page loads, so a rule that points back at a page already
// visited in the same chain (A -> B -> A, or a page onto itself with a trailing
// slash) would reload forever. The chain is remembered across those loads and a
// repeat ends it: the visitor stays on the page they reached.
const CHAIN_KEY = "redirect-chain"
const CHAIN_WINDOW_MS = 15000

const normalizeChainPath = (path = "") => (String(path).replace(/\/+$/, "") || "/").toLowerCase()

const readChain = () => {
  try {
    const chain = JSON.parse(sessionStorage.getItem(CHAIN_KEY) || "null")
    if (chain && Array.isArray(chain.paths) && Date.now() - chain.at < CHAIN_WINDOW_MS) return chain.paths
  } catch (_) {
    // unreadable storage counts as no chain
  }
  return []
}

const writeChain = (paths) => {
  try {
    sessionStorage.setItem(CHAIN_KEY, JSON.stringify({ paths, at: Date.now() }))
  } catch (_) {
    // best effort
  }
}

const RedirectHandler = () => {
  const location = useLocation()
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const checkRedirect = async () => {
      // Don't check admin or super admin routes
      if (location.pathname.startsWith('/admin') || 
          location.pathname.startsWith('/grabiansadmin') ||
          location.pathname.startsWith('/superadmin') ||
          location.pathname.startsWith('/grabiansuperadmin')) {
        setChecked(true)
        return
      }

      try {
        const currentPath = location.pathname
        console.log('🔍 Checking redirect for path:', currentPath)
        
        // Fetch active redirects from backend
        const response = await axios.get(`${config.API_URL}/api/redirects/check`, {
          params: { path: currentPath }
        })

        if (response.data && response.data.found && response.data.redirectTo) {
          const { redirectTo, redirectType } = response.data

          const chain = readChain()
          const here = normalizeChainPath(currentPath)
          if (chain.includes(here)) {
            console.warn('Redirect loop stopped at:', currentPath)
            setChecked(true)
            return
          }
          writeChain([...chain, here])

          console.log('✅ Redirect found! Redirecting to:', redirectTo)
          
          // Check if redirectTo is external URL
          if (redirectTo.startsWith('http://') || redirectTo.startsWith('https://')) {
            // External redirect - use window.location.replace for permanent redirects
            if (redirectType === '301' || redirectType === '308') {
              window.location.replace(redirectTo)
            } else {
              window.location.href = redirectTo
            }
          } else {
            // Internal redirect
            if (redirectType === '301' || redirectType === '308') {
              window.location.replace(redirectTo)
            } else {
              window.location.href = redirectTo
            }
          }
        } else {
          // A page with no redirect is the end of any chain that led here.
          try {
            sessionStorage.removeItem(CHAIN_KEY)
          } catch (_) {
            // best effort
          }
          setChecked(true)
        }
      } catch (error) {
        // No redirect found - allow page to load normally
        console.debug('❌ No redirect found for:', location.pathname)
        setChecked(true)
      }
    }

    checkRedirect()
  }, [location.pathname])

  return null
}

export default RedirectHandler
