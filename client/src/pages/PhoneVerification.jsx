"use client"

import { useState, useRef, useEffect } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import PhoneInput from "react-phone-number-input"
import "react-phone-number-input/style.css"
import "../styles/phoneInput.css"
import { useAuth } from "../context/AuthContext"
import { useLanguage } from "../context/LanguageContext"
import { useCurrency } from "../context/CurrencyContext"
import { resolvePostAuthPath, clearReturnPath } from "../utils/authRedirect"

/**
 * The second half of signup: prove the WhatsApp number.
 *
 * By the time anyone lands here the account already exists and the customer is
 * signed in -- the email step created it and handed back a token. That is what
 * lets this page call the protected endpoints, and it is also why the step can
 * be left for later rather than standing between somebody and the account they
 * just made. If the WhatsApp gateway is having a bad day, a customer who has
 * already proved their email address should not be locked out of the shop.
 */
const PhoneVerification = () => {
  const [code, setCode] = useState(["", "", "", "", "", ""])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [resendLoading, setResendLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [maskedPhone, setMaskedPhone] = useState("")
  const [editingNumber, setEditingNumber] = useState(false)
  const [newNumber, setNewNumber] = useState("")

  const inputRefs = useRef([])
  // React runs effects twice in development. Without this the page would ask
  // the gateway for two codes on every mount, burning two of the five a
  // customer gets in a day before they have typed anything.
  const firstSendDone = useRef(false)

  const navigate = useNavigate()
  const location = useLocation()
  const { user, sendPhoneCode, verifyPhone } = useAuth()
  const { getLocalizedPath } = useLanguage()
  const { currentCountry } = useCurrency()

  const phoneFromState = location.state?.phone || user?.phone || ""

  // Which country's dial code to assume for a local number ("0501234567").
  // The field below normally supplies a full +971... value and this never
  // matters; it is the safety net for a number typed without one.
  const selectedCountry = () => String(currentCountry?.code || "AE").toLowerCase()

  const goOn = () => {
    const redirectTo = resolvePostAuthPath(location.state, getLocalizedPath)
    clearReturnPath()
    navigate(redirectTo, { replace: true })
  }

  const requestCode = async ({ phone, silent } = {}) => {
    try {
      const data = await sendPhoneCode({ phone, country: selectedCountry() })
      setMaskedPhone(data.phone || "")
      setResendCooldown(data.cooldownSeconds || 60)
      setEditingNumber(false)
      setError("")
      setSuccess(data.message || "Code sent to your WhatsApp")
      setTimeout(() => setSuccess(""), 5000)
      return true
    } catch (err) {
      // A cooldown is not a failure worth shouting about on first load -- it
      // just means a code is already on its way from a moment ago.
      if (!(silent && err.status === 429)) {
        setError(err.message || "Couldn't send the code. Please try again.")
      }
      if (err.status === 429) setResendCooldown(60)
      return false
    }
  }

  // Send the first code automatically: the customer asked for this by signing
  // up, and making them press another button first would be pure ceremony.
  useEffect(() => {
    if (firstSendDone.current) return
    firstSendDone.current = true
    if (!phoneFromState) {
      setEditingNumber(true)
      return
    }
    requestCode({ silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [resendCooldown])

  useEffect(() => {
    inputRefs.current[0]?.focus()
  }, [editingNumber])

  const handleInputChange = (index, value) => {
    if (!/^\d*$/.test(value)) return
    const next = [...code]
    next[index] = value
    setCode(next)
    setError("")
    if (value && index < 5) inputRefs.current[index + 1]?.focus()
    if (next.every((d) => d !== "")) handleVerification(next.join(""))
  }

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // People paste the whole code out of WhatsApp rather than typing six boxes.
  const handlePaste = (e) => {
    e.preventDefault()
    const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6)
    if (!digits) return
    const next = ["", "", "", "", "", ""]
    digits.split("").forEach((d, i) => (next[i] = d))
    setCode(next)
    inputRefs.current[Math.min(digits.length, 5)]?.focus()
    if (digits.length === 6) handleVerification(digits)
  }

  const handleVerification = async (value) => {
    if (value.length !== 6 || loading) return
    setLoading(true)
    setError("")
    try {
      await verifyPhone(value)
      setSuccess("Number verified. Taking you through...")
      setTimeout(goOn, 1500)
    } catch (err) {
      setError(err.message || "Verification failed. Please try again.")
      setCode(["", "", "", "", "", ""])
      inputRefs.current[0]?.focus()
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    setResendLoading(true)
    await requestCode({})
    setResendLoading(false)
  }

  const handleNumberSubmit = async (e) => {
    e.preventDefault()
    if (!newNumber.trim()) {
      setError("Enter your WhatsApp number")
      return
    }
    setResendLoading(true)
    const ok = await requestCode({ phone: newNumber.trim() })
    setResendLoading(false)
    if (ok) setCode(["", "", "", "", "", ""])
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-full bg-green-100">
            <svg className="h-6 w-6 text-green-600" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.149-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
              <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0012.04 2zm0 18.15h-.01c-1.52 0-3.01-.41-4.31-1.18l-.31-.18-3.2.84.85-3.12-.2-.32a8.17 8.17 0 01-1.26-4.37c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 012.41 5.82c0 4.54-3.7 8.24-8.23 8.24z" />
            </svg>
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Verify Your WhatsApp</h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {editingNumber ? (
              "Enter the number you use for WhatsApp."
            ) : (
              <>
                We've sent a 6-digit code on WhatsApp to
                <br />
                <span className="font-medium text-green-600">{maskedPhone || phoneFromState}</span>
              </>
            )}
          </p>
        </div>

        {error && (
          <div className="rounded-md bg-red-50 p-4">
            <p className="text-sm font-medium text-red-800">{error}</p>
          </div>
        )}
        {success && (
          <div className="rounded-md bg-green-50 p-4">
            <p className="text-sm font-medium text-green-800">{success}</p>
          </div>
        )}

        {editingNumber ? (
          <form className="mt-8 space-y-6" onSubmit={handleNumberSubmit}>
            <div>
              <label htmlFor="wa-number" className="block text-sm font-medium text-gray-700 mb-1">
                WhatsApp number
              </label>
              <PhoneInput
                id="wa-number"
                international
                defaultCountry={currentCountry?.code || "AE"}
                value={newNumber}
                onChange={(value) => setNewNumber(value || "")}
                className="w-full"
                placeholder="Enter WhatsApp number"
              />
              <p className="mt-1 text-xs text-gray-500">Use the number your WhatsApp is registered on.</p>
            </div>
            <button
              type="submit"
              disabled={resendLoading}
              className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
            >
              {resendLoading ? "Sending..." : "Send code"}
            </button>
          </form>
        ) : (
          <form className="mt-8 space-y-6" onSubmit={(e) => e.preventDefault()}>
            <div className="flex justify-center space-x-2">
              {code.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => (inputRefs.current[index] = el)}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  onPaste={handlePaste}
                  className="w-12 h-12 text-center text-2xl font-bold border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition-colors"
                  disabled={loading}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleVerification(code.join(""))}
              disabled={loading || code.some((d) => d === "")}
              className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Verifying..." : "Verify Number"}
            </button>

            <div className="text-center space-y-2">
              <p className="text-sm text-gray-600">
                Didn't get it?{" "}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendLoading || resendCooldown > 0}
                  className="font-medium text-green-600 hover:text-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resendLoading ? "Sending..." : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                </button>
              </p>
              <p className="text-sm text-gray-600">
                <button
                  type="button"
                  onClick={() => {
                    setEditingNumber(true)
                    setNewNumber("")
                    setError("")
                  }}
                  className="font-medium text-green-600 hover:text-green-500"
                >
                  Wrong number? Change it
                </button>
              </p>
            </div>
          </form>
        )}

        <div className="text-center">
          <button type="button" onClick={goOn} className="text-sm text-gray-500 hover:text-gray-700 underline">
            I'll do this later
          </button>
        </div>
      </div>
    </div>
  )
}

export default PhoneVerification
