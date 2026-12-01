"use client"

import { useState, useEffect } from "react"
import { ShieldCheck, ShieldAlert, Phone, Pencil, X } from "lucide-react"
import PhoneInput from "react-phone-number-input"
import "react-phone-number-input/style.css"
import "../styles/phoneInput.css"
import { useCurrency } from "../context/CurrencyContext"
import usePhoneVerification from "../hooks/usePhoneVerification"

/**
 * Prove a WhatsApp number from the account area.
 *
 * Signing up now includes this step, but every account made before it exists
 * with an unproved number -- and some with no number at all. This is where
 * those customers can put that right without being pushed through it.
 *
 * The asking and checking live in usePhoneVerification, shared with the gate on
 * checkout. What is local here is the shape of the screen: this one can be
 * walked away from, so it offers a number to change and a state to sit in.
 */
const PhoneVerificationCard = ({ phone = "", isPhoneVerified = false, onVerified }) => {
  const { currentCountry } = useCurrency()

  const [stage, setStage] = useState(phone ? "idle" : "edit") // idle | edit | code | done
  const [number, setNumber] = useState(phone || "")

  const pv = usePhoneVerification({
    onVerified: () => {
      setStage("done")
      onVerified?.(number)
    },
  })

  const verified = isPhoneVerified || stage === "done"

  useEffect(() => {
    if (stage === "code") pv.inputRefs.current[0]?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage])

  const send = async (phoneToUse) => {
    const { ok } = await pv.requestCode(phoneToUse)
    if (ok) setStage("code")
  }

  const goTo = (next) => {
    pv.setError("")
    pv.setNotice("")
    setStage(next)
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-6">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div
            className={`h-11 w-11 rounded-xl flex items-center justify-center ${
              verified ? "bg-lime-50 text-lime-600" : "bg-amber-50 text-amber-600"
            }`}
          >
            {verified ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
          </div>
          <div>
            <h3 className="font-bold text-gray-900">WhatsApp Number</h3>
            <p className="text-sm text-gray-500">
              {verified
                ? "Your number is verified."
                : "Verify your number so we can reach you about your orders."}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 text-xs font-bold px-3 py-1 rounded-full ${
            verified ? "bg-lime-100 text-lime-700" : "bg-amber-100 text-amber-700"
          }`}
        >
          {verified ? "Verified" : "Not verified"}
        </span>
      </div>

      {pv.error && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3">
          <p className="text-sm font-medium text-red-800">{pv.error}</p>
        </div>
      )}
      {pv.notice && !pv.error && (
        <div className="mb-4 rounded-lg bg-lime-50 border border-lime-200 px-4 py-3">
          <p className="text-sm font-medium text-lime-800">{pv.notice}</p>
        </div>
      )}

      {verified ? (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2 text-gray-800 font-semibold">
            <Phone size={16} className="text-gray-400" />
            {pv.maskedPhone || number || phone}
          </div>
          <button
            type="button"
            onClick={() => goTo("edit")}
            className="text-sm font-semibold text-lime-700 hover:text-lime-800 flex items-center gap-1"
          >
            <Pencil size={14} /> Change number
          </button>
        </div>
      ) : stage === "edit" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!number.trim()) {
              pv.setError("Enter your WhatsApp number")
              return
            }
            send(number.trim())
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="wa-number" className="block text-sm font-medium text-gray-700 mb-1">
              Your WhatsApp number
            </label>
            <PhoneInput
              id="wa-number"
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
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pv.sending}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {pv.sending ? "Sending..." : "Send code on WhatsApp"}
            </button>
            {phone && (
              <button
                type="button"
                onClick={() => {
                  setNumber(phone)
                  goTo("idle")
                }}
                className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-600 font-semibold text-sm hover:bg-gray-50"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : stage === "code" ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Enter the 6-digit code we sent to{" "}
            <span className="font-semibold text-gray-900">{pv.maskedPhone || number}</span>
          </p>
          <div className="flex gap-2">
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
                className="w-11 h-12 text-center text-xl font-bold border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 outline-none"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => pv.submitCode(pv.code.join(""))}
              disabled={pv.verifying || !pv.isComplete}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {pv.verifying ? "Verifying..." : "Verify number"}
            </button>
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
              onClick={() => goTo("edit")}
              className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1"
            >
              <X size={14} /> Wrong number
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-gray-800 font-semibold bg-gray-50 rounded-xl px-4 py-3">
            <Phone size={16} className="text-gray-400" />
            {number || phone}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => send(number.trim() || undefined)}
              disabled={pv.sending}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {pv.sending ? "Sending..." : "Send code on WhatsApp"}
            </button>
            <button
              type="button"
              onClick={() => goTo("edit")}
              className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-600 font-semibold text-sm hover:bg-gray-50"
            >
              Change
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default PhoneVerificationCard
