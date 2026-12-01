/**
 * Grab Assistant chat widget — our own skin on top of the vendor's widget.
 *
 * The vendor ships widget.js as-is and gives us no styling hooks, but it builds
 * its UI inside an OPEN shadow root, so we can append one stylesheet of our own
 * to that root. Appending last means our rules win at equal specificity without
 * any !important.
 *
 * What this changes, and why:
 *   1. The round launcher just sat there. It now pulses softly and gives a
 *      short wave every few seconds, so people actually notice it.
 *   2. The greeting bubble sat ON TOP of the launcher. It now sits beside it,
 *      on the same line, with a tail pointing at the button.
 *   3. The bubble's wording comes from the agent's "greeting" in the vendor
 *      dashboard, which is also the first message inside the chat. We only
 *      override the bubble, so the in-chat greeting is left alone.
 *
 * Nothing here is required for the widget to work. If the vendor renames a
 * class or drops the shadow root, every step below no-ops and the widget keeps
 * running on its own styles.
 */
;(function () {
  "use strict"

  // The short line on the bubble. Keep it under ~40 characters: the vendor
  // truncates its own greeting at 120, but the bubble is narrow now.
  var TEASER_TEXT = "Are you stuck? Get help now"

  var DEFAULT_RGB = "22,163,74" // the widget's own default green, used if we can't read the real one

  // How many times we are willing to put our text back before giving up. The
  // widget itself writes the bubble once, ~4s after load, so anything beyond a
  // handful means something else is fighting us. See the comment at the
  // observer below for why losing that fight has to be survivable.
  var MAX_TEXT_WRITES = 20

  /** "rgb(22, 163, 74)" -> "22,163,74", so we can build rgba() with our own alpha. */
  function toRgbParts(value) {
    var parts = String(value || "").match(/\d+(?:\.\d+)?/g)
    return parts && parts.length >= 3 ? parts[0] + "," + parts[1] + "," + parts[2] : DEFAULT_RGB
  }

  /**
   * @param near  the edge the launcher is pinned to ("right" or "left")
   * @param rgb   the brand colour as "r,g,b", for the pulse ring
   */
  function buildCss(near, rgb) {
    var far = near === "left" ? "right" : "left"
    var ring = function (spread, alpha) {
      return "0 6px 20px rgba(0,0,0,.22), 0 0 0 " + spread + " rgba(" + rgb + "," + alpha + ")"
    }

    return [
      // --- the launcher: a steady pulse, plus a wave every 6s -------------
      "@keyframes grabChatPulse{",
      "0%{box-shadow:" + ring("0", ".5") + "}",
      "70%{box-shadow:" + ring("16px", "0") + "}",
      "100%{box-shadow:" + ring("0", "0") + "}}",

      // A bounce every 6s: still for roughly five of them, then two hops and
      // back to rest. The whole move lives in the last 20% of the cycle, which
      // is what keeps it a glance-catcher rather than something that jiggles
      // without pause and gets tuned out (or shut off) within a minute.
      //
      // Each step carries its own easing, because that is what makes a bounce
      // read as weight: fast leaving the ground, slow at the top, accelerating
      // back down. A single ease-in-out across the lot just looks like drifting.
      // The second hop is deliberately much smaller -- that falloff is the part
      // the eye reads as bouncing rather than as two separate jumps.
      "@keyframes grabChatBounce{",
      "0%,76%{transform:translateY(0);animation-timing-function:cubic-bezier(.3,0,.4,1)}",
      "83%{transform:translateY(-16px);animation-timing-function:cubic-bezier(.6,0,.8,1)}",
      "89%{transform:translateY(0);animation-timing-function:cubic-bezier(.3,0,.4,1)}",
      "93%{transform:translateY(-6px);animation-timing-function:cubic-bezier(.6,0,.8,1)}",
      "97%,100%{transform:translateY(0)}}",

      ".launch{animation:grabChatPulse 2.6s ease-out infinite,grabChatBounce 6s linear infinite}",
      // On hover the bounce is dropped so the widget's own hover scale can take
      // over — an animated transform would otherwise beat it and the button
      // would feel dead under the cursor.
      ".launch:hover,.launch:focus-visible{animation:grabChatPulse 2.6s ease-out infinite}",
      // Nothing moves once the chat is open.
      ".launch.open{animation:none;box-shadow:0 6px 20px rgba(0,0,0,.22)}",

      // --- the bubble: beside the button, not above it --------------------
      // Both frames keep the centring translateY below, or the bubble would
      // jump down to sit on the page bottom for the length of the animation.
      "@keyframes grabChatSlide{",
      "from{opacity:0;transform:translateY(50%) translateX(" + (near === "left" ? "-" : "") + "14px) scale(.9)}",
      "to{opacity:1;transform:translateY(50%)}}",

      ".teaser{",
      // Pinned to the button's centre line (20px gutter + half of 58px) and
      // then pushed down by half its own height. Anchoring to the bottom
      // edge instead would leave the two misaligned the moment the text
      // wrapped to a second line.
      "bottom:49px;transform:translateY(50%);",
      near + ":90px;", // 20px gutter + 58px button + 12px gap
      far + ":auto;",
      "min-height:58px;", // matches the button, so a one-line bubble still has presence
      "display:flex;align-items:center;",
      "max-width:250px;",
      "padding:12px 32px 12px 15px;",
      "font-weight:600;",
      "border-radius:16px;",
      "animation:grabChatSlide .4s cubic-bezier(.2,.9,.3,1.25)}",

      // The tail that points at the button.
      ".teaser::after{content:'';position:absolute;" + near + ":-5px;top:50%;",
      "width:12px;height:12px;background:#fff;border-radius:2px;",
      "transform:translateY(-50%) rotate(45deg)}",

      // The dismiss X: centred now that the bubble is a single row.
      ".teaser button{top:50%;transform:translateY(-50%);" + near + ":7px;" + far + ":auto;padding:3px}",

      // --- phones ----------------------------------------------------------
      // The button's default 20px puts it on top of the mobile bottom nav
      // (Home, Cart, Wishlist, Account) and, on product and cart pages, on the
      // Buy Now / Checkout bar. Layout.jsx sets --chat-agent-bottom per route;
      // custom properties inherit into the shadow root, so we can read it here.
      // The bubble follows the button up by the same amount.
      "@media (max-width:767px){",
      ".launch:not(.open){bottom:var(--chat-agent-bottom,80px);" + near + ":16px}",
      ".teaser{bottom:calc(var(--chat-agent-bottom,80px) + 29px);" + near + ":86px;",
      // 86px of our own offset plus 80px to clear the site's WhatsApp bubble,
      // which floats at left:16px and is 56px wide. Without this the greeting
      // lies over it on a narrow phone and eats the tap. It may wrap to two
      // lines here; the centring above keeps it level with the button anyway.
      "max-width:calc(100vw - 166px);font-size:13.5px;padding:11px 30px 11px 13px}",
      ".panel{bottom:calc(var(--chat-agent-bottom,80px) + 72px);" + near + ":16px}}",

      // Below 481px the vendor makes the panel full-screen, so it must not
      // keep the raised bottom above or it hangs off the top of the screen.
      "@media (max-width:480px){.panel{bottom:0;" + near + ":0}}",

      // The vendor's reduced-motion block runs before ours, so repeat it.
      "@media (prefers-reduced-motion:reduce){.launch{animation:none}.teaser{animation:none}}",
    ].join("")
  }

  function enhance(host) {
    var root = host.shadowRoot
    if (!root || root.querySelector("style[data-grab-chat]")) return

    var launch = root.querySelector(".launch")
    if (!launch) return

    // Read the brand colour off the button the widget already painted, rather
    // than hardcoding a green that would drift if the agent's colour changes.
    // The logo variant (.lg) is a white circle with a coloured border; the
    // plain variant is a filled circle.
    var styles = window.getComputedStyle(launch)
    var rgb = toRgbParts(launch.classList.contains("lg") ? styles.borderTopColor : styles.backgroundColor)
    var near = styles.right !== "auto" && styles.right !== "" ? "right" : "left"

    var sheet = document.createElement("style")
    sheet.setAttribute("data-grab-chat", "")
    sheet.textContent = buildCss(near, rgb)
    root.appendChild(sheet)

    // The bubble's text is written 4s after load, and again whenever the
    // widget re-renders it, so watch the node instead of racing it.
    var label = root.querySelector(".teaser .tt")
    if (!label) return

    // This node must have exactly one writer. If anything else also rewrites
    // it, each write lands in the other's observer callback, and because those
    // callbacks are microtasks the two never yield back to the event loop —
    // the whole tab locks up. That is not hypothetical: Layout.jsx used to pin
    // this text to a different string, and together the two froze every page.
    //
    // Layout.jsx no longer touches it, so the guard below is enough on its own.
    // The counter is a backstop for the next time someone adds a second
    // writer: we lose the argument and the bubble shows their text, which is a
    // cosmetic bug instead of an unusable site.
    var writes = 0
    var textObserver = new window.MutationObserver(function () {
      if (label.textContent === TEASER_TEXT) return
      if (++writes > MAX_TEXT_WRITES) {
        textObserver.disconnect()
        return
      }
      label.textContent = TEASER_TEXT
    })
    if (label.textContent !== TEASER_TEXT) label.textContent = TEASER_TEXT
    textObserver.observe(label, { childList: true, characterData: true, subtree: true })
  }

  function findHost() {
    var host = document.querySelector("div[data-chat-agent]")
    if (!host || !host.shadowRoot) return false
    enhance(host)
    return true
  }

  if (findHost()) return
  if (!window.MutationObserver) return

  // The widget is loaded async and only mounts after its /config call, so wait
  // for the host to land. Give up after a minute rather than observing the
  // whole document for the life of the page.
  var observer = new window.MutationObserver(function () {
    if (findHost()) observer.disconnect()
  })
  observer.observe(document.documentElement, { childList: true, subtree: true })
  window.setTimeout(function () {
    observer.disconnect()
  }, 60000)
})()
