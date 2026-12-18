import { useState } from "react"
import ImageUpload from "../../ImageUpload"
import { DEFAULT_EVENT_EFFECTS, EVENT_PRESETS, EFFECT_TYPES, EFFECT_DIRECTIONS, createEffectLayer, effectLayerError, eventSettingsError, primaryEffect, updateEventSettings, selectSavedEvent, addSavedEvent, deleteSavedEvent } from "../../../theme/eventEffects.mjs"

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
const buttonClass = "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-blue-600 disabled:opacity-40"
const localDate = (value) => {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const utcDate = (value) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : ""
function Toggle({ label, description, checked, onChange }) {
  return <label className="flex cursor-pointer items-start gap-3 py-3">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-blue-600" />
    <span><span className="block text-sm font-medium text-gray-900">{label}</span><span className="mt-0.5 block text-xs text-gray-500">{description}</span></span>
  </label>
}
function ImageField({ label, value, onChange }) {
  return <div className="space-y-3">
    <ImageUpload label={label} currentImage={value} onImageUpload={onChange} compact />
    <label className="block text-xs font-medium text-gray-600">{label} URL<input type="url" className={inputClass} value={value} maxLength={2048} placeholder="Upload above or paste an image URL" onChange={(e) => onChange(e.target.value)} /></label>
    <p className="text-xs text-gray-500">Use transparent PNG or WebP artwork for a clean edge. Animated GIFs are also supported.</p>
  </div>
}
function LayerFields({ layer, onChange, primary = false, onDensityChange, density }) {
  const set = (key, value) => onChange({ ...layer, [key]: value })
  const error = effectLayerError(layer)
  return <div className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-gray-700">{primary ? "Main falling effect" : "Layer effect"}
        <select className={inputClass} value={layer.type} onChange={(e) => set("type", e.target.value)}>
          {primary && <option value="none">None</option>}{Object.entries(EFFECT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">Direction<select className={inputClass} value={layer.direction} onChange={(e) => set("direction", e.target.value)}>
        {Object.entries(EFFECT_DIRECTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {primary ? <label className="text-sm font-medium text-gray-700">Effect density<select className={inputClass} value={density} onChange={(e) => onDensityChange(e.target.value)}><option value="light">Light</option><option value="medium">Medium</option></select></label>
        : <label className="text-sm font-medium text-gray-700">Particle count<input className={inputClass} type="number" min={1} max={40} value={layer.density} onChange={(e) => set("density", Number(e.target.value))} /></label>}
      <label className="text-sm font-medium text-gray-700">Fall duration · {layer.speed}s<input className="mt-3 block w-full accent-blue-600" type="range" min={5} max={40} value={layer.speed} onChange={(e) => set("speed", Number(e.target.value))} /><span className="text-xs font-normal text-gray-500">Longer duration makes a slower effect.</span></label>
      <label className="text-sm font-medium text-gray-700">Particle size · {layer.size}px<input className="mt-3 block w-full accent-blue-600" type="range" min={8} max={80} value={layer.size} onChange={(e) => set("size", Number(e.target.value))} /></label>
      {!primary && <label className="text-sm font-medium text-gray-700">Particle color<input className="mt-1 block h-10 w-full rounded border border-gray-300 p-1" type="color" value={layer.color} onChange={(e) => set("color", e.target.value)} /></label>}
    </div>
    {layer.type === "emoji" && <label className="block text-sm font-medium text-gray-700">Effect emoji<input className={inputClass} value={layer.emoji} maxLength={32} placeholder="🎉" onChange={(e) => set("emoji", e.target.value)} /></label>}
    {layer.type === "image" && <ImageField label="Particle image" value={layer.imageUrl} onChange={(v) => set("imageUrl", v)} />}
    {error && layer.type !== "none" && <p role="alert" className="text-xs text-amber-800">{error}</p>}
  </div>
}

export default function EventEffectsSettings({ value, onChange, themeEnabled }) {
  const settings = { ...DEFAULT_EVENT_EFFECTS, ...value }
  const [newLayerType, setNewLayerType] = useState("gifts")
  const setMany = (patch) => onChange(updateEventSettings(settings, patch))
  const set = (key, next) => setMany({ [key]: next })
  const preset = EVENT_PRESETS[settings.preset] || EVENT_PRESETS.winter
  const error = eventSettingsError(settings)
  const main = { ...primaryEffect(settings), type: settings.animation }
  const updateMain = (layer) => setMany({ animation: layer.type, direction: layer.direction, speed: layer.speed, particleSize: layer.size, particleEmoji: layer.emoji, particleImageUrl: layer.imageUrl })
  const updateLayer = (id, layer) => set("layers", settings.layers.map((item) => item.id === id ? layer : item))
  return <div className="space-y-6">
    <div>
      <h2 className="text-base font-semibold text-gray-900">Dress the storefront for any occasion</h2>
      <p className="mt-1 max-w-2xl text-sm text-gray-600">Create your own events, choose artwork and combine effects. Preview changes here, then use Save changes to publish the selected event and save your library.</p>
      <Toggle label="Enable event effects" description="The selected event appears on the public storefront during its schedule." checked={settings.enabled} onChange={(v) => set("enabled", v)} />
      {!themeEnabled && <p className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Turn on “Use these theme settings” above to show event effects on the website.</p>}
    </div>
    <fieldset className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <legend className="px-1 text-sm font-semibold text-gray-900">Your event library</legend>
      <label className="block text-sm font-medium text-gray-700">Selected event<select className={inputClass} value={settings.activeEventId} onChange={(e) => onChange(selectSavedEvent(settings, e.target.value))}>
        {!settings.activeEventId && <option value="">Current event</option>}
        {settings.savedEvents.map((saved) => <option key={saved.id} value={saved.id}>{saved.name}</option>)}
      </select></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => onChange(addSavedEvent(settings))}>New custom event</button>
        <button type="button" className={buttonClass} onClick={() => onChange(addSavedEvent(settings, true))}>Duplicate event</button>
        <button type="button" className={buttonClass + " text-red-700"} disabled={!settings.activeEventId} onClick={() => onChange(deleteSavedEvent(settings))}>Delete event</button>
      </div>
      <label className="block text-sm font-medium text-gray-700">Event name<input className={inputClass} value={settings.name} maxLength={80} onChange={(e) => set("name", e.target.value)} /></label>
      <p className="text-xs text-gray-500">Keep as many reusable custom events as you need. The selected event is published when you save. Other events stay in your library.</p>
    </fieldset>
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-gray-900">Start with an occasion</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Object.entries(EVENT_PRESETS).map(([key, item]) => <button key={key} type="button" aria-pressed={settings.preset === key}
          onClick={() => setMany({ preset: key, animation: item.animation, title: item.title, titleAr: item.titleAr, message: item.message, messageAr: item.messageAr, color: "", accent: "", artwork: "preset" })}
          className={"flex items-center gap-2 rounded-md border px-3 py-3 text-left text-sm font-medium focus-visible:outline-blue-600 " + (settings.preset === key ? "border-blue-600 bg-blue-50 text-blue-800" : "border-gray-200 text-gray-700 hover:bg-gray-50")}>
          <span className="h-5 w-5 shrink-0 rounded-full border-4" style={{ background: item.color, borderColor: item.accent }} />{item.label}
        </button>)}
      </div>
      <p className="mt-2 text-xs text-gray-500">Choosing an occasion replaces the main effect, colors, artwork choice and offer copy. Your name, extra layers, link and schedule stay the same.</p>
    </fieldset>
    <fieldset className="space-y-4">
      <legend className="mb-2 text-sm font-semibold text-gray-900">Event colors</legend>
      <div className="grid grid-cols-2 gap-4">
        <label className="text-sm font-medium text-gray-700">Theme color<input type="color" className="mt-1 block h-10 w-full rounded border border-gray-300 p-1" value={settings.color || preset.color} onChange={(e) => set("color", e.target.value)} /></label>
        <label className="text-sm font-medium text-gray-700">Accent color<input type="color" className="mt-1 block h-10 w-full rounded border border-gray-300 p-1" value={settings.accent || preset.accent} onChange={(e) => set("accent", e.target.value)} /></label>
      </div>
    </fieldset>
    <fieldset className="space-y-4">
      <legend className="mb-2 text-sm font-semibold text-gray-900">Effects</legend>
      <LayerFields layer={main} primary density={settings.intensity} onDensityChange={(v) => set("intensity", v)} onChange={updateMain} />
      {settings.layers.map((layer, index) => <details key={layer.id} className="rounded-lg border border-gray-200 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-800">Layer {index + 1} · {EFFECT_TYPES[layer.type]}</summary>
        <div className="mt-4 space-y-4"><LayerFields layer={layer} onChange={(next) => updateLayer(layer.id, next)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass} onClick={() => set("layers", [...settings.layers, { ...layer, id: createEffectLayer(layer.type).id }])}>Duplicate layer</button>
            <button type="button" className={buttonClass + " text-red-700"} onClick={() => set("layers", settings.layers.filter((item) => item.id !== layer.id))}>Remove layer</button>
          </div>
        </div>
      </details>)}
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-40 flex-1 text-sm font-medium text-gray-700">New layer<select className={inputClass} value={newLayerType} onChange={(e) => setNewLayerType(e.target.value)}>{Object.entries(EFFECT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button type="button" className={buttonClass} onClick={() => set("layers", [...settings.layers, createEffectLayer(newLayerType)])}>Add effect layer</button>
      </div>
      <p className="text-xs text-gray-500">Use your own image or emoji for any celebration and combine layers freely. Effects share a limit of 72 visible particles on desktop and 24 on mobile to keep browsing smooth.</p>
    </fieldset>
    <div className="divide-y divide-gray-100 border-y border-gray-200">
      <Toggle label="Show decoration on the left" description="Display a 3D gift bundle, lantern or your own artwork." checked={settings.showDecoration} onChange={(v) => set("showDecoration", v)} />
      <Toggle label="Show an event offer card" description="Add a message and a button linking to an existing offer page. Product prices and discounts are managed separately." checked={settings.showOffer} onChange={(v) => set("showOffer", v)} />
      <Toggle label="Show on mobile" description="Uses a smaller card and fewer particles on phones." checked={settings.showOnMobile} onChange={(v) => set("showOnMobile", v)} />
    </div>
    {settings.showDecoration && <fieldset className="space-y-4">
      <legend className="mb-2 text-sm font-semibold text-gray-900">Decoration and entrance</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Decoration artwork<select className={inputClass} value={settings.artwork} onChange={(e) => set("artwork", e.target.value)}><option value="preset">Occasion artwork</option><option value="gifts">3D gift bundle</option><option value="lantern">Crescent and lantern</option><option value="custom">Upload custom artwork</option></select></label>
        <label className="text-sm font-medium text-gray-700">Decoration animation<select className={inputClass} value={settings.entrance} onChange={(e) => set("entrance", e.target.value)}><option value="drop-left">Drop from above and settle left</option><option value="float">Gentle floating</option><option value="none">Still</option></select></label>
      </div>
      <label className="block rounded-md border border-gray-200 bg-gray-50 p-3 text-sm font-medium text-gray-700">Decoration and card size · {settings.decorationSize}px
        <input aria-label="Decoration size" className="mt-3 block w-full accent-blue-600" type="range" min={80} max={260} step={5} value={settings.decorationSize} onChange={(e) => set("decorationSize", Number(e.target.value))} />
        <span className="mt-1 block text-xs font-normal text-gray-500">The gift artwork and offer card scale together. Both scale down automatically on mobile.</span>
      </label>
      {settings.artwork === "custom" && <ImageField label="Decoration image" value={settings.artworkUrl} onChange={(v) => set("artworkUrl", v)} />}
    </fieldset>}
    {settings.showOffer && <fieldset className="space-y-4">
      <legend className="mb-3 text-sm font-semibold text-gray-900">Event message</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {[["title", "Offer title", 80], ["titleAr", "Arabic offer title", 80], ["message", "Message", 180], ["messageAr", "Arabic message", 180], ["buttonText", "Button text", 40], ["buttonTextAr", "Arabic button text", 40]].map(([key, label, max]) => <label key={key} className="text-sm font-medium text-gray-700">{label}
          {key.startsWith("message") ? <textarea dir={key.endsWith("Ar") ? "rtl" : "ltr"} className={inputClass} value={settings[key]} maxLength={max} rows={3} onChange={(e) => set(key, e.target.value)} /> : <input dir={key.endsWith("Ar") ? "rtl" : "ltr"} className={inputClass} value={settings[key]} maxLength={max} onChange={(e) => set(key, e.target.value)} />}
        </label>)}
      </div>
      <label className="block text-sm font-medium text-gray-700">Offer link<input className={inputClass} value={settings.link} maxLength={500} placeholder="/offers/special-offers" onChange={(e) => set("link", e.target.value)} /></label>
      <p className="text-xs text-gray-500">Choose a published offer page. The button follows the shopper’s current language.</p>
    </fieldset>}
    <fieldset className="space-y-4">
      <legend className="mb-3 text-sm font-semibold text-gray-900">Where and when</legend>
      <label className="block text-sm font-medium text-gray-700">Show effects on<select className={inputClass} value={settings.scope} onChange={(e) => set("scope", e.target.value)}><option value="all">Storefront browsing pages</option><option value="home">Homepage and country selector only</option></select></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Starts at<input type="datetime-local" className={inputClass} value={localDate(settings.startsAt)} onChange={(e) => set("startsAt", utcDate(e.target.value))} /></label>
        <label className="text-sm font-medium text-gray-700">Ends at<input type="datetime-local" className={inputClass} value={localDate(settings.endsAt)} onChange={(e) => set("endsAt", utcDate(e.target.value))} /></label>
      </div>
      <p className="text-xs text-gray-500">Times use your timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Leave dates empty to control the event with the enable switch.</p>
    </fieldset>
    {error && <p role="alert" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    <p className="text-xs leading-relaxed text-gray-500">Shoppers can dismiss effects for their session. Animations respect reduced-motion preferences and pause when the tab is hidden. Checkout, cart, account and admin pages stay clear.</p>
  </div>
}

