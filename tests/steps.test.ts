// The lookups spoti leaves to its callers. Each chain is run against canned
// answers, recording the spoti calls it makes.

import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { isStep } from "../src/commands.ts"
import type { Failure, Step } from "../src/commands.ts"
import { MAX_PAGES } from "../src/spoti.ts"
import type { Device } from "../src/spoti.ts"
import { likedStep, matchDevice, playNamedStep, playStep, resumeStep, startDevice, transferStep } from "../src/steps.ts"

const ACTIVE = { active: true, preferred: "Desk" }
const IDLE = { active: false, preferred: "" }

const page = (items: unknown[], next: string | null = null) => JSON.stringify({ ok: true, data: { items, next, total: null } })
const playlist = (id: string, name: string) => ({ type: "playlist", uri: `spotify:playlist:${id}`, name })

function device(id: string, name: string, active = false): Device {
  return { id, name, type: "Speaker", active, restricted: false, volume: -1 }
}

function rawDevice(id: string, name: string, active = false) {
  return { id, name, type: "Speaker", is_active: active, is_restricted: false, volume_percent: null }
}

/** Every call of the chain without "--json", then the failure if it ended in one. */
function run(first: Step, ...outputs: string[]): string[] {
  const calls: string[] = []
  let step: Step | Failure = first
  for (;;) {
    if (!isStep(step)) {
      return [...calls, `failed: ${step.code}`]
    }
    calls.push(step.args.filter((arg) => arg !== "--json").join(" "))
    if (!step.next) {
      return calls
    }
    step = step.next(outputs.shift() ?? assert.fail("ran out of answers"))
  }
}

describe("matchDevice", () => {
  const devices = [device("1", "Kitchen Speaker"), device("2", "Kitchen"), device("3", "Desk")]

  it("takes an id, a name, or a unique part of a name", () => {
    assert.equal(matchDevice(devices, "3")?.id, "3")
    assert.equal(matchDevice(devices, "kitchen")?.id, "2")
    assert.equal(matchDevice(devices, " SPEAK ")?.id, "1")
  })

  it("never guesses", () => {
    assert.equal(matchDevice(devices, "kitch"), null)
    assert.equal(matchDevice(devices, "garage"), null)
    assert.equal(matchDevice(devices, " "), null)
  })
})

describe("startDevice", () => {
  it("leaves an active device alone", () => {
    assert.equal(startDevice([device("1", "Phone", true), device("2", "Desk")], "Desk"), "")
  })

  it("takes the preferred device, else the only one online", () => {
    assert.equal(startDevice([device("1", "Phone"), device("2", "Desk")], "desk"), "2")
    assert.equal(startDevice([device("1", "Phone")], ""), "1")
  })

  it("leaves unclear cases to spoti", () => {
    assert.equal(startDevice([device("1", "Phone"), device("2", "Desk")], ""), "")
    assert.equal(startDevice([device("1", "Phone")], "Desk"), "")
    assert.equal(startDevice([], ""), "")
  })
})

describe("starting playback", () => {
  it("looks nothing up while a device is active", () => {
    assert.deepEqual(run(resumeStep(ACTIVE)), ["player resume"])
    assert.deepEqual(run(playStep(["spotify:album:z"], ACTIVE)), ["player play -- spotify:album:z"])
  })

  it("finds the device first otherwise", () => {
    const desk = page([rawDevice("1", "Phone"), rawDevice("2", "Desk")])
    assert.deepEqual(run(resumeStep({ active: false, preferred: "Desk" }), desk), ["device list", "player resume --device 2"])
    assert.deepEqual(run(playStep(["spotify:album:z"], IDLE), page([rawDevice("1", "Phone")])), [
      "device list", "player play --device 1 -- spotify:album:z",
    ])
  })
})

describe("likedStep", () => {
  it("plays the liked tracks as a list", () => {
    const liked = page([{ uri: "spotify:track:a" }, { uri: "spotify:track:b" }])
    assert.deepEqual(run(likedStep(ACTIVE), liked), [
      "library list --type track --limit 50", "player play -- spotify:track:a spotify:track:b",
    ])
  })

  it("says so when there are none", () => {
    assert.equal(run(likedStep(ACTIVE), page([])).pop(), "failed: noLiked")
  })
})

describe("playNamedStep", () => {
  it("finds your own playlist on a later page", () => {
    assert.deepEqual(run(playNamedStep("focus", ACTIVE), page([playlist("a", "Focus Flow")], "50"), page([playlist("b", "Focus")])), [
      "playlist list --limit 50", "playlist list --limit 50 --cursor 50", "player play -- spotify:playlist:b",
    ])
  })

  it("falls back to the top playlist in the catalog", () => {
    assert.deepEqual(run(playNamedStep("--evil", ACTIVE), page([]), page([playlist("c", "One"), playlist("d", "Two")])), [
      "playlist list --limit 50", "catalog search --type playlist -- --evil", "player play -- spotify:playlist:c",
    ])
    assert.equal(run(playNamedStep("x", ACTIVE), page([]), page([])).pop(), "failed: noPlaylist")
  })

  it("stops paging at the cap", () => {
    const calls = run(playNamedStep("x", ACTIVE), ...Array.from({ length: MAX_PAGES }, () => page([], "50")), page([]))
    assert.equal(calls.filter((call) => call.startsWith("playlist list")).length, MAX_PAGES)
  })
})

describe("transferStep", () => {
  const devices = page([rawDevice("1", "Phone", true), rawDevice("2", "Desk")])

  it("turns a name into an id", () => {
    assert.deepEqual(run(transferStep("desk", false), devices), ["device list", "device transfer --no-play -- 2"])
  })

  it("reports a device that is not there", () => {
    assert.equal(run(transferStep("garage", true), devices).pop(), "failed: device_not_found")
  })
})
