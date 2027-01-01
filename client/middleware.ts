// Server-side redirects at the edge, before the React shell is served.
//
// The admin-managed redirects used to be applied by RedirectHandler after
// React booted: the browser got a 200, ran the bundle, asked the API whether
// this path should redirect, and only then moved. A crawler never ran that
// JavaScript, so every managed redirect was invisible to it -- no 301, no
// link-equity transfer, and a slow extra round trip for people.
//
// This middleware answers before any HTML is served. Two sources feed it:
//   1. The static map below -- the SEO expert's category consolidation list.
//      Checked first because it is free: no fetch, no cache, just a lookup.
//   2. Active rows in the Redirect collection, fetched from the API's public
//      endpoint and held for 5 minutes. Admin-added redirects go live without
//      a deploy, exactly as before, but now as real 301/302 responses.
//
// A rule that points at another redirected path is followed once, at most,
// so a chain A -> B -> C answers 301 to C instead of bouncing the browser.
// The API's RedirectHandler already has a sessionStorage guard for loops it
// created; this file cannot see that, so it simply refuses to chain twice.

const STATIC_REDIRECTS = {
  // --- accessories -> accessories (both locales + bare) ---
  "/ae-ar/product-category/accessories-components": "/ae-ar/product-category/accessories",
  "/ae-ar/product-category/accessories/camera-cables": "/ae-ar/product-category/accessories",
  "/ae-ar/product-category/accessories/extender": "/ae-ar/product-category/accessories",
  "/ae-ar/product-category/accessories/hard-drives": "/ae-ar/product-category/accessories",
  "/ae-ar/product-category/accessories/mobile-accessories/car-chargers": "/ae-ar/product-category/accessories",
  "/ae-ar/product-category/accessories/power-adapters": "/ae-ar/product-category/accessories",
  "/ae-en/product-category/accessories-components": "/ae-en/product-category/accessories",
  "/ae-en/product-category/accessories/camera-cables": "/ae-en/product-category/accessories",
  "/ae-en/product-category/accessories/extender": "/ae-en/product-category/accessories",
  "/ae-en/product-category/accessories/hard-drives": "/ae-en/product-category/accessories",
  "/ae-en/product-category/accessories/mobile-accessories/car-chargers": "/ae-en/product-category/accessories",
  "/ae-en/product-category/accessories/power-adapters": "/ae-en/product-category/accessories",
  "/product-category/accessories-components": "/product-category/accessories",
  "/product-category/accessories/camera-cables": "/product-category/accessories",
  "/product-category/accessories/extender": "/product-category/accessories",
  "/product-category/accessories/hard-drives": "/product-category/accessories",
  "/product-category/accessories/mobile-accessories/car-chargers": "/product-category/accessories",
  "/product-category/accessories/power-adapters": "/product-category/accessories",

  // --- computers -> computers ---
  "/ae-ar/product-category/computers/all-in-one-copiers-printcopyscanfax": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/all-in-one/apple-imac": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/barcode-scanners-optional": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/book-scanners": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/color-copiers": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/document-scanners": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/enterprise-nas-cloud-ready-storage": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/flatbed-scanners": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/laptop/apple-laptops": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/laser-copiers": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/nas-enclosures": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/networking": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/photo-scanners": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/portable-mobile-scanners": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/print-copy-scan/printer/inkjet-printers": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/print-copy-scan/printer/laser-printers": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/computers/print-copy-scan/printer/multi-function-printers": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/desktop": "/ae-ar/product-category/computers",
  "/ae-ar/product-category/laptops": "/ae-ar/product-category/computers",
  "/ae-en/product-category/computers/all-in-one-copiers-printcopyscanfax": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/all-in-one/apple-imac": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/barcode-scanners-optional": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/book-scanners": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/color-copiers": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/document-scanners": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/enterprise-nas-cloud-ready-storage": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/flatbed-scanners": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/laptop/apple-laptops": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/laser-copiers": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/nas-enclosures": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/networking": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/photo-scanners": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/portable-mobile-scanners": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/print-copy-scan/printer/inkjet-printers": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/print-copy-scan/printer/laser-printers": "/ae-en/product-category/computers",
  "/ae-en/product-category/computers/print-copy-scan/printer/multi-function-printers": "/ae-en/product-category/computers",
  "/ae-en/product-category/desktop": "/ae-en/product-category/computers",
  "/ae-en/product-category/laptops": "/ae-en/product-category/computers",
  "/product-category/computers/all-in-one-copiers-printcopyscanfax": "/product-category/computers",
  "/product-category/computers/all-in-one/apple-imac": "/product-category/computers",
  "/product-category/computers/barcode-scanners-optional": "/product-category/computers",
  "/product-category/computers/book-scanners": "/product-category/computers",
  "/product-category/computers/color-copiers": "/product-category/computers",
  "/product-category/computers/document-scanners": "/product-category/computers",
  "/product-category/computers/enterprise-nas-cloud-ready-storage": "/product-category/computers",
  "/product-category/computers/flatbed-scanners": "/product-category/computers",
  "/product-category/computers/laptop/apple-laptops": "/product-category/computers",
  "/product-category/computers/laser-copiers": "/product-category/computers",
  "/product-category/computers/nas-enclosures": "/product-category/computers",
  "/product-category/computers/networking": "/product-category/computers",
  "/product-category/computers/photo-scanners": "/product-category/computers",
  "/product-category/computers/portable-mobile-scanners": "/product-category/computers",
  "/product-category/computers/print-copy-scan/printer/inkjet-printers": "/product-category/computers",
  "/product-category/computers/print-copy-scan/printer/laser-printers": "/product-category/computers",
  "/product-category/computers/print-copy-scan/printer/multi-function-printers": "/product-category/computers",
  "/product-category/desktop": "/product-category/computers",
  "/product-category/laptops": "/product-category/computers",



  // --- keyboards/combo-keyboard-mouse subtree -> keyboards ---
  "/ae-ar/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse": "/ae-ar/product-category/accessories/computer-accessories/keyboards",
  "/ae-ar/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wired": "/ae-ar/product-category/accessories/computer-accessories/keyboards",
  "/ae-ar/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wireless": "/ae-ar/product-category/accessories/computer-accessories/keyboards",
  "/ae-en/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse": "/ae-en/product-category/accessories/computer-accessories/keyboards",
  "/ae-en/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wired": "/ae-en/product-category/accessories/computer-accessories/keyboards",
  "/ae-en/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wireless": "/ae-en/product-category/accessories/computer-accessories/keyboards",
  "/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse": "/product-category/accessories/computer-accessories/keyboards",
  "/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wired": "/product-category/accessories/computer-accessories/keyboards",
  "/product-category/accessories/computer-accessories/keyboards/combo-keyboard-mouse/combo-keyboard-mouse-wireless": "/product-category/accessories/computer-accessories/keyboards",
  // --- flattened electronics-home slugs -> parent ---
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-dry-irons": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-garment-fabric-steamers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-steam-irons": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-gravity-countertop-purifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-hot-cold-water-dispensers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-uv-ro-water-purifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-electric-toothbrushes": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-oral-irrigators": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-water-flossers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-shavers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-trimmers": "/ae-ar/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-dry-irons": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-garment-fabric-steamers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-steam-irons": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-gravity-countertop-purifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-hot-cold-water-dispensers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-uv-ro-water-purifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-electric-toothbrushes": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-oral-irrigators": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-water-flossers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-shavers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-trimmers": "/ae-en/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-dry-irons": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-garment-fabric-steamers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-irons-garment-steamers-steam-irons": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-gravity-countertop-purifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-hot-cold-water-dispensers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-home-appliances-water-dispensers-purifiers-uv-ro-water-purifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-electric-toothbrushes": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-oral-irrigators": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-personal-care-oral-care-appliances-water-flossers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-shavers": "/product-category/electronics-home",
  "/product-category/electronics-home/electronics-&-home-personal-care-shavers-trimmers-trimmers": "/product-category/electronics-home",
  // --- electronics-home -> electronics-home ---
  "/ae-ar/product-category/electronics-home/air-purifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/blenders-juicers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/coffee-makers-kettles": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/cool-warm-mist-humidifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/dehumidifiers-for-home-office": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/dishwashers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/dry-irons": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/electric-toothbrushes": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/garment-fabric-steamers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/gravity-countertop-purifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/hair-dryers-straighteners": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/hair-straighteners-curling-irons": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/hair-styling-combos": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/home-appliances/kitchen-appliances": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/hot-cold-water-dispensers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/mens-electric-shavers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/oral-irrigators": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/shavers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/steam-irons": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/steam-mops-floor-cleaners": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/trimmers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/ultrasonic-humidifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/uv-ro-water-purifiers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/vacuum-cleaners": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/water-flossers": "/ae-ar/product-category/electronics-home",
  "/ae-ar/product-category/electronics-home/womens-grooming-kits": "/ae-ar/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/air-purifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/blenders-juicers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/coffee-makers-kettles": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/cool-warm-mist-humidifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/dehumidifiers-for-home-office": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/dishwashers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/dry-irons": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/electric-toothbrushes": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/garment-fabric-steamers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/gravity-countertop-purifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/hair-dryers-straighteners": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/hair-straighteners-curling-irons": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/hair-styling-combos": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/home-appliances/kitchen-appliances": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/hot-cold-water-dispensers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/mens-electric-shavers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/oral-irrigators": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/shavers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/steam-irons": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/steam-mops-floor-cleaners": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/trimmers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/ultrasonic-humidifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/uv-ro-water-purifiers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/vacuum-cleaners": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/water-flossers": "/ae-en/product-category/electronics-home",
  "/ae-en/product-category/electronics-home/womens-grooming-kits": "/ae-en/product-category/electronics-home",
  "/product-category/electronics-home/air-purifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/blenders-juicers": "/product-category/electronics-home",
  "/product-category/electronics-home/coffee-makers-kettles": "/product-category/electronics-home",
  "/product-category/electronics-home/cool-warm-mist-humidifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/dehumidifiers-for-home-office": "/product-category/electronics-home",
  "/product-category/electronics-home/dishwashers": "/product-category/electronics-home",
  "/product-category/electronics-home/dry-irons": "/product-category/electronics-home",
  "/product-category/electronics-home/electric-toothbrushes": "/product-category/electronics-home",
  "/product-category/electronics-home/garment-fabric-steamers": "/product-category/electronics-home",
  "/product-category/electronics-home/gravity-countertop-purifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/hair-dryers-straighteners": "/product-category/electronics-home",
  "/product-category/electronics-home/hair-straighteners-curling-irons": "/product-category/electronics-home",
  "/product-category/electronics-home/hair-styling-combos": "/product-category/electronics-home",
  "/product-category/electronics-home/home-appliances/kitchen-appliances": "/product-category/electronics-home",
  "/product-category/electronics-home/hot-cold-water-dispensers": "/product-category/electronics-home",
  "/product-category/electronics-home/mens-electric-shavers": "/product-category/electronics-home",
  "/product-category/electronics-home/oral-irrigators": "/product-category/electronics-home",
  "/product-category/electronics-home/shavers": "/product-category/electronics-home",
  "/product-category/electronics-home/steam-irons": "/product-category/electronics-home",
  "/product-category/electronics-home/steam-mops-floor-cleaners": "/product-category/electronics-home",
  "/product-category/electronics-home/trimmers": "/product-category/electronics-home",
  "/product-category/electronics-home/ultrasonic-humidifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/uv-ro-water-purifiers": "/product-category/electronics-home",
  "/product-category/electronics-home/vacuum-cleaners": "/product-category/electronics-home",
  "/product-category/electronics-home/water-flossers": "/product-category/electronics-home",
  "/product-category/electronics-home/womens-grooming-kits": "/product-category/electronics-home",

  // --- mobiles-tablets -> mobiles-tablets ---
  "/ae-ar/product-category/mobiles-tablets/fitness-bands": "/ae-ar/product-category/mobiles-tablets",
  "/ae-ar/product-category/mobiles-tablets/smart-glasses-arvr": "/ae-ar/product-category/mobiles-tablets",
  "/ae-ar/product-category/mobiles-tablets/smart-watches": "/ae-ar/product-category/mobiles-tablets",
  "/ae-en/product-category/mobiles-tablets/fitness-bands": "/ae-en/product-category/mobiles-tablets",
  "/ae-en/product-category/mobiles-tablets/smart-glasses-arvr": "/ae-en/product-category/mobiles-tablets",
  "/ae-en/product-category/mobiles-tablets/smart-watches": "/ae-en/product-category/mobiles-tablets",
  "/product-category/mobiles-tablets/fitness-bands": "/product-category/mobiles-tablets",
  "/product-category/mobiles-tablets/smart-glasses-arvr": "/product-category/mobiles-tablets",
  "/product-category/mobiles-tablets/smart-watches": "/product-category/mobiles-tablets",

  // --- security-surveillance -> security-surveillance ---
  "/ae-ar/product-category/security-surveillance/4-8-16-channel-dvrs": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/alarm-systems": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/alarm-systems/home-office-security-alarms": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/alarm-systems/sirens-bell-alarms": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/alarm-systems/wireless-wired-systems": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/motion-detection-enabled": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/motion-sensors": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/motion-sensors/infrared-pir-motion-sensors": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/motion-sensors/outdoor-indoor-motion-sensors": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/motion-sensors/smart-motion-sensors-wi-fi-app-controlled": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/smart-app-controlled-doorbells": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/smart-security-systems": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/smart-security-systems/biometric-fingerprint-locks": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/smart-security-systems/bluetooth-wi-fi-enabled-smart-locks": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/smart-security-systems/keypad-pin-locks": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/standalone-hybrid-dvrs": "/ae-ar/product-category/security-surveillance",
  "/ae-ar/product-category/security-surveillance/wi-fi-video-doorbells": "/ae-ar/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/4-8-16-channel-dvrs": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/alarm-systems": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/alarm-systems/home-office-security-alarms": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/alarm-systems/sirens-bell-alarms": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/alarm-systems/wireless-wired-systems": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/motion-detection-enabled": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/motion-sensors": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/motion-sensors/infrared-pir-motion-sensors": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/motion-sensors/outdoor-indoor-motion-sensors": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/motion-sensors/smart-motion-sensors-wi-fi-app-controlled": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/smart-app-controlled-doorbells": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/smart-security-systems": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/smart-security-systems/biometric-fingerprint-locks": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/smart-security-systems/bluetooth-wi-fi-enabled-smart-locks": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/smart-security-systems/keypad-pin-locks": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/standalone-hybrid-dvrs": "/ae-en/product-category/security-surveillance",
  "/ae-en/product-category/security-surveillance/wi-fi-video-doorbells": "/ae-en/product-category/security-surveillance",
  "/product-category/security-surveillance/4-8-16-channel-dvrs": "/product-category/security-surveillance",
  "/product-category/security-surveillance/alarm-systems": "/product-category/security-surveillance",
  "/product-category/security-surveillance/alarm-systems/home-office-security-alarms": "/product-category/security-surveillance",
  "/product-category/security-surveillance/alarm-systems/sirens-bell-alarms": "/product-category/security-surveillance",
  "/product-category/security-surveillance/alarm-systems/wireless-wired-systems": "/product-category/security-surveillance",
  "/product-category/security-surveillance/motion-detection-enabled": "/product-category/security-surveillance",
  "/product-category/security-surveillance/motion-sensors": "/product-category/security-surveillance",
  "/product-category/security-surveillance/motion-sensors/infrared-pir-motion-sensors": "/product-category/security-surveillance",
  "/product-category/security-surveillance/motion-sensors/outdoor-indoor-motion-sensors": "/product-category/security-surveillance",
  "/product-category/security-surveillance/motion-sensors/smart-motion-sensors-wi-fi-app-controlled": "/product-category/security-surveillance",
  "/product-category/security-surveillance/smart-app-controlled-doorbells": "/product-category/security-surveillance",
  "/product-category/security-surveillance/smart-security-systems": "/product-category/security-surveillance",
  "/product-category/security-surveillance/smart-security-systems/biometric-fingerprint-locks": "/product-category/security-surveillance",
  "/product-category/security-surveillance/smart-security-systems/bluetooth-wi-fi-enabled-smart-locks": "/product-category/security-surveillance",
  "/product-category/security-surveillance/smart-security-systems/keypad-pin-locks": "/product-category/security-surveillance",
  "/product-category/security-surveillance/standalone-hybrid-dvrs": "/product-category/security-surveillance",
  "/product-category/security-surveillance/wi-fi-video-doorbells": "/product-category/security-surveillance",

  // --- gaming + misc ---
  "/ae-ar/product-category/gaming": "/ae-ar/product-category/accessories",
  "/ae-en/product-category/gaming": "/ae-en/product-category/accessories",
  "/product-category/gaming": "/product-category/accessories",

  // --- Legacy URLs that used to be handled by React <Navigate> components
  // (BlogRoute, StorefrontAlias) or by vercel.json. Moved here so every
  // SEO-relevant redirect answers with one 301 at the edge, before HTML --
  // vercel.json cannot chain and React Navigate cannot send a status.
  "/blogs/car-accessories-uae-interior-electronics-upgrades": "/blogs",
  "/blogs/gaming-laptops-16gb-ram-in-uae-best-performance-at-grabatoz":
    "/blogs/best-gaming-laptops-in-2500-to-5000-aed",
  "/blogs/personal-laptops-in-uae-best-laptops-for-everyday-use": "/blogs/consumer-electronics/laptops",
  "/product/lenovo-loq-15irx10-24gb-512gb-rtx5060":
    "/ae-en/product/lenovo-loq-15irx10-luna-grey-intel-i7-13700hx-rtx-5060-laptop",
  "/hi-fi-home-audio": "/ae-en/product-category/electronics-home/speakers",
}

// Locale-prefixed legacy URLs. /ae-en/blogs/<old-slug> has to land on the
// clean /blogs/<new-slug>, not on /ae-en/blogs/<old-slug>, because blog posts
// are country- and language-neutral by design. Same for the one-off product
// and category aliases. These are checked after the exact static map and
// before the database rules, because they are free lookups too.
const STATIC_LOCALE_REDIRECTS = [
  { prefix: "/ae-en/blogs", rewrites: true },
  { prefix: "/ae-ar/blogs", rewrites: true },
  { prefix: "/ae-en/product/lenovo-loq-15irx10-24gb-512gb-rtx5060", to: "/ae-en/product/lenovo-loq-15irx10-luna-grey-intel-i7-13700hx-rtx-5060-laptop" },
  { prefix: "/ae-ar/product/lenovo-loq-15irx10-24gb-512gb-rtx5060", to: "/ae-ar/product/lenovo-loq-15irx10-luna-grey-intel-i7-13700hx-rtx-5060-laptop" },
  { prefix: "/ae-en/hi-fi-home-audio", to: "/ae-en/product-category/electronics-home/speakers" },
  { prefix: "/ae-ar/hi-fi-home-audio", to: "/ae-ar/product-category/electronics-home/speakers" },
]

// The legacy blog slugs and where each one lives now. Shared by the bare and
// locale-prefixed paths above.
const LEGACY_BLOG_TARGETS = {
  "car-accessories-uae-interior-electronics-upgrades": "/blogs",
  "gaming-laptops-16gb-ram-in-uae-best-performance-at-grabatoz": "/blogs/best-gaming-laptops-in-2500-to-5000-aed",
  "personal-laptops-in-uae-best-laptops-for-everyday-use": "/blogs/consumer-electronics/laptops",
}

// Locale-prefixed shop/category URLs still carry their locale to the storefront
// (the app reads it from the path), so only the legacy slugs above need
// rewriting -- not every /ae-en/... URL.

// How long the admin-managed list stays in the edge cache. A new redirect in
// the admin panel goes live within this window, no deploy needed.
const DB_CACHE_MS = 5 * 60 * 1000

// One cached fetch per cold start; concurrent requests share the same promise.
let dbRedirects = null
let dbRedirectsAt = 0
let dbRedirectsPromise = null

const apiBase =
  process.env.VITE_API_URL ||
  process.env.API_URL ||
  "https://api.grabatoz.ae"

async function fetchDbRedirects() {
  const res = await fetch(`${apiBase}/api/redirects/public`, {
    headers: { accept: "application/json" },
  })
  if (!res.ok) throw new Error(`redirects/public responded ${res.status}`)
  const rows = await res.json()
  const map = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !row.from || !row.to) continue
    const from = String(row.from)
    const to = String(row.to)
    if (from === to) continue
    map.set(from, { to, type: row.type === "302" ? "302" : "301" })
  }
  return map
}

function getDbRedirects(request) {
  const now = Date.now()
  if (dbRedirects && now - dbRedirectsAt < DB_CACHE_MS) return Promise.resolve(dbRedirects)
  if (!dbRedirectsPromise) {
    dbRedirectsPromise = fetchDbRedirects()
      .then((map) => {
        dbRedirects = map
        dbRedirectsAt = Date.now()
        dbRedirectsPromise = null
        return map
      })
      .catch(() => {
        // The API being down must not take the storefront down with it.
        // Serve the stale list if we have one, else an empty map; the next
        // request tries again.
        dbRedirectsPromise = null
        if (!dbRedirects) dbRedirects = new Map()
        dbRedirectsAt = Date.now() - DB_CACHE_MS + 30 * 1000 // retry in 30s
        return dbRedirects
      })
  }
  return dbRedirectsPromise
}

function normalizePath(pathname) {
  let p = pathname || "/"
  try {
    p = decodeURIComponent(p)
  } catch (_) {
    // malformed escape: use the raw value
  }
  if (!p.startsWith("/")) p = "/" + p
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1)
  return p.toLowerCase()
}

function resolveTarget(from, map, depth) {
  // Follow one hop so a redirect onto another redirected path lands on the
  // final URL instead of handing the browser a second hop. Depth 1 is the
  // hard stop: a loop in the admin data degrades to the first target rather
  // than an infinite redirect.
  const entry = map.get(from)
  if (!entry) return { to: from, type: "301" }
  if (depth <= 0) return entry
  const next = map.get(entry.to)
  if (!next) return entry
  return resolveTarget(entry.to, map, depth - 1)
}

async function middleware(request) {
  // The head injection below fetches /app.html from this same deployment. That
  // request must fall through untouched or the middleware would call itself
  // forever. Marked with a header the browser never sends.
  if (request.headers.get("x-seo-shell")) return undefined

  // Parse from the standard Request URL. request.nextUrl only exists inside
  // Next.js; this is a Vite app, so the middleware must not depend on it.
  const requestUrl = new URL(request.url)
  const pathname = requestUrl.pathname
  const search = requestUrl.search
  const normalized = normalizePath(pathname)

  // 0) Legacy locale param. Older Vercel rules appended ?__locale=<xx-en> and
  //    the app stripped it in JavaScript after React booted. A crawler that
  //    read the raw HTML never saw the clean URL, so the param stayed in the
  //    indexed address. Drop it at the edge instead: the app still reads the
  //    locale from the path prefix and from localStorage, and any other query
  //    parameters are preserved.
  if (requestUrl.searchParams.has("__locale")) {
    const clean = new URL(request.url)
    clean.searchParams.delete("__locale")
    if (!clean.search) clean.search = ""
    return Response.redirect(clean.toString(), 301)
  }

  const redirectTo = (targetPath, status = 301) => {
    const url = new URL(request.url)
    url.pathname = targetPath
    url.search = search
    return Response.redirect(url.toString(), status)
  }

  // 1) Static map: exact hit wins. These are hand-reviewed SEO URLs, so no
  //    fuzzy matching, no prefix guessing.
  const staticTo = STATIC_REDIRECTS[normalized]
  if (staticTo) {
    return redirectTo(staticTo, 301)
  }

  // 1b) Locale-prefixed legacy slugs. A blog slug is locale-neutral, so the
  //     locale prefix is stripped and the slug is mapped to its new home.
  //     Only a path *under* the prefix redirects: /ae-en/blogs itself is a
  //     live page and must load.
  for (const rule of STATIC_LOCALE_REDIRECTS) {
    if (rule.to) {
      if (normalized !== rule.prefix) continue
    } else if (!normalized.startsWith(rule.prefix + "/")) {
      continue
    }
    if (rule.to) {
      return redirectTo(rule.to, 301)
    }
    // Blog rewrite: /ae-en/blogs/<slug> -> /blogs/<slug> (or the legacy target)
    const slug = normalized.slice(rule.prefix.length).replace(/^\/+|\/+$/g, "")
    const target = LEGACY_BLOG_TARGETS[slug] || `/blogs/${slug}`
    return redirectTo(target, 301)
  }

  // 2) Admin-managed redirects. Skip the API's own routes, uploaded files and
  //    Vercel functions -- none of them are redirect sources, and fetching the
  //    list for every asset request would be waste.
  if (
    normalized.startsWith("/api/") ||
    normalized.startsWith("/uploads/") ||
    normalized.startsWith("/_next/") ||
    normalized.startsWith("/admin") ||
    normalized.startsWith("/grabiansadmin") ||
    normalized.startsWith("/superadmin") ||
    normalized.startsWith("/grabianssuperadmin") ||
    normalized === "/health"
  ) {
    return undefined
  }

  const map = await getDbRedirects(request)
  const hit = map.get(normalized)
  if (hit) {
    const final = resolveTarget(normalized, map, 1)
    const status = final.type === "302" ? 302 : 301
    return redirectTo(final.to, status)
  }

  return await injectSeoHead(request, normalized)
}

// ---------------------------------------------------------------------------
// Head injection for crawlers that do not run JavaScript
//
// app.html ships no <link rel="canonical"> and no hreflang. Both are written by
// react-helmet-async, which only runs after React boots -- so a crawler reading
// the raw HTML sees neither. That is the same defect the legacy ?__locale param
// had: the address bar looked right only because JavaScript had already
// rewritten it.
//
// The shell is fetched once, cached for the life of the isolate, and the tags
// are spliced in before </head>. React still boots and replaces the canonical
// with its own (the marker data-rh="true" tells Helmet to swap, not duplicate);
// the hreflang alternates stay, since Helmet does not manage them.
// ---------------------------------------------------------------------------

const SEO_SITE = "https://www.grabatoz.ae"

// Pages served at one address for every country and language.
const SHARED_PAGES = new Set([
  "/about",
  "/contact",
  "/refund-return",
  "/cookies-policy",
  "/terms-conditions",
  "/privacy-policy",
  "/privacy-policy-arabic",
  "/disclaimer-policy",
  "/track-order",
  "/voucher-terms",
  "/delivery-terms",
  "/referral-program-terms",
  "/grabian-points-terms",
])

const escapeAttr = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

// Which address this path should be indexed under.
const canonicalPathFor = (pathname) => {
  let p = pathname || "/"
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1)
  if (p === "/") return "/ae-en"

  const match = p.match(/^\/([a-z]{2})-(en|ar)(\/.*)?$/i)
  const lang = match ? match[2].toLowerCase() : null
  const rest = match ? match[3] || "" : p

  // Blogs are language-neutral: one post, one URL.
  if (rest === "/blogs" || rest.startsWith("/blogs/")) return rest
  if (SHARED_PAGES.has(rest)) return rest

  // Everything else lives under the AE locale prefix, which is what the app
  // rewrites to on the client anyway.
  return `/ae-${lang || "en"}${rest}`
}

// Pages this middleware must not answer for: the API, the product rewrite, the
// 410 rewrites and anything with a file extension.
const SKIP_SEO_HEAD = (p) =>
  p.startsWith("/api/") ||
  p.startsWith("/uploads/") ||
  p.startsWith("/_next/") ||
  p.startsWith("/assets/") ||
  p.startsWith("/admin") ||
  p.startsWith("/grabiansadmin") ||
  p.startsWith("/superadmin") ||
  p.startsWith("/grabianssuperadmin") ||
  p === "/health" ||
  p === "/robots.txt" ||
  p === "/robot.txt" ||
  p === "/llms.txt" ||
  p === "/sitemap.xml" ||
  p.includes("/product/") ||
  p.includes("backtoschool-acer-professional") ||
  p.includes("backtoschool-acer-gaming") ||
  /\.[a-z0-9]+$/i.test(p)

let seoShell = null
let seoShellPromise = null

async function readSeoShell(origin) {
  if (seoShell) return seoShell
  if (!seoShellPromise) {
    seoShellPromise = (async () => {
      try {
        const res = await fetch(new URL("/app.html", origin), {
          headers: { "x-seo-shell": "1", accept: "text/html" },
        })
        if (!res.ok) return null
        const html = await res.text()
        if (!html || !html.includes("</head>")) return null
        seoShell = html
        return html
      } catch {
        return null
      } finally {
        seoShellPromise = null
      }
    })()
  }
  return seoShellPromise
}

async function injectSeoHead(request, normalizedPath) {
  if (SKIP_SEO_HEAD(normalizedPath)) return undefined

  const requestUrl = new URL(request.url)
  const html = await readSeoShell(requestUrl.origin)
  if (!html) return undefined

  const canonical = canonicalPathFor(normalizedPath)
  const absolute = (p) => escapeAttr(`${SEO_SITE}${p}`)

  // Marked data-rh="true" so react-helmet-async swaps it for its own rather
  // than leaving the page with two canonicals.
  const tags = [
    `<link data-rh="true" rel="canonical" href="${absolute(canonical)}" />`,
  ]

  // Blogs are language-neutral and shared pages have one URL, so neither gets
  // an alternate -- only the pages that genuinely exist per language do.
  const languageNeutral =
    canonical === "/blogs" ||
    canonical.startsWith("/blogs/") ||
    SHARED_PAGES.has(canonical)

  if (!languageNeutral) {
    const rest = canonical.replace(/^\/ae-(en|ar)/, "")
    tags.push(
      `<link rel="alternate" hreflang="en" href="${absolute(`/ae-en${rest}`)}" />`,
      `<link rel="alternate" hreflang="ar" href="${absolute(`/ae-ar${rest}`)}" />`,
      `<link rel="alternate" hreflang="x-default" href="${absolute(`/ae-en${rest}`)}" />`,
    )
  }

  const injected = html.replace(
    "</head>",
    `    ${tags.join("\n    ")}\n  </head>`,
  )

  return new Response(injected, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "permissions-policy": "geolocation=(self)",
    },
  })
}

export default middleware

export const config = {
  matcher: [
    // Everything except static asset files. The negative lookahead keeps
    // images, fonts and hashed bundles out of the middleware entirely.
    "/((?!_next/static|_next/image|favicon\\.png|assets/|event-effects-landing\\.js|robots\\.txt|sitemap\\.xml|llms\\.txt).*)",
  ],
}
