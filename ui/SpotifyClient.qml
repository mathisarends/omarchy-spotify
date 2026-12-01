import QtQuick
import "../lib/spotify.js" as Spotify

// Everything the widget knows about Spotify, and the only place that runs
// spoti. Playback is polled: often while the panel is open, rarely while it
// is closed, and right when the current track should end. Writes wait in a
// queue and show up in the panel before Spotify confirms them.
Item {
  id: client
  visible: false

  // ---- Set by the widget ----
  property string spoti: "spoti"
  property bool leader: false
  property bool panelOpen: false
  // Played on when nothing is active yet; "" means the only device online.
  property string preferredDevice: ""
  property bool showLiked: true
  property string likedName: ""
  // Friendlier words for spoti's error codes and the widget's own, plus "generic".
  property var messages: ({})

  // ---- What Spotify reported ----
  property string status: "loading"
  property string statusDetail: ""
  property var playback: Spotify.emptyPlayback()
  // When playback was read, to move the position forward between reads.
  property real reportedAt: 0
  property var devices: []
  property bool devicesLoaded: false
  property var playlists: []
  property bool playlistsLoaded: false
  property real playlistsAt: 0

  // Catalog results belong to the query on this panel, independently of other bars.
  property string trackQuery: ""
  property var trackResults: []
  property string trackSearchError: ""
  property bool trackSearchPending: false

  onTrackQueryChanged: {
    trackResults = []
    trackSearchError = ""
    trackSearchPending = trackQuery !== ""
    searchDelay.stop()
    if (trackSearchPending) {
      searchDelay.restart()
    }
  }
  readonly property bool connected: status === "ok"
  readonly property bool hasTrack: playback.title !== ""

  // ---- What was asked for and not confirmed yet ----
  property var override: null
  property var queue: []
  property string lastError: ""

  readonly property var live: Spotify.liveState(playback, override, Date.now())

  // A read finished. The leader hands it to the other bars.
  signal snapshotTaken()
  // Spotify needs to be told where to play.
  signal deviceNeeded()

  // ---- Playback ----

  /** Where to start playback; a device is only looked up while nothing is active. */
  function start() {
    return { active: playback.device !== null, preferred: preferredDevice }
  }

  function showChange(patch) {
    override = Spotify.withOverride(override, patch, Date.now())
    overrideExpiry.restart()
  }

  function playPause() {
    if (!connected) {
      return
    }
    if (live.playing) {
      showChange({ playing: false })
      send("playback", { args: Spotify.pauseArgs() })
    } else {
      showChange({ playing: true })
      send("playback", Spotify.resumeStep(start()))
    }
  }

  function play() {
    if (connected && !live.playing) {
      playPause()
    }
  }

  function pause() {
    if (connected && live.playing) {
      playPause()
    }
  }

  function skip(forward) {
    if (!connected) {
      return
    }
    send("", { args: Spotify.skipArgs(forward) })
  }

  function setVolume(value) {
    if (!connected) {
      return
    }
    const percent = Spotify.clampPercent(value)
    showChange({ volume: percent })
    send("volume", { args: Spotify.volumeArgs(percent) })
  }

  function nudgeVolume(delta) {
    setVolume(Spotify.nudgedVolume(live.volume, delta))
  }

  // The level to come back to after muting.
  property int unmuteVolume: 50

  function toggleMute() {
    if (live.volume !== 0) {
      unmuteVolume = live.volume > 0 ? live.volume : 50
      setVolume(0)
    } else {
      setVolume(unmuteVolume)
    }
  }

  function setShuffle(on) {
    if (!connected) {
      return
    }
    showChange({ shuffle: on })
    send("shuffle", { args: Spotify.shuffleArgs(on) })
  }

  function toggleShuffle() {
    setShuffle(!live.shuffle)
  }

  function transfer(device) {
    if (connected && device) {
      send("transfer", { args: Spotify.transferArgs(device.id, live.playing) })
      devicesLater.restart()
    }
  }

  /** Moves playback to a device by id or name; keeps playing if music was playing. */
  function transferTo(device) {
    if (!connected || !device) {
      return
    }
    send("transfer", Spotify.transferStep(device, live.playing))
    devicesLater.restart()
  }

  /** Plays a playlist URI, any other Spotify URI, a playlist name, or LIKED. */
  function playTarget(target) {
    if (!connected || !target) {
      return
    }
    showChange({ playing: true })
    send("play", playStep(target))
  }

  function playStep(target) {
    if (target === Spotify.LIKED) {
      return Spotify.likedStep(start())
    }
    if (target.startsWith("spotify:")) {
      return Spotify.playStep([target], start())
    }
    const own = Spotify.findPlaylist(playlists, target)
    return own ? Spotify.playStep([own.uri], start()) : Spotify.playNamedStep(target, start())
  }

  // The step spoti is running, and the one its command goes on with.
  property var step: null
  property var nextStep: null

  function send(key, step) {
    queue = Spotify.enqueue(queue, { key: key, step: step })
    pump()
  }

  function pump() {
    if (runner.busy || gapTimer.running) {
      return
    }
    // A started command finishes before the next one, so keys keep their order.
    if (nextStep) {
      step = nextStep
      nextStep = null
    } else if (queue.length > 0) {
      step = queue[0].step
      queue = queue.slice(1)
    } else {
      return
    }
    runner.start(step.args)
  }

  function flashError(message) {
    lastError = message
    errorClear.restart()
  }

  function failed(code, err) {
    report(Spotify.parseError(err))
    // A dropped login or network shows in the panel; a missing device opens the list.
    if (Spotify.statusForExit(code) !== "error") {
      refresh()
    }
  }

  function report(error) {
    flashError(Spotify.errorText(error, messages))
    if (error.code === "no_active_device" || error.code === "device_not_found") {
      refreshDevices()
      deviceNeeded()
    }
  }

  // ---- Reads ----

  property bool readAgain: false

  function refresh() {
    if (!statusCall.start(Spotify.statusArgs())) {
      readAgain = true
    }
  }

  function retry() {
    status = "loading"
    refresh()
  }

  /** Everything: playback, devices and, when stale or forced, the playlists. */
  function refreshAll(forcePlaylists) {
    refresh()
    refreshDevices()
    const stale = Date.now() - playlistsAt > 10 * 60 * 1000
    if (forcePlaylists || !playlistsLoaded || stale) {
      loadPlaylists()
    }
  }

  function refreshDevices() {
    if (connected) {
      devicesCall.start(Spotify.devicesArgs())
    }
  }

  property var playlistBuffer: []
  property int playlistPages: 0

  function loadPlaylists() {
    if (!connected || playlistsCall.busy) {
      return
    }
    playlistBuffer = []
    playlistPages = 0
    playlistsCall.start(Spotify.playlistPageArgs("", Spotify.PAGE_SIZE))
  }

  function schedulePoll() {
    const interval = !connected
      ? (panelOpen ? 3000 : 30000)
      : panelOpen ? 2000 : (live.playing ? 15000 : 30000)
    const progress = Spotify.progressAt(playback, live.playing, reportedAt, Date.now())
    pollTimer.interval = connected ? Spotify.nextPollMs(playback, live.playing, progress, interval) : interval
    pollTimer.restart()
  }

  // ---- Sharing with the other bars ----

  function snapshot() {
    return {
      status: status,
      statusDetail: statusDetail,
      playback: playback,
      reportedAt: reportedAt,
      devices: devices,
      devicesLoaded: devicesLoaded,
      playlists: playlists,
      playlistsLoaded: playlistsLoaded,
      playlistsAt: playlistsAt,
    }
  }

  function adopt(snapshot) {
    if (!snapshot || leader) {
      return
    }
    status = snapshot.status
    statusDetail = snapshot.statusDetail
    playback = snapshot.playback
    reportedAt = snapshot.reportedAt
    devices = snapshot.devices
    devicesLoaded = snapshot.devicesLoaded
    playlists = snapshot.playlists
    playlistsLoaded = snapshot.playlistsLoaded
    playlistsAt = snapshot.playlistsAt
  }

  function share() {
    if (leader) {
      snapshotTaken()
    }
  }

  onLeaderChanged: {
    if (leader) {
      refresh()
    }
  }
  onPanelOpenChanged: schedulePoll()
  onSpotiChanged: {
    if (leader) {
      retry()
    }
  }
  onConnectedChanged: {
    if (connected && panelOpen) {
      refreshAll(false)
    }
  }

  // ---- Processes ----

  SpotiCall {
    id: statusCall
    spoti: client.spoti
    onDone: function(code, out, err) {
      const next = Spotify.statusForExit(code)
      client.statusDetail = next === "ok" ? "" : Spotify.parseError(err).message
      if (next === "ok") {
        client.playback = Spotify.parsePlayback(out)
        client.reportedAt = Date.now()
      }
      client.status = next
      client.share()
      client.schedulePoll()
      if (client.readAgain) {
        client.readAgain = false
        client.refresh()
      }
    }
  }

  Timer {
    id: searchDelay
    interval: 300
    onTriggered: client.searchTracks()
  }

  function searchTracks() {
    if (trackQuery && !trackSearch.busy) {
      trackSearch.requestedQuery = trackQuery
      trackSearch.start(Spotify.searchTrackArgs(trackQuery))
    }
  }

  SpotiCall {
    id: trackSearch
    property string requestedQuery: ""
    spoti: client.spoti
    onDone: function(code, out, err) {
      if (requestedQuery !== client.trackQuery) {
        // The latest debounce may have elapsed while this process was busy.
        if (!searchDelay.running) {
          client.searchTracks()
        }
        return
      }
      searchDelay.stop()
      client.trackSearchPending = false
      if (code === 0) {
        client.trackResults = Spotify.parseTrackResults(out)
      } else {
        client.trackSearchError = Spotify.errorText(Spotify.parseError(err), client.messages)
      }
    }
  }

  SpotiCall {
    id: devicesCall
    spoti: client.spoti
    onDone: function(code, out) {
      if (code === 0) {
        client.devices = Spotify.parseDevices(out)
        client.devicesLoaded = true
        client.share()
      }
    }
  }

  SpotiCall {
    id: playlistsCall
    spoti: client.spoti
    onDone: function(code, out, err) {
      if (code !== 0) {
        client.flashError(Spotify.errorText(Spotify.parseError(err), client.messages))
        return
      }
      const page = Spotify.parsePlaylistPage(out)
      client.playlistBuffer = Spotify.mergePlaylists(client.playlistBuffer, page.items)
      client.playlistPages += 1
      if (page.next && client.playlistPages < Spotify.MAX_PAGES) {
        playlistsCall.start(Spotify.playlistPageArgs(page.next, Spotify.PAGE_SIZE))
        return
      }
      client.playlists = client.playlistBuffer
      client.playlistsLoaded = true
      client.playlistsAt = Date.now()
      client.share()
    }
  }

  SpotiCall {
    id: runner
    spoti: client.spoti
    onDone: function(code, out, err) {
      if (code !== 0) {
        client.failed(code, err)
      } else if (client.step.next) {
        const next = client.step.next(out)
        if (Spotify.isStep(next)) {
          client.nextStep = next
        } else {
          client.report(next)
        }
      }
      gapTimer.restart()
      if (client.nextStep) {
        return
      }
      // Spotify takes a moment to report a change; look shortly after.
      readSoon.restart()
    }
  }

  // ---- Timers ----

  Timer {
    id: gapTimer
    interval: Spotify.COMMAND_GAP_MS
    onTriggered: client.pump()
  }

  Timer {
    id: readSoon
    interval: 450
    onTriggered: client.refresh()
  }

  Timer {
    id: devicesLater
    interval: 1200
    onTriggered: client.refreshDevices()
  }

  Timer {
    id: overrideExpiry
    interval: Spotify.OVERRIDE_MS + 100
    onTriggered: client.override = null
  }

  Timer {
    id: errorClear
    interval: 6000
    onTriggered: client.lastError = ""
  }

  // Only the leader polls in the background; an open panel polls on any bar.
  Timer {
    id: pollTimer
    onTriggered: {
      if (client.leader || client.panelOpen) {
        client.refresh()
      } else {
        client.schedulePoll()
      }
    }
  }
}
