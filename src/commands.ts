// Building spoti command lines and queueing them.

// Runs spoti through sh so a missing binary exits 127 instead of failing to
// spawn, which Process reports without an exit code. Arguments travel as
// positional parameters and are never parsed by the shell.
//
// A bare name is also looked up in ~/.local/bin (where install.sh puts it) and
// the Go bin directory, because the shell may start with a shorter PATH than
// your terminal.
export const LAUNCH = [
  'case "$0" in */*) ;; *)',
  '  command -v "$0" >/dev/null 2>&1 ||',
  '  for dir in "$HOME/.local/bin" "${GOBIN:-${GOPATH:-$HOME/go}/bin}"; do',
  '    if [ -x "$dir/$0" ]; then exec "$dir/$0" "$@"; fi',
  '  done ;;',
  'esac',
  'command -v "$0" >/dev/null 2>&1 || exit 127',
  'exec "$0" "$@"',
].join("\n")

/** Pause between two commands, so a burst of keys never trips Spotify's rate limit. */
export const COMMAND_GAP_MS = 120
/** How many liked songs "Liked Songs" plays: one page, newest first. */
export const LIKED_LIMIT = 50

/** Why a step stopped the chain; `code` is spoti's error code or one of the widget's own. */
export interface Failure {
  code: string
  message: string
}

/** One spoti call. `next` reads what it printed and decides how to go on. */
export interface Step {
  args: string[]
  next?: (out: string) => Step | Failure
}

export interface Command {
  /** Commands with the same key replace each other while they wait. */
  key: string
  step: Step
}

export function isStep(value: Step | Failure): value is Step {
  return "args" in value
}

/** `--device <id>` when one is given. */
export function deviceFlag(device: string): string[] {
  return device ? ["--device", device] : []
}

export function statusArgs(): string[] {
  return ["player", "status", "--json"]
}

export function devicesArgs(): string[] {
  return ["device", "list", "--json"]
}

/** `cursor` is the `next` of the page before, "" for the first page. */
export function playlistPageArgs(cursor: string, limit: number): string[] {
  return ["playlist", "list", "--limit", String(limit), ...(cursor ? ["--cursor", cursor] : []), "--json"]
}

export function likedArgs(): string[] {
  return ["library", "list", "--type", "track", "--limit", String(LIKED_LIMIT), "--json"]
}

export function searchPlaylistArgs(name: string): string[] {
  return ["catalog", "search", "--type", "playlist", "--json", "--", name]
}

export function searchTrackArgs(query: string): string[] {
  return ["catalog", "search", "--type", "track", "--json", "--", query]
}

/** Plays tracks and episodes, or one album, artist or playlist. */
export function playArgs(uris: string[], device: string): string[] {
  return ["player", "play", ...deviceFlag(device), "--json", "--", ...uris]
}

export function resumeArgs(device: string): string[] {
  return ["player", "resume", ...deviceFlag(device), "--json"]
}

export function pauseArgs(): string[] {
  return ["player", "pause", "--json"]
}

export function skipArgs(forward: boolean): string[] {
  return ["player", forward ? "next" : "prev", "--json"]
}

export function volumeArgs(percent: number): string[] {
  return ["player", "set", "--volume", String(Math.max(0, Math.min(100, Math.round(percent)))), "--json"]
}

export function shuffleArgs(on: boolean): string[] {
  return ["player", "set", "--shuffle", on ? "on" : "off", "--json"]
}

export function transferArgs(deviceId: string, play: boolean): string[] {
  return ["device", "transfer", ...(play ? [] : ["--no-play"]), "--json", "--", deviceId]
}

/** Adds a command; a waiting command with the same key is replaced in place. */
export function enqueue(queue: Command[], command: Command): Command[] {
  const index = command.key ? queue.findIndex((queued) => queued.key === command.key) : -1
  if (index < 0) {
    return [...queue, command]
  }
  const next = queue.slice()
  next[index] = command
  return next
}
