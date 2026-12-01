import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  errorText, mergePlaylists, parseDevices, parseError, parsePlayback, parsePlaylistPage, parseTrackResults, parseUris,
  statusForExit,
} from "../src/spoti.ts"
import type { Playlist } from "../src/spoti.ts"
import { uriFromReference } from "../src/input.ts"

const DEVICE = { id: "abc123", name: "Kitchen", type: "Speaker", is_active: true, is_restricted: false, volume_percent: 40 }

const ok = (data: unknown) => JSON.stringify({ ok: true, data })

const STATUS = ok({
  is_playing: true,
  progress_ms: 61000,
  shuffle: "on",
  repeat: "context",
  device: DEVICE,
  context_uri: "spotify:playlist:37i9dQZF1DWZeKCadgRdKQ",
  item: {
    name: "Song\nTitle",
    uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
    duration_ms: 200000,
    artists: [{ name: "One" }, { name: "Two" }],
  },
})

describe("parsePlayback", () => {
  it("reads what is playing", () => {
    const playback = parsePlayback(STATUS)
    assert.equal(playback.playing, true)
    assert.equal(playback.title, "Song Title")
    assert.equal(playback.artist, "One, Two")
    assert.equal(playback.uri, "spotify:track:4uLU6hMCjMI75M1A2tKUQC")
    assert.equal(playback.contextUri, "spotify:playlist:37i9dQZF1DWZeKCadgRdKQ")
    assert.equal(playback.progressMs, 61000)
    assert.equal(playback.durationMs, 200000)
    assert.equal(playback.shuffle, true)
    assert.equal(playback.repeat, "context")
    assert.equal(playback.device?.name, "Kitchen")
    assert.equal(playback.device?.volume, 40)
  })

  it("reads an idle player, whose fields are null", () => {
    const playback = parsePlayback(ok({
      is_playing: false, item: null, progress_ms: null, context_uri: null, shuffle: null, repeat: null, device: null,
    }))
    assert.equal(playback.playing, false)
    assert.equal(playback.title, "")
    assert.equal(playback.device, null)
    assert.equal(playback.shuffle, false)
    assert.equal(playback.repeat, "off")
    assert.equal(playback.contextUri, "")
  })

  it("survives garbage", () => {
    assert.equal(parsePlayback("not json").title, "")
    assert.equal(parsePlayback("[]").playing, false)
    assert.equal(parsePlayback(JSON.stringify({ ok: true })).title, "")
  })

  it("names the show of an episode", () => {
    const text = ok({ is_playing: false, item: { name: "Ep", uri: "spotify:episode:abc", show: { name: "Pod" } } })
    assert.equal(parsePlayback(text).artist, "Pod")
  })

  it("never puts progress past the end", () => {
    const text = ok({ progress_ms: 9000, item: { name: "x", duration_ms: 5000 } })
    assert.equal(parsePlayback(text).progressMs, 5000)
  })

  it("drops context URIs spoti cannot play", () => {
    const text = ok({ context_uri: "spotify:user:me:collection", item: { name: "x" } })
    assert.equal(parsePlayback(text).contextUri, "")
  })
})

describe("parseTrackResults", () => {
  it("keeps playable tracks in catalog order with artists and duration", () => {
    const data = ok({ items: [
      { uri: "spotify:track:b", name: "Second", artists: [{ name: "A" }, { name: "B" }], duration_ms: 45000 },
      null, { uri: "spotify:episode:x", name: "Episode" }, { uri: "spotify:track:c" },
      { uri: "spotify:track:a", name: "First" },
    ] })
    assert.deepEqual(parseTrackResults(data), [
      { target: "spotify:track:b", name: "Second", artist: "A, B", durationMs: 45000 },
      { target: "spotify:track:a", name: "First", artist: "", durationMs: 0 },
    ])
    assert.deepEqual(parseTrackResults(ok({ items: [] })), [])
  })
})

describe("parseDevices", () => {
  it("puts the active device first, then sorts by name", () => {
    const devices = parseDevices(ok({ items: [
      { id: "b", name: "Zed", type: "Computer", is_active: false },
      { id: "c", name: "Alpha", type: "Smartphone", is_active: false },
      DEVICE,
    ], next: null, total: 3 }))
    assert.deepEqual(devices.map((device) => device.name), ["Kitchen", "Alpha", "Zed"])
    assert.equal(devices[1].volume, -1)
  })

  it("skips devices without a usable id or name", () => {
    const devices = parseDevices(ok({ items: [{ id: "a b", name: "x" }, { id: "ok", name: "" }, null, DEVICE] }))
    assert.equal(devices.length, 1)
  })

  it("returns nothing for garbage", () => {
    assert.deepEqual(parseDevices("{}"), [])
  })
})

describe("parsePlaylistPage", () => {
  it("reads playlists and the next cursor", () => {
    const page = parsePlaylistPage(ok({
      items: [
        { type: "playlist", uri: "spotify:playlist:p1", name: "Focus", owner: { uri: "spotify:user:me", name: "Me" }, item_count: 12 },
        null,
        { uri: "spotify:playlist:p2", name: "Withheld", owner: { uri: null, name: "" }, item_count: null },
        { uri: "bad uri", name: "x" },
      ],
      next: "50",
      total: 120,
    }))
    assert.deepEqual(page, {
      items: [
        { uri: "spotify:playlist:p1", name: "Focus", owner: "Me", tracks: 12 },
        { uri: "spotify:playlist:p2", name: "Withheld", owner: "", tracks: -1 },
      ],
      next: "50",
    })
  })

  it("has no next cursor on the last page", () => {
    assert.equal(parsePlaylistPage(ok({ items: [], next: null, total: 0 })).next, "")
  })

  it("is empty for garbage", () => {
    assert.deepEqual(parsePlaylistPage("oops"), { items: [], next: "" })
  })
})

describe("parseUris", () => {
  it("keeps valid URIs in order", () => {
    const text = ok({ items: [{ uri: "spotify:track:a" }, { uri: "nope" }, { uri: "spotify:track:b" }] })
    assert.deepEqual(parseUris(text), ["spotify:track:a", "spotify:track:b"])
  })
})

describe("paging", () => {
  it("merges pages without duplicates", () => {
    const a: Playlist = { name: "A", uri: "spotify:playlist:a", owner: "", tracks: 0 }
    const b: Playlist = { ...a, uri: "spotify:playlist:b" }
    assert.deepEqual(mergePlaylists([a], [a, b]).map((p) => p.uri), [a.uri, b.uri])
  })
})

describe("errors", () => {
  it("maps exit codes to a status", () => {
    assert.equal(statusForExit(0), "ok")
    assert.equal(statusForExit(2), "outdated")
    assert.equal(statusForExit(3), "notConfigured")
    assert.equal(statusForExit(4), "unreachable")
    assert.equal(statusForExit(127), "missing")
    assert.equal(statusForExit(1), "error")
  })

  it("reads spoti's JSON error line", () => {
    const err = 'warning\n{"ok":false,"error":{"code":"no_active_device","message":"no device","retryable":false,"applied":[]}}\n'
    assert.deepEqual(parseError(err), { code: "no_active_device", message: "no device" })
  })

  it("falls back to the last line", () => {
    assert.deepEqual(parseError("error: boom\n"), { code: "", message: "boom" })
    assert.deepEqual(parseError(""), { code: "", message: "" })
  })

  it("reads the usage error of spoti before 0.3", () => {
    const err = 'error: unknown command "player" for "spoti"\n\nDid you mean this?\n\tplay\n\nRun \'spoti --help\' for usage.\n'
    assert.equal(parseError(err).message, 'unknown command "player" for "spoti"')
  })

  it("prefers a friendly message for known codes", () => {
    const messages = { generic: "Oops", premium_required: "Premium" }
    assert.equal(errorText({ code: "premium_required", message: "403" }, messages), "Premium")
    assert.equal(errorText({ code: "other", message: "raw" }, messages), "raw")
    assert.equal(errorText({ code: "", message: "" }, messages), "Oops")
  })
})

describe("uriFromReference", () => {
  it("accepts URIs and links", () => {
    assert.equal(uriFromReference("spotify:track:abc"), "spotify:track:abc")
    assert.equal(uriFromReference("https://open.spotify.com/intl-de/album/xyz?si=1"), "spotify:album:xyz")
  })

  it("rejects everything else", () => {
    assert.equal(uriFromReference("spotify:user:x:collection"), "")
    assert.equal(uriFromReference("https://open.spotify.com.evil.com/album/x"), "")
    assert.equal(uriFromReference("http://open.spotify.com/album/x"), "")
  })
})
