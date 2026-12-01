"use client"

import { useEffect, useRef, useState } from "react"
import { ShieldCheck, X, Pencil } from "lucide-react"
import PhoneInput from "react-phone-number-input"
import "react-phone-number-input/style.css"
import "../styles/phoneInput.css"
import { useCurrency } from "../context/CurrencyContext"
import usePhoneVerification from "../hooks/usePhoneVerification"

/**
 * The WhatsApp check that stands between "Place your order" and the order.
 *
 * Accounts made before sign-up asked for a number have never proved one, and a
 * courier with an unreachable number is a failed delivery. Rather than send
 * those customers to their account page and lose the basket, the check happens
 * here, over the checkout, and the order they already asked for goes through
 * the moment it passes.
 *
 * It opens on the number they typed into the checkout form, not the one on the
 * account: that is the number this delivery will actually be made to, and the
 * server moves the account onto it when a code sent there is accepted.
 *
 * Closing it abandons nothing. The basket, the address and the payment choice
 * are all still on the page behind it.
 *
 * It stays mounted across a close so its state survives. Dismiss and press the
 * order button again and the same outstanding code is still waiting, instead of
 * the modal asking for a fresh one and being refused for a minute.
 *
 * @param open           whether the dialog is showing
 * @param phone          the number from the checkout form, in E.164
 * @param onVerified     run the order; called only after the server accepts a code
 * @param onUnavailable  run the order anyway; see the first-send effect below
 * @param onClose        dismiss and leave them on checkout, order not placed
 */
const CheckoutPhoneVerifyModal = ({ open = false, phone = "", onVerified, onUnavailable, onClose }) => {
  const { currentCountry } = useCurrency()
  const [number, setNumber] = useState(phone || "")
  const [editing, setEditing] = useState(!phone)

  const pv = usePhoneVerification({ onVerified })

  // Send the first code as soon as this opens: the shopper has already pressed
  // the order button, so making them press another one first is a step for
  // nothing. Only when there is no number to send to do we ask for one.
  //
  // 503 means the WhatsApp gateway is not configured on the server. Nobody can
  // verify anything in that state, and a missing environment variable must not
  // be allowed to stop the shop taking orders -- so the order goes through with
  // the number unproved, which is exactly where we were before this check
  // existed. Every other failure is the shopper's to resolve, here.
  // Guards the first send. StrictMode runs effects twice in development, and
  // this component is deliberately not remounted when the dialog is reopened --
  // either would ask for a second code, be refused as too soon, and greet the
  // shopper with "Resend in 60s" before they had read anything.
  const firstSendDone = useRef(false)

  useEffect(() => {
    if (!open || !phone || firstSendDone.current) return
    firstSendDone.current = true
    let cancelled = false
    pv.requestCode(phone).then((res) => {
      if (!cancelled && !res.ok && res.status === 503) onUnavailable?.()
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (open && pv.codeSent) pv.inputRefs.current[0]?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pv.codeSent])

  // A dialog over the checkout: Escape closes it, and the page behind must not
  // scroll away under it.
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.()
    }
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  const sendTo = async (value) => {
    const target = String(value || "").trim()
    if (!target) {
      pv.setError("Enter your WhatsApp number")
      return
    }
    const { ok, status } = await pv.requestCode(target)
    if (ok) setEditing(false)
    else if (status === 503) onUnavailable?.()
  }

  const showCode = pv.codeSent && !editing

  // After the hooks, never before: an early return above them would drop the
  // outstanding code and the cooldown every time the dialog was dismissed.
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-phone-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start gap-3 p-5 border-b border-gray-100">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-lime-50 text-lime-600 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="verify-phone-title" className="font-bold text-gray-900">
              Verify your WhatsApp number
            </h3>
            <p className="text-sm text-gray-500 mt-0.5">
              One last step — we use this number to confirm your order and for delivery updates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {pv.error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3">
              <p className="text-sm font-medium text-red-800">{pv.error}</p>
            </div>
          )}
          {pv.notice && !pv.error && (
            <div className="rounded-lg bg-lime-50 border border-lime-200 px-4 py-3">
              <p className="text-sm font-medium text-lime-800">{pv.notice}</p>
            </div>
          )}

          {showCode ? (
            <>
              <p className="text-sm text-gray-600">
                Enter the 6-digit code sent to{" "}
                <span className="font-semibold text-gray-900">{pv.maskedPhone || number}</span>
              </p>

              <div className="flex gap-2 justify-between">
                {pv.code.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => (pv.inputRefs.current[i] = el)}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => pv.handleDigit(i, e.target.value)}
                    onKeyDown={(e) => pv.handleKeyDown(i, e)}
                    onPaste={pv.handlePaste}
                    disabled={pv.verifying}
                    className="w-full h-12 text-center text-xl font-bold border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 outline-none disabled:bg-gray-50"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => pv.submitCode(pv.code.join(""))}
                disabled={pv.verifying || !pv.isComplete}
                className="w-full py-3 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold disabled:opacity-50"
              >
                {pv.verifying ? "Verifying..." : "Verify & place order"}
              </button>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => pv.requestCode(number.trim())}
                  disabled={pv.sending || pv.cooldown > 0}
                  className="text-sm font-semibold text-lime-700 hover:text-lime-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {pv.sending ? "Sending..." : pv.cooldown > 0 ? `Resend in ${pv.cooldown}s` : "Resend code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pv.setError("")
                    pv.setNotice("")
                    setEditing(true)
                  }}
                  className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1"
                >
                  <Pencil size={14} /> Wrong number?
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendTo(number)
              }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="checkout-wa-number" className="block text-sm font-medium text-gray-700 mb-1">
                  Your WhatsApp number
                </label>
                <PhoneInput
                  id="checkout-wa-number"
                  international
                  defaultCountry={currentCountry?.code || "AE"}
                  value={number}
                  onChange={(v) => {
                    setNumber(v || "")
                    pv.setError("")
                  }}
                  className="w-full"
                  placeholder="Enter WhatsApp number"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Use the number your WhatsApp is registered on. We'll send a 6-digit code to it.
                </p>
              </div>
              <button
                type="submit"
                disabled={pv.sending}
                className="w-full py-3 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold disabled:opacity-50"
              >
                {pv.sending ? "Sending..." : "Send code on WhatsApp"}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full text-sm text-gray-500 hover:text-gray-700 py-1"
          >
            Back to checkout
          </button>
        </div>
      </div>
    </div>
  )
}

export default CheckoutPhoneVerifyModal
