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

      // Idle for most of the cycle, then a quick wave. Held to one short
      // burst per 6s so it reads as a nudge, not as a thing that never
      // stops moving.
      "@keyframes grabChatWave{",
      "0%,70%,100%{transform:scale(1) rotate(0)}",
      "75%{transform:scale(1.12) rotate(-10deg)}",
      "81%{transform:scale(1.12) rotate(10deg)}",
      "87%{transform:scale(1.12) rotate(-7deg)}",
      "93%{transform:scale(1.06) rotate(0)}}",

      ".launch{animation:grabChatPulse 2.6s ease-out infinite,grabChatWave 6s ease-in-out infinite}",
      // On hover the wave is dropped so the widget's own hover scale can take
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

      // Phones: the bubble shares the row with the button, so cap it against
      // the viewport instead of the vendor's calc(100vw - 110px), which
      // assumed the bubble had the full width to itself.
      "@media (max-width:430px){.teaser{max-width:calc(100vw - 120px);font-size:13.5px;padding:11px 30px 11px 13px}}",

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

    var apply = function () {
      // The guard stops the observer from re-triggering itself forever.
      if (label.textContent !== TEASER_TEXT) label.textContent = TEASER_TEXT
    }
    apply()
    new window.MutationObserver(apply).observe(label, {
      childList: true,
      characterData: true,
      subtree: true,
    })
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
