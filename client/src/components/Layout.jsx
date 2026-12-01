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

  // The chat widget's round button sits exactly where the mobile bottom nav
  // (Home, Cart, Wishlist, Account) and the sticky action bar (Buy Now, Add to
  // Cart) live, so it has to be lifted clear on those pages. This variable is
  // the only part of that which needs React: it depends on the route.
  //
  // Everything else about the widget — its styling, its animation and the text
  // on its greeting bubble — lives in public/chat-agent-style.js, which reads
  // this variable from inside the widget's shadow root and also covers the
  // landing page and download-app page, where this component never mounts.
  //
  // Nothing here may write into that shadow root. This effect used to pin the
  // bubble's text with its own MutationObserver; when a second script started
  // doing the same with different text, the two rewrote the node inside each
  // other's callbacks forever and locked up the main thread. One owner only.
  useEffect(() => {
    if (typeof document === "undefined") return
    document.documentElement.style.setProperty(
      "--chat-agent-bottom",
      hasStickyActionBar ? "150px" : "80px",
    )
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
