// Reading what spoti prints: `--json` output, errors on stderr and exit
// codes. See https://github.com/mathisarends/spoti#json-contract.

import type { Failure } from "./commands.ts"
import { cleanId, cleanName, cleanUri, clampPercent, isRecord, parseJson } from "./input.ts"

export const MAX_PLAYLISTS = 1000
export const PAGE_SIZE = 50
export const MAX_PAGES = MAX_PLAYLISTS / PAGE_SIZE
export const MAX_DEVICES = 32

export type Status = "loading" | "ok" | "missing" | "outdated" | "notConfigured" | "unreachable" | "error"

export interface Device {
  id: string
  name: string
  /** Spotify's device type: "Computer", "Smartphone", "Speaker", ... */
  type: string
  active: boolean
  restricted: boolean
  /** 0-100, or -1 when the device does not say. */
  volume: number
}

export interface Playback {
  playing: boolean
  /** The track or episode, "" when nothing is loaded. */
  title: string
  /** Artists, or the show of an episode. */
  artist: string
  uri: string
  /** The playlist, album or artist playing, or "". */
  contextUri: string
  progressMs: number
  durationMs: number
  shuffle: boolean
  repeat: string
  device: Device | null
}

export interface Playlist {
  name: string
  uri: string
  owner: string
  /** -1 when Spotify withholds the contents. */
  tracks: number
}

/** The `data` of a successful `{"ok": true, "data": ...}`. */
function parseData(text: string): unknown {
  const envelope = parseJson(text)
  return isRecord(envelope) && envelope.ok === true ? envelope.data : undefined
}

export function emptyPlayback(): Playback {
  return {
    playing: false,
    title: "",
    artist: "",
    uri: "",
    contextUri: "",
    progressMs: 0,
    durationMs: 0,
    shuffle: false,
    repeat: "off",
    device: null,
  }
}

function count(value: unknown): number {
  return typeof value === "number" && isFinite(value) && value > 0 ? Math.round(value) : 0
}

function names(list: unknown): string {
  if (!Array.isArray(list)) {
    return ""
  }
  return cleanName(list.filter(isRecord).map((artist) => cleanName(artist.name)).filter((name) => name !== "").join(", "))
}

export function parseDevice(raw: unknown): Device | null {
  if (!isRecord(raw)) {
    return null
  }
  const id = cleanId(raw.id)
  const name = cleanName(raw.name)
  if (!id || !name) {
    return null
  }
  return {
    id,
    name,
    type: cleanName(raw.type),
    active: raw.is_active === true,
    restricted: raw.is_restricted === true,
    volume: typeof raw.volume_percent === "number" ? clampPercent(raw.volume_percent) : -1,
  }
}

/** `spoti player status --json`. Without an active player every field but is_playing is null. */
export function parsePlayback(text: string): Playback {
  const state = parseData(text)
  const playback = emptyPlayback()
  if (!isRecord(state)) {
    return playback
  }
  playback.device = parseDevice(state.device)
  playback.shuffle = state.shuffle === "on"
  playback.repeat = cleanName(state.repeat) || "off"
  playback.contextUri = cleanUri(state.context_uri)

  const item = state.item
  if (!isRecord(item)) {
    return playback
  }
  playback.playing = state.is_playing === true
  playback.title = cleanName(item.name)
  playback.artist = names(item.artists) || (isRecord(item.show) ? cleanName(item.show.name) : "")
  playback.uri = cleanUri(item.uri)
  playback.durationMs = count(item.duration_ms)
  playback.progressMs = Math.min(count(state.progress_ms), playback.durationMs)
  return playback
}

/** `spoti device list --json`: active first, then by name. */
export function parseDevices(text: string): Device[] {
  return parsePage(text, parseDevice).items
    .slice(0, MAX_DEVICES)
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
}

export interface Page<T> {
  items: T[]
  /** The cursor of the page after this one, "" when this was the last. */
  next: string
}

function parsePage<T>(text: string, parse: (raw: unknown) => T | null): Page<T> {
  const page = parseData(text)
  if (!isRecord(page) || !Array.isArray(page.items)) {
    return { items: [], next: "" }
  }
  return {
    items: page.items.map(parse).filter((item): item is T => item !== null),
    next: typeof page.next === "string" ? page.next : "",
  }
}

function parsePlaylist(raw: unknown): Playlist | null {
  if (!isRecord(raw)) {
    return null
  }
  const name = cleanName(raw.name)
  const uri = cleanUri(raw.uri)
  if (!name || !uri) {
    return null
  }
  return {
    name,
    uri,
    owner: isRecord(raw.owner) ? cleanName(raw.owner.name) : "",
    tracks: typeof raw.item_count === "number" ? count(raw.item_count) : -1,
  }
}

/** One page of `spoti playlist list --json`. */
export function parsePlaylistPage(text: string): Page<Playlist> {
  return parsePage(text, parsePlaylist)
}

export interface TrackResult {
  target: string
  name: string
  artist: string
  durationMs: number
}

/** One page of track results from catalog search, in Spotify's relevance order. */
export function parseTrackResults(text: string): TrackResult[] {
  return parsePage(text, (raw) => {
    if (!isRecord(raw)) {
      return null
    }
    const target = cleanUri(raw.uri)
    const name = cleanName(raw.name)
    if (!target.startsWith("spotify:track:") || !name) {
      return null
    }
    return { target, name, artist: names(raw.artists), durationMs: count(raw.duration_ms) }
  }).items
}

/** The URIs of a list of items, such as saved tracks or search results. */
export function parseUris(text: string): string[] {
  return parsePage(text, (raw) => (isRecord(raw) ? cleanUri(raw.uri) || null : null)).items
}

/** A sentence for a failed command: spoti's own words, or a friendlier one for the usual codes. */
export function errorText(error: Failure, messages: Record<string, string>): string {
  return messages[error.code] || error.message || messages.generic || ""
}

/** Adds a page, skipping playlists already there (Spotify may shift items between pages). */
export function mergePlaylists(loaded: Playlist[], page: Playlist[]): Playlist[] {
  const seen = new Set(loaded.map((playlist) => playlist.uri))
  return loaded.concat(page.filter((playlist) => !seen.has(playlist.uri))).slice(0, MAX_PLAYLISTS)
}

// spoti's exit codes. 127 comes from the launcher when the binary is missing.
const EXIT_STATUS: Record<number, Status> = {
  0: "ok",
  // Usage: this spoti does not know the command, so it is another version.
  2: "outdated",
  3: "notConfigured",
  4: "unreachable",
  127: "missing",
}

export function statusForExit(code: number): Status {
  return EXIT_STATUS[code] ?? "error"
}

/**
 * spoti prints `{"ok": false, "error": {...}}` on stderr with --json, and
 * `error: <message>` without or before 0.3; anything else falls back to the
 * last line.
 */
export function parseError(stderr: string): Failure {
  const lines = stderr.split("\n").map((line) => line.trim()).filter((line) => line !== "")
  for (const line of lines.slice().reverse()) {
    const value = parseJson(line)
    if (isRecord(value) && isRecord(value.error)) {
      return { code: cleanName(value.error.code), message: cleanName(value.error.message) }
    }
  }
  const last = lines.find((line) => line.startsWith("error:")) ?? lines[lines.length - 1] ?? ""
  return { code: "", message: cleanName(last.replace(/^error:\s*/, "")) }
}
