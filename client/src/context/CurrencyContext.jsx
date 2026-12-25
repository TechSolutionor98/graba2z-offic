"use client"

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react"
import axios from "axios"
import config from "../config/config"
import { resolveUrlLocale } from "../utils/localeRouting"

const CurrencyContext = createContext(null)

const DEFAULT_GCC_COUNTRIES = [
  {
    code: "AE",
    name: "UAE",
    nameAr: "الإمارات",
    currencyCode: "AED",
    currencySymbol: "AED",
    currencySymbolAr: "د.إ",
    effectiveRate: 1.0,
    isDefault: true,
  },
  {
    code: "SA",
    name: "Saudi Arabia",
    nameAr: "السعودية",
    currencyCode: "SAR",
    currencySymbol: "SAR",
    currencySymbolAr: "ر.س",
    effectiveRate: 1.021,
    isDefault: false,
  },
  {
    code: "QA",
    name: "Qatar",
    nameAr: "قطر",
    currencyCode: "QAR",
    currencySymbol: "QAR",
    currencySymbolAr: "ر.ق",
    effectiveRate: 0.991,
    isDefault: false,
  },
  {
    code: "OM",
    name: "Oman",
    nameAr: "عمان",
    currencyCode: "OMR",
    currencySymbol: "OMR",
    currencySymbolAr: "ر.ع",
    effectiveRate: 0.1048,
    isDefault: false,
  },
  {
    code: "BH",
    name: "Bahrain",
    nameAr: "البحرين",
    currencyCode: "BHD",
    currencySymbol: "BHD",
    currencySymbolAr: "د.ب",
    effectiveRate: 0.1026,
    isDefault: false,
  },
  {
    code: "KW",
    name: "Kuwait",
    nameAr: "الكويت",
    currencyCode: "KWD",
    currencySymbol: "KWD",
    currencySymbolAr: "د.ك",
    effectiveRate: 0.0835,
    isDefault: false,
  },
]

const ALL_PRESETS_MAP = new Map([
  ["AE", { nameAr: "الإمارات", currencySymbol: "AED", currencySymbolAr: "د.إ" }],
  ["SA", { nameAr: "السعودية", currencySymbol: "SAR", currencySymbolAr: "ر.س" }],
  ["QA", { nameAr: "قطر", currencySymbol: "QAR", currencySymbolAr: "ر.ق" }],
  ["OM", { nameAr: "عمان", currencySymbol: "OMR", currencySymbolAr: "ر.ع" }],
  ["BH", { nameAr: "البحرين", currencySymbol: "BHD", currencySymbolAr: "د.ب" }],
  ["KW", { nameAr: "الكويت", currencySymbol: "KWD", currencySymbolAr: "د.ك" }],
  ["EG", { nameAr: "مصر", currencySymbol: "EGP", currencySymbolAr: "ج.م" }],
  ["JO", { nameAr: "الأردن", currencySymbol: "JOD", currencySymbolAr: "د.أ" }],
  ["LB", { nameAr: "لبنان", currencySymbol: "LBP", currencySymbolAr: "ل.ل" }],
  ["IQ", { nameAr: "العراق", currencySymbol: "IQD", currencySymbolAr: "د.ع" }],
  ["TR", { nameAr: "تركيا", currencySymbol: "TRY", currencySymbolAr: "₺" }],
  ["GB", { nameAr: "المملكة المتحدة", currencySymbol: "GBP", currencySymbolAr: "£" }],
  ["US", { nameAr: "الولايات المتحدة", currencySymbol: "USD", currencySymbolAr: "$" }],
  ["IN", { nameAr: "الهند", currencySymbol: "INR", currencySymbolAr: "₹" }],
  ["PK", { nameAr: "باكستان", currencySymbol: "PKR", currencySymbolAr: "Rs" }],
])

export const CurrencyProvider = ({ children }) => {
  const [countries, setCountries] = useState(DEFAULT_GCC_COUNTRIES)
  const [selectedCountryCode, setSelectedCountryCode] = useState(() => {
    const urlLocale = resolveUrlLocale(window.location.pathname, window.location.search)
    if (urlLocale && urlLocale.countryCode !== "AE") return urlLocale.countryCode
    return localStorage.getItem("selected-country-code") || "AE"
  })
  const [loading, setLoading] = useState(true)

  // Fetch active countries from public API
  const fetchCountries = useCallback(async () => {
    try {
      setLoading(true)
      const res = await axios.get(`${config.API_URL}/api/countries/public`)
      if (Array.isArray(res.data) && res.data.length > 0) {
        // Only include countries active in backend API
        const activeList = res.data.map((apiC) => {
          const codeUpper = apiC.code?.toUpperCase()
          const preset = ALL_PRESETS_MAP.get(codeUpper) || {}
          return {
            ...preset,
            ...apiC,
          }
        })
        setCountries(activeList)
      }
    } catch (err) {
      console.warn("Failed to fetch active countries, using defaults:", err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCountries()
  }, [fetchCountries])

  // Current active country object
  const currentCountry =
    countries.find((c) => c.code.toUpperCase() === selectedCountryCode.toUpperCase()) ||
    countries.find((c) => c.isDefault) ||
    DEFAULT_GCC_COUNTRIES[0]

  const changeCountry = useCallback((countryCode) => {
    if (!countryCode) return
    const upperCode = String(countryCode).toUpperCase()
    setSelectedCountryCode(upperCode)
    localStorage.setItem("selected-country-code", upperCode)
  }, [])

  // Show the browser's own location prompt on the first storefront visit.
  //
  // The prompt cannot fire on page load: browsers only raise it in response to
  // a user gesture, and a cold call is silently ignored. So this waits for the
  // visitor's first real interaction and then asks -- the native dialog, no
  // custom UI of ours. A dismissal is remembered, so it is asked once.
  // Unsupported locations stay on the default UAE store and AED currency.
  const locationAskedRef = useRef(false)
  // The resolved country is applied here rather than inside the geolocation
  // callback, which closes over the `countries` list from the render that
  // started the prompt -- that list may still be loading, so the country would
  // be looked up in an empty array and silently ignored.
  const [detectedCountry, setDetectedCountry] = useState("")

  useEffect(() => {
    // navigator.geolocation is the Geolocation object, never a function --
    // a typeof check silently disabled every prompt on the site.
    if (!navigator?.geolocation?.getCurrentPosition) return
    // Staff pages (the admin panel) are not a storefront; app.html sets this.
    if (window.__grabatozInternalPage) return
    if (localStorage.getItem("location-country-choice")) return
    // countries/changeCountry change identity as the list loads; without this
    // the listeners would be re-attached and the prompt asked again.
    if (locationAskedRef.current) return

    let cancelled = false

    const ask = () => {
      if (cancelled || locationAskedRef.current) return
      locationAskedRef.current = true

      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          try {
            const res = await axios.get("/api/geo", {
              params: { lat: coords.latitude, lon: coords.longitude },
              timeout: 8000,
            })
            const code = String(res.data?.countryCode || "").toUpperCase()
            if (!code) return
            localStorage.setItem("location-country-choice", code)
            if (cancelled) return
            setDetectedCountry(code)
          } catch {
            // Location remains optional; the current country stays selected.
          }
        },
        () => {
          // Blocked, dismissed or timed out: remember it and stop asking.
          localStorage.setItem("location-country-choice", "denied")
        },
        { timeout: 10000, maximumAge: 24 * 60 * 60 * 1000 },
      )
    }

    // pointerdown / keydown / touchstart all count as user activation; scroll
    // does not, so it is deliberately left out.
    const events = ["pointerdown", "keydown", "touchstart"]
    const takeDown = () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, onGesture)
      })
    }
    const onGesture = () => {
      takeDown()
      ask()
    }

    events.forEach((eventName) => {
      window.addEventListener(eventName, onGesture, { once: true, passive: true })
    })

    return () => {
      cancelled = true
      takeDown()
    }
  }, [countries, changeCountry])

  // Apply the detected country once the list it is checked against has loaded.
  useEffect(() => {
    if (!detectedCountry) return
    const supported = countries.some(
      (country) => country.code?.toUpperCase() === detectedCountry,
    )
    if (!supported) return
    changeCountry(detectedCountry)
    setDetectedCountry("")
  }, [detectedCountry, countries, changeCountry])

  // Detect the browser location from a user gesture as a fallback. Unsupported
  // locations stay on the default UAE store and AED currency.
  const requestBrowserLocation = useCallback(() => {
    if (!navigator?.geolocation?.getCurrentPosition) return Promise.reject(new Error("unsupported"))
    localStorage.setItem("location-country-choice", "pending")

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve(coords),
        (error) => {
          localStorage.removeItem("location-country-choice")
          reject(error)
        },
        { timeout: 10000, maximumAge: 24 * 60 * 60 * 1000 },
      )
    })
  }, [])


  /**
   * Format price based on current country's currency and exchange rate.
   * @param {number|string} amountInAED Base price in AED
   * @param {boolean} isArabic Whether to format in Arabic symbol
   */
  const formatPrice = useCallback(
    (amountInAED, isArabic = false) => {
      const num = Number(amountInAED)
      if (isNaN(num) || num === null || num === undefined) return ""

      const rate = currentCountry?.effectiveRate > 0 ? currentCountry.effectiveRate : 1.0
      const converted = num * rate
      const formattedNum = new Intl.NumberFormat(isArabic ? "ar-AE" : "en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(converted)

      const symbol = isArabic
        ? currentCountry?.currencySymbolAr || currentCountry?.currencyCode || "د.إ"
        : currentCountry?.currencySymbol || currentCountry?.currencyCode || "AED"

      return isArabic ? `${formattedNum} ${symbol}` : `${symbol} ${formattedNum}`
    },
    [currentCountry],
  )

  const value = {
    countries,
    currentCountry,
    selectedCountryCode,
    changeCountry,
    formatPrice,
    loading,
    refreshCountries: fetchCountries,
    requestBrowserLocation,
  }

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export const useCurrency = () => {
  const context = useContext(CurrencyContext)
  if (!context) {
    throw new Error("useCurrency must be used within a CurrencyProvider")
  }
  return context
}

export default CurrencyContext
