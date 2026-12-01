"use client"

import { useState, useRef, useEffect } from "react"
import { ShieldCheck, ShieldAlert, Phone, Pencil, X } from "lucide-react"
import PhoneInput from "react-phone-number-input"
import "react-phone-number-input/style.css"
import "../styles/phoneInput.css"
import { useAuth } from "../context/AuthContext"
import { useCurrency } from "../context/CurrencyContext"

/**
 * Prove a WhatsApp number from the account area.
 *
 * Signing up now includes this step, but every account made before it exists
 * with an unproved number -- and some with no number at all. This is where
 * those customers can put that right without being pushed through it.
 *
 * Nothing here is new machinery: it drives the same two endpoints the sign-up
 * flow uses, so the limits (one code a minute, five a day, five wrong guesses)
 * are enforced in one place on the server rather than being re-stated here.
 */
const PhoneVerificationCard = ({ phone = "", isPhoneVerified = false, onVerified }) => {
  const { sendPhoneCode, verifyPhone } = useAuth()
  const { currentCountry } = useCurrency()

  const [stage, setStage] = useState(phone ? "idle" : "edit") // idle | edit | code | done
  const [number, setNumber] = useState(phone || "")
  const [code, setCode] = useState(["", "", "", "", "", ""])
  const [maskedPhone, setMaskedPhone] = useState("")
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const inputRefs = useRef([])
  const verified = isPhoneVerified || stage === "done"

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  useEffect(() => {
    if (stage === "code") inputRefs.current[0]?.focus()
  }, [stage])

  const requestCode = async (phoneToUse) => {
    setSending(true)
    setError("")
    setNotice("")
    try {
      const data = await sendPhoneCode({
        phone: phoneToUse || undefined,
        country: String(currentCountry?.code || "AE").toLowerCase(),
      })
      setMaskedPhone(data.phone || "")
      setCooldown(data.cooldownSeconds || 60)
      setCode(["", "", "", "", "", ""])
      setStage("code")
      // The gateway releases one message a minute. When a code is queued
      // behind that, "sent" would have the customer staring at a quiet phone.
      setNotice(data.message || "Code sent on WhatsApp")
    } catch (err) {
      setError(err.message || "Couldn't send the code. Please try again.")
      if (err.status === 429) setCooldown(60)
    } finally {
      setSending(false)
    }
  }

  const submitCode = async (value) => {
    if (value.length !== 6 || verifying) return
    setVerifying(true)
    setError("")
    try {
      await verifyPhone(value)
      setStage("done")
      setNotice("")
      onVerified?.(number)
    } catch (err) {
      setError(err.message || "Verification failed. Please try again.")
      setCode(["", "", "", "", "", ""])
      inputRefs.current[0]?.focus()
    } finally {
      setVerifying(false)
    }
  }

  const handleDigit = (index, value) => {
    if (!/^\d*$/.test(value)) return
    const next = [...code]
    next[index] = value
    setCode(next)
    setError("")
    if (value && index < 5) inputRefs.current[index + 1]?.focus()
    if (next.every((d) => d !== "")) submitCode(next.join(""))
  }

  // People paste the whole code straight out of WhatsApp.
  const handlePaste = (e) => {
    e.preventDefault()
    const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6)
    if (!digits) return
    const next = ["", "", "", "", "", ""]
    digits.split("").forEach((d, i) => (next[i] = d))
    setCode(next)
    inputRefs.current[Math.min(digits.length, 5)]?.focus()
    if (digits.length === 6) submitCode(digits)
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

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3">
          <p className="text-sm font-medium text-red-800">{error}</p>
        </div>
      )}
      {notice && !error && (
        <div className="mb-4 rounded-lg bg-lime-50 border border-lime-200 px-4 py-3">
          <p className="text-sm font-medium text-lime-800">{notice}</p>
        </div>
      )}

      {verified ? (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2 text-gray-800 font-semibold">
            <Phone size={16} className="text-gray-400" />
            {maskedPhone || number || phone}
          </div>
          <button
            type="button"
            onClick={() => {
              setStage("edit")
              setNotice("")
              setError("")
            }}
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
              setError("Enter your WhatsApp number")
              return
            }
            requestCode(number.trim())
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
                setError("")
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
              disabled={sending}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send code on WhatsApp"}
            </button>
            {phone && (
              <button
                type="button"
                onClick={() => {
                  setStage("idle")
                  setNumber(phone)
                  setError("")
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
            <span className="font-semibold text-gray-900">{maskedPhone || number}</span>
          </p>
          <div className="flex gap-2">
            {code.map((digit, i) => (
              <input
                key={i}
                ref={(el) => (inputRefs.current[i] = el)}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={1}
                value={digit}
                onChange={(e) => handleDigit(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !code[i] && i > 0) inputRefs.current[i - 1]?.focus()
                }}
                onPaste={handlePaste}
                disabled={verifying}
                className="w-11 h-12 text-center text-xl font-bold border border-gray-300 rounded-lg focus:ring-2 focus:ring-lime-500 focus:border-lime-500 outline-none"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => submitCode(code.join(""))}
              disabled={verifying || code.some((d) => d === "")}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {verifying ? "Verifying..." : "Verify number"}
            </button>
            <button
              type="button"
              onClick={() => requestCode(number.trim())}
              disabled={sending || cooldown > 0}
              className="text-sm font-semibold text-lime-700 hover:text-lime-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? "Sending..." : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStage("edit")
                setError("")
                setNotice("")
              }}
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
              onClick={() => requestCode()}
              disabled={sending}
              className="px-5 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-600 text-slate-900 font-bold text-sm disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send code on WhatsApp"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStage("edit")
                setError("")
              }}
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
