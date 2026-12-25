"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import axios from "axios"
import { MapPin, Navigation } from "lucide-react"
import { useCurrency } from "../context/CurrencyContext"

const STORAGE_KEY = "location-country-choice"

export default function LocationDetectionModal() {
  const { countries, changeCountry } = useCurrency()
  const [visible, setVisible] = useState(false)
  const [status, setStatus] = useState("idle")
  const [message, setMessage] = useState("")
  const visibleRef = useRef(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    if (localStorage.getItem(STORAGE_KEY)) return
    if (!navigator.geolocation) return
    visibleRef.current = true
      navigator.permissions
        ?.query({ name: "geolocation" })
        .then((permission) => {
          if (permission.state !== "denied") visibleRef.current = true
        })
        .catch(() => {
          visibleRef.current = true
        })
  }, [])

  useEffect(() => {
    if (visibleRef.current) setVisible(true)
  }, [countries])

  const dismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, localStorage.getItem("selected-country-code") || "AE")
    setVisible(false)
  }, [])

  const detectCountry = useCallback(() => {
    if (!navigator.geolocation) {
      setMessage("Location is not available on this browser.")
      return
    }

    setStatus("detecting")
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { data } = await axios.get("/api/geo", {
            params: { lat: coords.latitude, lon: coords.longitude },
            timeout: 8000,
          })
          const code = String(data?.countryCode || "").toUpperCase()
          const country = countries.find((item) => item.code?.toUpperCase() === code)
          localStorage.setItem(STORAGE_KEY, code || "AE")
          if (country) {
            changeCountry(country.code)
            setVisible(false)
            return
          }
          // Outside the active storefront list: keep UAE and remember the answer.
          localStorage.setItem(STORAGE_KEY, "AE")
          setMessage("We do not deliver to your country yet. Showing the UAE store.")
          setStatus("unsupported")
        } catch {
          setStatus("error")
          setMessage("Could not detect your country. You can choose it manually.")
        }
      },
      () => {
        setStatus("denied")
        setMessage("Location permission was blocked. You can choose your country manually.")
      },
      { timeout: 10000, maximumAge: 24 * 60 * 60 * 1000 },
    )
  }, [countries, changeCountry])

  if (!visible) return null

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-detection-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-lime-100">
          <MapPin className="h-8 w-8 text-lime-700" />
        </div>
        <h2 id="location-detection-title" className="text-xl font-extrabold text-gray-900">
          Allow location?
        </h2>
        <p className="mt-2 text-sm leading-6 text-gray-600">
          Grabatoz uses your location to show the correct country and currency. If your country is
          not supported, we will show the UAE store.
        </p>

        {status === "detecting" && (
          <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
            Detecting your location...
          </p>
        )}
        {(status === "unsupported" || status === "error" || status === "denied") && (
          <p
            className={`mt-4 rounded-lg px-3 py-2 text-sm ${
              status === "unsupported" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"
            }`}
            role="status"
          >
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={detectCountry}
          disabled={status === "detecting"}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-lime-600 px-4 py-3 font-bold text-white transition hover:bg-lime-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <Navigation className="h-4 w-4" />
          {status === "detecting" ? "Detecting..." : "Allow location"}
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="mt-3 w-full rounded-xl border border-gray-200 px-4 py-3 font-semibold text-gray-700 transition hover:bg-gray-50"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
