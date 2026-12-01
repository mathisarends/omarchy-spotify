import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  enqueue, likedArgs, pauseArgs, playArgs, playlistPageArgs, resumeArgs, searchPlaylistArgs, searchTrackArgs, shuffleArgs, skipArgs,
  statusArgs, transferArgs, volumeArgs,
} from "../src/commands.ts"
import type { Command } from "../src/commands.ts"

describe("playArgs", () => {
  it("plays a URI, keeping it out of flag parsing", () => {
    assert.deepEqual(playArgs(["spotify:playlist:x"], ""), ["player", "play", "--json", "--", "spotify:playlist:x"])
  })

  it("adds the device", () => {
    assert.deepEqual(
      playArgs(["spotify:track:a", "spotify:track:b"], "id1"),
      ["player", "play", "--device", "id1", "--json", "--", "spotify:track:a", "spotify:track:b"],
    )
  })
})

describe("simple commands", () => {
  it("builds them", () => {
    assert.deepEqual(statusArgs(), ["player", "status", "--json"])
    assert.deepEqual(resumeArgs(""), ["player", "resume", "--json"])
    assert.deepEqual(resumeArgs("id1"), ["player", "resume", "--device", "id1", "--json"])
    assert.deepEqual(pauseArgs(), ["player", "pause", "--json"])
    assert.deepEqual(skipArgs(true), ["player", "next", "--json"])
    assert.deepEqual(skipArgs(false), ["player", "prev", "--json"])
    assert.deepEqual(shuffleArgs(true), ["player", "set", "--shuffle", "on", "--json"])
    assert.deepEqual(likedArgs(), ["library", "list", "--type", "track", "--limit", "50", "--json"])
    assert.deepEqual(searchPlaylistArgs("--evil"), ["catalog", "search", "--type", "playlist", "--json", "--", "--evil"])
    assert.deepEqual(searchTrackArgs("-a song"), ["catalog", "search", "--type", "track", "--json", "--", "-a song"])
    assert.deepEqual(playlistPageArgs("", 50), ["playlist", "list", "--limit", "50", "--json"])
    assert.deepEqual(playlistPageArgs("50", 50), ["playlist", "list", "--limit", "50", "--cursor", "50", "--json"])
  })

  it("clamps the volume", () => {
    assert.deepEqual(volumeArgs(130), ["player", "set", "--volume", "100", "--json"])
    assert.deepEqual(volumeArgs(-4), ["player", "set", "--volume", "0", "--json"])
    assert.deepEqual(volumeArgs(33.6), ["player", "set", "--volume", "34", "--json"])
  })

  it("transfers with or without playing", () => {
    assert.deepEqual(transferArgs("abc", true), ["device", "transfer", "--json", "--", "abc"])
    assert.deepEqual(transferArgs("abc", false), ["device", "transfer", "--no-play", "--json", "--", "abc"])
  })
})

describe("enqueue", () => {
  const command = (key: string, ...args: string[]): Command => ({ key, step: { args } })

  it("replaces a waiting command with the same key", () => {
    let queue = enqueue([], command("volume", "10"))
    queue = enqueue(queue, command("skip", "next"))
    queue = enqueue(queue, command("volume", "20"))
    assert.deepEqual(queue.map((queued) => queued.step.args), [["20"], ["next"]])
  })

  it("keeps commands without a key", () => {
    const queue = enqueue(enqueue([], command("", "next")), command("", "next"))
    assert.equal(queue.length, 2)
  })
})
