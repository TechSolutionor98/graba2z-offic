import { lazyWithRetry } from "../utils/lazyWithRetry"
import { Suspense, lazy, useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import Navbar from "./Navbar"
import BlogNavbar from "./BlogNavbar"
import StaticRouteSEO from "./StaticRouteSEO"
import StaticPageTranslationLoader from "./StaticPageTranslationLoader"
import StaticPageContentTranslator from "./StaticPageContentTranslator"

const Footer = lazyWithRetry(() => import("./Footer"))
const BlogFooter = lazyWithRetry(() => import("./BlogFooter"))

function WhatsAppButton({ raised = false }) {
  return (
    <a
      href="https://wa.me/971505033860"
      target="_blank"
      rel="noopener noreferrer"
      // Raised on pages with a sticky action bar, which occupies the space this
      // normally floats in. Left where it is, it lands on top of Buy Now or
      // Checkout and swallows the tap.
      className={`fixed ${raised ? "bottom-[150px]" : "bottom-20"} md:bottom-6 left-4 md:left-6 z-50`}
      aria-label="Chat on WhatsApp"
      style={{ transition: 'transform 0.2s' }}
    >
      <img
        src="/whatsapp.webp"
        alt="WhatsApp"
        width="56"
        height="56"
        className="w-14 h-14 rounded-full border-2 hover:scale-110"
        style={{ background: '#25D366' }}
      />
    </a>
  )
}

function Layout() {
  const location = useLocation()
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  )
  const [showDeferredChrome, setShowDeferredChrome] = useState(false)
  // Check if current path is a blog page (with or without language prefix)
  // Matches: /blogs, /blogs/slug, /ae-en/blogs, /ae-en/blogs/slug, /ar/blogs, etc.
  const isBlogPage = location.pathname.match(/^\/([a-z]{2}(-[a-z]{2})?\/)?blogs(\/|$)/i)
  // The pages that carry a sticky action bar on a phone: the product page's
  // Buy Now / Add to Cart, and the cart's total and Checkout. Both put a button
  // exactly where the WhatsApp bubble floats.
  const hasStickyActionBar = location.pathname.match(
    /^\/([a-z]{2}(-[a-z]{2})?\/)?(product\/|cart$|cart\/)/i,
  )

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768)
    }

    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  useEffect(() => {
    if (!isMobileViewport) {
      setShowDeferredChrome(true)
      return
    }

    setShowDeferredChrome(false)

    const revealChrome = () => setShowDeferredChrome(true)
    const idleId = window.setTimeout(revealChrome, 1400)

    window.addEventListener("scroll", revealChrome, { once: true, passive: true })
    window.addEventListener("pointerdown", revealChrome, { once: true, passive: true })
    window.addEventListener("touchstart", revealChrome, { once: true, passive: true })

    return () => {
      window.clearTimeout(idleId)
      window.removeEventListener("scroll", revealChrome)
      window.removeEventListener("pointerdown", revealChrome)
      window.removeEventListener("touchstart", revealChrome)
    }
  }, [isMobileViewport])

  // Manage AI Chat Widget position on mobile so it doesn't overlap
  // the mobile bottom navigation bar (Home, Cart, Wishlist, Account) or
  // the sticky action bar (Buy Now, Add to Cart) on product and cart pages.
  useEffect(() => {
    const isRaised = Boolean(hasStickyActionBar)
    const bottomValue = isRaised ? "150px" : "80px"

    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--chat-agent-bottom", bottomValue)
    }

    const targetGreeting = "I'm here to assist you."

    const applyStyleToShadow = () => {
      if (typeof document === "undefined") return false
      const host = document.querySelector("[data-chat-agent]")
      if (host && host.shadowRoot) {
        if (!host.shadowRoot.getElementById("grabatoz-chat-position-fix")) {
          const styleTag = document.createElement("style")
          styleTag.id = "grabatoz-chat-position-fix"
          styleTag.textContent = `
            @media (max-width: 767px) {
              .launch:not(.open) {
                bottom: var(--chat-agent-bottom, 80px) !important;
                right: 16px !important;
              }
              .teaser {
                bottom: calc(var(--chat-agent-bottom, 80px) + 11px) !important;
                right: 80px !important;
                max-width: calc(100vw - 165px) !important;
                font-size: 12px !important;
                white-space: nowrap !important;
                padding: 7px 26px 7px 11px !important;
                line-height: 1.2 !important;
                border-radius: 20px !important;
                display: flex !important;
                align-items: center !important;
              }
              .teaser .tt {
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
              }
              .teaser button {
                top: 50% !important;
                transform: translateY(-50%) !important;
                right: 6px !important;
                padding: 2px !important;
              }
            }
            @media (min-width: 481px) and (max-width: 767px) {
              .panel {
                bottom: calc(var(--chat-agent-bottom, 80px) + 72px) !important;
                right: 16px !important;
              }
            }
          `
          host.shadowRoot.appendChild(styleTag)
        }

        const updateGreeting = () => {
          const tt = host.shadowRoot.querySelector(".tt")
          if (tt && tt.textContent !== targetGreeting) {
            tt.textContent = targetGreeting
          }
        }

        updateGreeting()

        if (!host.shadowRoot._greetingObserver) {
          const teaser = host.shadowRoot.querySelector(".teaser")
          if (teaser) {
            const observer = new MutationObserver(updateGreeting)
            observer.observe(teaser, { childList: true, subtree: true, characterData: true })
            host.shadowRoot._greetingObserver = observer
          }
        }

        return true
      }
      return false
    }

    applyStyleToShadow()

    const observer = new MutationObserver(() => {
      applyStyleToShadow()
    })

    if (typeof document !== "undefined" && document.body) {
      observer.observe(document.body, { childList: true, subtree: true })
    }

    const timer = setInterval(applyStyleToShadow, 800)
    const stopTimer = setTimeout(() => clearInterval(timer), 8000)

    return () => {
      observer.disconnect()
      clearInterval(timer)
      clearTimeout(stopTimer)
    }
  }, [hasStickyActionBar])

  return (
    <div className="flex flex-col min-h-screen">
      <StaticRouteSEO />
      <StaticPageTranslationLoader />

      {/* Navbar - Conditional based on page */}
      {isBlogPage ? <BlogNavbar /> : <Navbar />}

      {/* Main Content Area - Grows to fill space */}
      <main className="flex-1 w-full bg-page-bg text-page-text">
        <StaticPageContentTranslator>
          <div className="w-full max-w-[1360px] mx-auto">
            <Outlet />
          </div>
        </StaticPageContentTranslator>
      </main>

      {/* Footer - Conditional based on page */}
      {showDeferredChrome && (
        <Suspense fallback={null}>
          {isBlogPage ? <BlogFooter /> : <Footer />}
        </Suspense>
      )}

      {/* WhatsApp Button */}
      {showDeferredChrome && <WhatsAppButton raised={Boolean(hasStickyActionBar)} />}
    </div>
  )
}

export default Layout
