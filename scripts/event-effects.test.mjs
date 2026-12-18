import test from "node:test"
import assert from "node:assert/strict"
import Theme from "../server/models/themeModel.js"
import { DEFAULT_EVENT_EFFECTS, EFFECT_TYPES, createEffectLayer, addSavedEvent, updateEventSettings, selectSavedEvent, deleteSavedEvent, eventIsActive, eventPageAllowed, eventSettingsError, localEventLink, safeEventLink, safeEventImage } from "../client/src/theme/eventEffects.mjs"

test("new and legacy themes have matching disabled event defaults", async () => {
  for (const theme of [new Theme({}), Theme.hydrate({ enabled: true })]) {
    await theme.validate()
    assert.deepEqual(theme.eventEffects.toObject(), DEFAULT_EVENT_EFFECTS)
    assert.equal(eventIsActive(theme.eventEffects.toObject()), false)
  }
})

test("saved event settings preserve unchecked switches and Arabic text", async () => {
  const theme = new Theme({ eventEffects: { enabled: true, preset: "eid", animation: "none", showDecoration: false, showOnMobile: false, titleAr: "عروض العيد" } })
  await theme.validate()
  const reloaded = Theme.hydrate(JSON.parse(JSON.stringify(theme)))
  assert.equal(reloaded.eventEffects.showDecoration, false)
  assert.equal(reloaded.eventEffects.showOnMobile, false)
  assert.equal(reloaded.eventEffects.animation, "none")
  assert.equal(reloaded.eventEffects.titleAr, "عروض العيد")
  assert.equal(reloaded.eventEffects.decorationSize, DEFAULT_EVENT_EFFECTS.decorationSize)
})

test("schedules start inclusively, end exclusively and reject invalid ranges", async () => {
  const start = Date.parse("2026-12-20T08:00:00Z")
  const end = Date.parse("2026-12-26T08:00:00Z")
  const settings = { ...DEFAULT_EVENT_EFFECTS, enabled: true, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() }
  assert.equal(eventIsActive(settings, start - 1), false)
  assert.equal(eventIsActive(settings, start), true)
  assert.equal(eventIsActive(settings, end - 1), true)
  assert.equal(eventIsActive(settings, end), false)
  settings.endsAt = settings.startsAt
  assert.ok(eventSettingsError(settings))
  await assert.rejects(new Theme({ eventEffects: settings }).validate(), /end must be after/)
  assert.equal(eventIsActive({ ...settings, endsAt: "invalid" }), false)
})

test("effects stay off admin, checkout, account and authentication pages in every locale", () => {
  for (const prefix of ["", "/ae-en", "/ae-ar", "/sa-en"]) {
    for (const path of ["/admin/appearance", "/superadmin", "/grabiansadmin/login", "/checkout", "/cart", "/login", "/profile", "/track-order", "/payment-success"])
      assert.equal(eventPageAllowed(prefix + path), false, prefix + path)
    for (const path of ["/", "/shop", "/product/laptop", "/offers/special-offers", "/blogs/new-arrivals"])
      assert.equal(eventPageAllowed(prefix + path), true, prefix + path)
    assert.equal(eventPageAllowed(prefix + "/offers/special-offers", "home"), false)
  }
  assert.equal(eventPageAllowed("/", "home"), true)
  assert.equal(eventPageAllowed("/index.html", "home"), true)
})

test("offer links are local and follow the current storefront locale", async () => {
  for (const bad of ["javascript:alert(1)", "https://external.example", "//external.example", "/\\external.example", "/ offers", "/\n/external.example"]) {
    assert.equal(safeEventLink(bad), false, bad)
    await assert.rejects(new Theme({ eventEffects: { link: bad } }).validate())
  }
  assert.equal(localEventLink("/offers/sale", "/ae-ar/shop"), "/ae-ar/offers/sale")
  assert.equal(localEventLink("/offers/sale", "/"), "/offers/sale")
  assert.equal(localEventLink("/ae-en/offers/sale", "/ae-ar/shop"), "/ae-en/offers/sale")
})

test("invalid presets and oversized messages are rejected by the API model", async () => {
  for (const patch of [{ preset: "unknown" }, { animation: "script" }, { intensity: "unlimited" }, { scope: "admin" }, { title: "x".repeat(81) }, { title: "" }, { buttonText: "" }, { decorationSize: 79 }, { decorationSize: 261 }, { decorationSize: 160.5 }])
    await assert.rejects(new Theme({ eventEffects: patch }).validate())
  for (const decorationSize of [80, 160, 260]) {
    const theme = new Theme({ eventEffects: { decorationSize } })
    await theme.validate()
    assert.equal(theme.eventEffects.decorationSize, decorationSize)
    assert.equal(eventSettingsError({ ...DEFAULT_EVENT_EFFECTS, decorationSize }), "")
  }
})

test("custom events retain independent artwork, copy, layers and schedules through edits and reload", async () => {
  let settings = addSavedEvent({ ...DEFAULT_EVENT_EFFECTS, enabled: true })
  const firstId = settings.activeEventId
  settings = updateEventSettings(settings, { name: "National Day", title: "National Day deals", artwork: "custom", artworkUrl: "/uploads/national-day.webp", color: "#125c42", layers: [createEffectLayer("gifts")], startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-04T00:00:00Z" })
  settings = addSavedEvent(settings, true)
  const secondId = settings.activeEventId
  settings = updateEventSettings(settings, { name: "Anniversary", title: "Anniversary offers", startsAt: "", endsAt: "", layers: [{ ...settings.layers[0], direction: "up" }] })
  settings = selectSavedEvent(settings, firstId)
  assert.equal(settings.title, "National Day deals")
  assert.equal(settings.layers[0].direction, "left")
  assert.equal(settings.artworkUrl, "/uploads/national-day.webp")
  assert.equal(settings.enabled, true)
  assert.equal(eventSettingsError(settings), "")
  const theme = new Theme({ eventEffects: settings })
  await theme.validate()
  const reloaded = Theme.hydrate(JSON.parse(JSON.stringify(theme))).eventEffects.toObject()
  assert.deepEqual(reloaded, settings)
  settings = selectSavedEvent(reloaded, secondId)
  assert.equal(settings.title, "Anniversary offers")
  assert.equal(settings.layers[0].direction, "up")
  settings = deleteSavedEvent(settings)
  assert.equal(settings.activeEventId, firstId)
  assert.equal(settings.name, "National Day")
  settings = deleteSavedEvent(settings)
  assert.equal(settings.name, "Winter event")
  settings = deleteSavedEvent(settings)
  assert.equal(settings.activeEventId, "")
  assert.equal(settings.enabled, false)
  assert.equal(settings.savedEvents.length, 0)
  await new Theme({ eventEffects: settings }).validate()
})

test("event library and effect definitions are extensible beyond the built-in occasions", async () => {
  let settings = { ...DEFAULT_EVENT_EFFECTS, enabled: true }
  for (let i = 0; i < 100; i++) settings = addSavedEvent(settings)
  const layers = Array.from({ length: 100 }, (_, i) => ({ ...createEffectLayer(Object.keys(EFFECT_TYPES)[i % 9]), imageUrl: "https://images.example.test/flower.webp", emoji: "🌸" }))
  settings = updateEventSettings(settings, { layers, animation: "image", particleImageUrl: "/uploads/celebrate.webp" })
  assert.equal(eventSettingsError(settings), "")
  const theme = new Theme({ eventEffects: settings })
  await theme.validate()
  assert.equal(theme.eventEffects.savedEvents.length, 101)
  assert.equal(theme.eventEffects.layers.length, 100)
})

test("unsafe image URLs and invalid custom layer data are rejected before publication", async () => {
  for (const url of ["javascript:alert(1)", "data:image/svg+xml,script", "//external.example/a.png", "/\\external.example", "https://user:password@example.com/image.png", "https://example.com/a b.png"]) {
    assert.equal(safeEventImage(url), false)
    const settings = { ...DEFAULT_EVENT_EFFECTS, artwork: "custom", artworkUrl: url }
    assert.ok(eventSettingsError(settings))
    await assert.rejects(new Theme({ eventEffects: settings }).validate())
  }
  for (const url of ["", "/uploads/test.webp", "https://example.com/a.png?x=1", "http://localhost:5000/uploads/a.gif"]) assert.equal(safeEventImage(url), true)
  for (const patch of [{ type: "script" }, { density: 10000 }, { density: 1.5 }, { size: -1 }, { speed: 0 }, { direction: "sideways" }, { color: "red;position:fixed" }, { type: "image", imageUrl: "" }, { type: "emoji", emoji: "" }]) {
    const settings = { ...DEFAULT_EVENT_EFFECTS, layers: [{ ...createEffectLayer(), ...patch }] }
    assert.ok(eventSettingsError(settings))
    await assert.rejects(new Theme({ eventEffects: settings }).validate())
  }
  for (const patch of [{ artwork: "custom", artworkUrl: "" }, { animation: "image", particleImageUrl: "" }, { animation: "emoji", particleEmoji: "" }, { entrance: "script" }]) {
    assert.ok(eventSettingsError({ ...DEFAULT_EVENT_EFFECTS, ...patch }))
    await assert.rejects(new Theme({ eventEffects: patch }).validate())
  }
})

test("malformed libraries reject duplicate IDs, missing selections and invalid saved dates", async () => {
  const settings = addSavedEvent(DEFAULT_EVENT_EFFECTS)
  for (const patch of [
    { savedEvents: [...settings.savedEvents, settings.savedEvents[0]] },
    { activeEventId: "missing" },
    { savedEvents: [{ ...settings.savedEvents[0], endsAt: "invalid" }] },
    { layers: Array(2).fill(createEffectLayer()) },
  ]) {
    const invalid = { ...settings, ...patch }
    assert.ok(eventSettingsError(invalid))
    await assert.rejects(new Theme({ eventEffects: invalid }).validate())
  }
})
