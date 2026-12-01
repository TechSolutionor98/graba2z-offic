"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { useAuth } from "../context/AuthContext"
import { useCurrency } from "../context/CurrencyContext"

const EMPTY_CODE = ["", "", "", "", "", ""]

/**
 * The shared half of proving a WhatsApp number: asking for a code, typing it
 * in, and sending it back.
 *
 * Two places need this -- the account settings card and the gate on checkout --
 * and they frame it very differently, so only the behaviour is shared here and
 * each one draws its own screen.
 *
 * The rules themselves (one code a minute, five a day, five wrong guesses)
 * belong to the server and are deliberately NOT restated here. The cooldown
 * below is only what the server told us to show; it is not what enforces it.
 *
 * @param onVerified  called once the server accepts a code, with the number used
 * @returns requestCode resolves to { ok, status }; submitCode to a boolean
 */
export default function usePhoneVerification({ onVerified } = {}) {
  const { sendPhoneCode, verifyPhone } = useAuth()
  const { currentCountry } = useCurrency()

  const [code, setCode] = useState(EMPTY_CODE)
  const [maskedPhone, setMaskedPhone] = useState("")
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [codeSent, setCodeSent] = useState(false)

  const inputRefs = useRef([])
  // The number the outstanding code was sent to, so "Resend" repeats the same
  // claim rather than falling back to whatever is on the account.
  const sentToRef = useRef("")

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const requestCode = useCallback(
    async (phoneToUse) => {
      const target = String(phoneToUse ?? sentToRef.current ?? "").trim()
      setSending(true)
      setError("")
      setNotice("")
      try {
        const data = await sendPhoneCode({
          phone: target || undefined,
          country: String(currentCountry?.code || "AE").toLowerCase(),
        })
        sentToRef.current = target
        setMaskedPhone(data.phone || "")
        setCooldown(data.cooldownSeconds || 60)
        setCode(EMPTY_CODE)
        setCodeSent(true)
        // The gateway releases one message a minute. When a code is queued
        // behind that, "sent" would have the customer staring at a quiet phone,
        // so the server's own wording is preferred over anything invented here.
        setNotice(data.message || "Code sent on WhatsApp")
        return { ok: true }
      } catch (err) {
        setError(err.message || "Couldn't send the code. Please try again.")
        if (err.status === 429) setCooldown(60)
        // The status is handed back, not just shown. A caller that is gating
        // something on this -- checkout is -- has to be able to tell "wrong
        // number" from "the gateway is not configured on this server".
        return { ok: false, status: err.status }
      } finally {
        setSending(false)
      }
    },
    [sendPhoneCode, currentCountry],
  )

  const submitCode = useCallback(
    async (value) => {
      if (String(value).length !== 6 || verifying) return false
      setVerifying(true)
      setError("")
      try {
        await verifyPhone(value)
        setNotice("")
        onVerified?.(sentToRef.current)
        return true
      } catch (err) {
        setError(err.message || "Verification failed. Please try again.")
        setCode(EMPTY_CODE)
        inputRefs.current[0]?.focus()
        return false
      } finally {
        setVerifying(false)
      }
    },
    [verifyPhone, verifying, onVerified],
  )

  // Typing a digit moves on, and the sixth one submits without a button press:
  // by then there is nothing left to decide.
  const handleDigit = useCallback(
    (index, value) => {
      if (!/^\d*$/.test(value)) return
      setError("")
      setCode((prev) => {
        const next = [...prev]
        next[index] = value
        if (value && index < 5) inputRefs.current[index + 1]?.focus()
        if (next.every((d) => d !== "")) submitCode(next.join(""))
        return next
      })
    },
    [submitCode],
  )

  const handleKeyDown = useCallback(
    (index, e) => {
      if (e.key === "Backspace" && !code[index] && index > 0) inputRefs.current[index - 1]?.focus()
    },
    [code],
  )

  // People paste the whole code straight out of WhatsApp rather than retyping it.
  const handlePaste = useCallback(
    (e) => {
      e.preventDefault()
      const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6)
      if (!digits) return
      const next = [...EMPTY_CODE]
      digits.split("").forEach((d, i) => (next[i] = d))
      setCode(next)
      inputRefs.current[Math.min(digits.length, 5)]?.focus()
      if (digits.length === 6) submitCode(digits)
    },
    [submitCode],
  )

  const reset = useCallback(() => {
    setCode(EMPTY_CODE)
    setCodeSent(false)
    setError("")
    setNotice("")
    setMaskedPhone("")
    sentToRef.current = ""
  }, [])

  return {
    code,
    maskedPhone,
    sending,
    verifying,
    cooldown,
    error,
    notice,
    codeSent,
    inputRefs,
    requestCode,
    submitCode,
    handleDigit,
    handleKeyDown,
    handlePaste,
    setError,
    setNotice,
    reset,
    isComplete: code.every((d) => d !== ""),
  }
}
