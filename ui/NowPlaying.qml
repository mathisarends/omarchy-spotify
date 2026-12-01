import QtQuick
import qs.Commons
import "../lib/spotify.js" as Spotify

Item {
  id: now

  required property var widget
  property string timeText: ""
  readonly property var client: widget.client
  readonly property string title: client.hasTrack && client.connected ? client.playback.title : widget.t("title")
  readonly property string detail: {
    if (!client.connected) {
      return client.status === "loading" ? widget.t("meta.loading") : widget.statusTitle
    }
    if (!client.hasTrack) {
      return widget.t("meta.nothing")
    }
    return [client.playback.artist, client.live.playing ? "" : widget.t("meta.paused")].filter(Boolean).join(" · ")
  }

  width: parent ? parent.width : 0
  implicitHeight: Math.max(labels.implicitHeight, icon.implicitHeight, time.implicitHeight)

  SpotifyText {
    id: icon
    widget: now.widget
    text: Spotify.Glyph.spotify
    opacity: now.client.live.playing ? 1 : 0.55
    width: Style.space(24)
    horizontalAlignment: Text.AlignHCenter
    anchors.verticalCenter: parent.verticalCenter
  }

  Flow {
    id: labels
    anchors.left: icon.right
    anchors.leftMargin: Style.space(8)
    anchors.right: time.left
    anchors.rightMargin: Style.space(8)
    anchors.verticalCenter: parent.verticalCenter
    spacing: Style.space(3)

    SpotifyText {
      widget: now.widget
      text: now.title
      width: Math.min(implicitWidth, labels.width)
      font.pixelSize: Style.font.title
      font.bold: true
      wrapMode: Text.Wrap
    }

    SpotifyText {
      widget: now.widget
      text: now.detail ? "· " + now.detail : ""
      visible: text !== ""
      width: Math.min(implicitWidth, labels.width)
      height: Math.max(implicitHeight, titleMetrics.height)
      verticalAlignment: Text.AlignVCenter
      dim: true
      wrapMode: Text.Wrap
      FontMetrics {
        id: titleMetrics
        font.family: now.widget.fontFamily
        font.pixelSize: Style.font.title
      }
    }
  }

  SpotifyText {
    id: time
    widget: now.widget
    text: now.timeText
    dim: true
    font.pixelSize: Style.font.caption
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
  }
}
