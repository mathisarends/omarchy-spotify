import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "../lib/spotify.js" as Spotify

// Previous, play/pause, next and shuffle, the time, and the volume.
Column {
  id: transport

  required property var widget
  readonly property var client: widget.client
  readonly property var live: client.live

  width: parent ? parent.width : 0
  spacing: Style.space(10)

  // Moves the time forward between reads while the panel is open.
  property real clock: Date.now()

  Timer {
    interval: 1000
    repeat: true
    running: transport.visible && transport.widget.opened && transport.live.playing
    onTriggered: transport.clock = Date.now()
  }

  function timeText() {
    const playback = client.playback
    if (!client.hasTrack || playback.durationMs === 0) {
      return ""
    }
    const progress = Spotify.progressAt(playback, live.playing, client.reportedAt, Math.max(clock, client.reportedAt))
    return Spotify.formatTime(progress) + " / " + Spotify.formatTime(playback.durationMs)
  }

  readonly property var buttons: [
    { glyph: Spotify.Glyph.previous, tip: "transport.previous", on: false },
    { glyph: live.playing ? Spotify.Glyph.pause : Spotify.Glyph.play, tip: live.playing ? "transport.pause" : "transport.play", on: false },
    { glyph: Spotify.Glyph.next, tip: "transport.next", on: false },
    { glyph: live.shuffle ? Spotify.Glyph.shuffle : Spotify.Glyph.shuffleOff, tip: "transport.shuffle", on: live.shuffle },
  ]

  PanelSeparator {
    foreground: transport.widget.fg
  }

  NowPlaying {
    widget: transport.widget
    timeText: transport.timeText()
  }

  component TransportButton: Button {
    required property int actionIndex
    readonly property var action: transport.buttons[actionIndex]
    readonly property string stopId: "transport:" + actionIndex

    width: Style.space(actionIndex === 1 ? 50 : 38)
    height: Style.space(actionIndex === 1 ? 40 : 36)
    anchors.verticalCenter: parent.verticalCenter
    iconText: action.glyph
    iconSize: Style.font.title
    tooltipText: transport.widget.t(action.tip)
    bordered: actionIndex !== 3
    active: action.on
    background: actionIndex === 1 ? transport.widget.fg : "transparent"
    foreground: actionIndex === 1 && !hot ? Commons.Color.background : transport.widget.fg
    fontFamily: transport.widget.fontFamily
    hasCursor: transport.widget.cursor.at(stopId)
    onClicked: transport.widget.runTransport(actionIndex)
    onHovered: function(isHovered) {
      if (isHovered) {
        transport.widget.cursor.hover(stopId)
      }
    }
  }

  Item {
    width: parent.width
    implicitHeight: Style.space(40)

    Row {
      anchors.centerIn: parent
      height: parent.height
      spacing: Style.space(9)

      Repeater {
        model: 3
        TransportButton {
          required property int index
          actionIndex: index
        }
      }
    }

    TransportButton {
      anchors.right: parent.right
      actionIndex: 3
    }
  }

  PanelSeparator {
    foreground: transport.widget.fg
  }

  Item {
    width: parent.width
    implicitHeight: volumeSurface.height

    SpotifyText {
      id: volumeIcon
      widget: transport.widget
      text: Spotify.volumeGlyph(transport.live.volume)
      font.pixelSize: Style.font.title
      width: Style.space(24)
      horizontalAlignment: Text.AlignHCenter
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter

      MouseArea {
        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        onClicked: transport.client.toggleMute()
      }
    }

    CursorSurface {
      id: volumeSurface

      height: slider.implicitHeight + Style.spacing.controlGap
      anchors.left: volumeIcon.right
      anchors.leftMargin: Style.space(6)
      anchors.right: percent.left
      anchors.rightMargin: Style.space(8)
      hasCursor: transport.widget.cursor.at("volume")
      foreground: transport.widget.fg
      outline: true
      opacity: transport.live.volume < 0 ? 0.45 : 1

      PanelSlider {
        id: slider

        bar: transport.widget.bar
        anchors.fill: parent
        anchors.leftMargin: Style.space(6)
        anchors.rightMargin: Style.space(6)
        minimum: 0
        maximum: 100
        step: 1
        integer: true
        value: Math.max(0, transport.live.volume)

        onMoved: function(value) {
          transport.client.setVolume(value)
        }
        onReleased: function(value) {
          transport.client.setVolume(value)
        }
        onRightClicked: transport.client.toggleMute()
      }

      HoverHandler {
        onHoveredChanged: {
          if (hovered) {
            transport.widget.cursor.hover("volume")
          }
        }
      }
    }

    SpotifyText {
      id: percent
      widget: transport.widget
      text: slider.dragging
        ? transport.widget.number(Math.round(slider.liveValue)) + "%"
        : (transport.live.volume >= 0 ? transport.widget.number(transport.live.volume) + "%" : "")
      dim: true
      font.pixelSize: Style.font.caption
      font.bold: true
      width: Style.space(36)
      horizontalAlignment: Text.AlignRight
      anchors.right: parent.right
      anchors.rightMargin: Style.space(6)
      anchors.verticalCenter: parent.verticalCenter
    }
  }
}
