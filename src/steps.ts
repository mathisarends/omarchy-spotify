// What takes more than one spoti call. spoti only accepts device ids and
// Spotify URIs, and never picks a device itself, so names and the device to
// start on are looked up first. A command is a chain of steps: each one reads
// what spoti printed and decides what runs next.

import { devicesArgs, likedArgs, playArgs, playlistPageArgs, resumeArgs, searchPlaylistArgs, transferArgs } from "./commands.ts"
import type { Failure, Step } from "./commands.ts"
import { findPlaylist } from "./library.ts"
import { MAX_PAGES, PAGE_SIZE, parseDevices, parsePlaylistPage, parseUris } from "./spoti.ts"
import type { Device } from "./spoti.ts"

/** Where to start playback. Nothing is looked up while a device is active. */
export interface Start {
  active: boolean
  /** Id, name or unique part of a name; "" for the only device online. */
  preferred: string
}

/** A device by id or name, else the only one whose name contains the text. */
export function matchDevice(devices: Device[], text: string): Device | null {
  const key = text.trim().toLowerCase()
  if (!key) {
    return null
  }
  const exact = devices.find((device) => device.id === text.trim() || device.name.toLowerCase() === key)
  if (exact) {
    return exact
  }
  const partial = devices.filter((device) => device.name.toLowerCase().includes(key))
  return partial.length === 1 ? partial[0] : null
}

/**
 * The id to pass as --device: "" when a device is active after all, or when
 * there is no clear choice, which spoti answers with no_active_device.
 */
export function startDevice(devices: Device[], preferred: string): string {
  if (devices.some((device) => device.active)) {
    return ""
  }
  if (preferred.trim()) {
    return matchDevice(devices, preferred)?.id ?? ""
  }
  return devices.length === 1 ? devices[0].id : ""
}

function withDevice(start: Start, args: (device: string) => string[]): Step {
  if (start.active) {
    return { args: args("") }
  }
  return {
    args: devicesArgs(),
    next: (out) => ({ args: args(startDevice(parseDevices(out), start.preferred)) }),
  }
}

export function resumeStep(start: Start): Step {
  return withDevice(start, resumeArgs)
}

export function playStep(uris: string[], start: Start): Step {
  return withDevice(start, (device) => playArgs(uris, device))
}

/** Plays the most recently liked songs, since "Liked Songs" is no context spoti can play. */
export function likedStep(start: Start): Step {
  return {
    args: likedArgs(),
    next: (out) => {
      const uris = parseUris(out)
      return uris.length > 0 ? playStep(uris, start) : failure("noLiked")
    },
  }
}

/** Plays your playlist with this exact name, else the top playlist in the catalog. */
export function playNamedStep(name: string, start: Start): Step {
  return ownPlaylistStep(name, start, "", 1)
}

function ownPlaylistStep(name: string, start: Start, cursor: string, page: number): Step {
  return {
    args: playlistPageArgs(cursor, PAGE_SIZE),
    next: (out) => {
      const { items, next } = parsePlaylistPage(out)
      const own = findPlaylist(items, name)
      if (own) {
        return playStep([own.uri], start)
      }
      return next && page < MAX_PAGES ? ownPlaylistStep(name, start, next, page + 1) : searchStep(name, start)
    },
  }
}

function searchStep(name: string, start: Start): Step {
  return {
    args: searchPlaylistArgs(name),
    next: (out) => {
      const uris = parseUris(out)
      return uris.length > 0 ? playStep(uris.slice(0, 1), start) : failure("noPlaylist")
    },
  }
}

/** Moves playback to a device given by id, name, or a unique part of a name. */
export function transferStep(text: string, play: boolean): Step {
  return {
    args: devicesArgs(),
    next: (out) => {
      const device = matchDevice(parseDevices(out), text)
      return device ? { args: transferArgs(device.id, play) } : failure("device_not_found")
    },
  }
}

function failure(code: string): Failure {
  return { code, message: "" }
}
