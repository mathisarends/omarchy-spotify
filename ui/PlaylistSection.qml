import QtQuick
import qs.Commons
import qs.Ui
import "../lib/spotify.js" as Spotify

// Browse the user's playlists or search the catalog. Both tabs use the same
// result list and keyboard cursor.
Column {
  id: section

  required property var widget
  property Item keyHandler: null
  readonly property var client: widget.client
  readonly property var rows: widget.visibleRows
  readonly property string searchKey: Spotify.keyLabel(widget.keymap, "search")

  width: parent ? parent.width : 0
  spacing: Style.space(8)

  function resetScroll() {
    results.positionViewAtBeginning()
  }

  function focusSearch() {
    filterInput.forceActiveFocus()
  }

  function detail(row) {
    if (section.widget.songMode) {
      return row.artist || ""
    }
    if (row.liked) {
      return section.widget.t("library.likedDetail")
    }
    const parts = []
    if (row.tracks >= 0) {
      parts.push(section.widget.tn("library.tracks", row.tracks))
    }
    if (row.owner) {
      parts.push(row.owner)
    }
    return parts.join(" · ")
  }

  Row {
    spacing: Style.space(18)
    Repeater {
      model: ["section.playlists", "section.songs"]
      Item {
        id: tab
        required property int index
        required property string modelData
        readonly property string stopId: "tab:" + index
        readonly property bool selected: section.widget.songMode === (index === 1)
        readonly property bool hasCursor: section.widget.cursor.at(stopId)
        onHasCursorChanged: {
          if (hasCursor) {
            section.widget.reveal(tab)
          }
        }
        implicitWidth: tabLabel.implicitWidth + Style.space(6)
        implicitHeight: tabLabel.implicitHeight + Style.space(14)

        Rectangle {
          anchors.fill: parent
          color: "transparent"
          border.width: tab.hasCursor ? 1 : 0
          border.color: section.widget.fg
        }
        SpotifyText {
          id: tabLabel
          widget: section.widget
          text: section.widget.t(tab.modelData)
          dim: !tab.selected
          font.bold: tab.selected
          anchors.centerIn: parent
        }
        Rectangle {
          visible: tab.selected
          width: parent.width
          height: Style.space(2)
          anchors.bottom: parent.bottom
          color: section.widget.fg
        }
        MouseArea {
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onEntered: section.widget.cursor.hover(tab.stopId)
          onClicked: section.keyHandler.selectTab(tab.index)
        }
      }
    }
  }

  // The search line. Clicking it starts searching, like /.
  CursorSurface {
    id: searchRow

    width: parent.width
    implicitHeight: Math.max(Style.space(40), filterInput.implicitHeight + Style.spacing.sm * 2)
    bordered: true
    hasCursor: filterInput.activeFocus
    foreground: section.widget.fg

    Rectangle {
      anchors.fill: parent
      visible: filterInput.activeFocus
      color: "transparent"
      border.width: Math.max(1, Style.space(2))
      border.color: searchRow.accent
      radius: searchRow.radius
    }

    SpotifyText {
      id: searchIcon
      widget: section.widget
      text: Spotify.Glyph.search
      dim: !section.widget.searching
      width: Style.space(24)
      horizontalAlignment: Text.AlignHCenter
      anchors.left: parent.left
      anchors.leftMargin: Style.space(6)
      anchors.verticalCenter: parent.verticalCenter
    }

    FilterInput {
      id: filterInput

      keyHandler: section.keyHandler
      focus: false
      color: section.widget.fg
      font.family: section.widget.fontFamily
      font.pixelSize: Style.font.body
      maximumLength: Spotify.MAX_QUERY
      anchors.left: searchIcon.right
      anchors.leftMargin: Style.space(10)
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter

      onTextChanged: {
        if (section.widget.query !== text) {
          section.widget.query = text
        }
      }

      // Cleared or reset from outside (Esc, closing the panel).
      Connections {
        target: section.widget
        function onQueryChanged() {
          if (filterInput.text !== section.widget.query) {
            filterInput.text = section.widget.query
          }
        }
      }
    }

    SpotifyText {
      widget: section.widget
      visible: filterInput.text === ""
      text: section.widget.songMode ? section.widget.t("search.song")
        : (section.searchKey ? section.searchKey + "  " : "") + section.widget.t("search.placeholder")
      dim: true
      elide: Text.ElideRight
      anchors.left: filterInput.left
      anchors.right: filterInput.right
      anchors.verticalCenter: parent.verticalCenter
    }

    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.IBeamCursor
      onClicked: section.keyHandler.startSearch()
    }
  }

  ListView {
    id: results
    width: parent.width
    height: Style.space(198)
    clip: true
    spacing: Style.space(2)
    boundsBehavior: Flickable.StopAtBounds
    model: section.rows
    highlightMoveDuration: 0

    readonly property var stop: Spotify.parseStop(section.widget.cursor.current)
    currentIndex: section.widget.cursor.active && stop.type === "pl" ? stop.index : -1
    onCurrentIndexChanged: {
      if (currentIndex >= 0 && currentIndex < count) {
        positionViewAtIndex(currentIndex, ListView.Contain)
        section.widget.reveal(results)
      }
    }

    SpotifyText {
      widget: section.widget
      width: parent.width
      leftPadding: Style.space(8)
      topPadding: Style.space(6)
      dim: true
      wrapMode: Text.Wrap
      visible: results.count === 0
      text: {
        if (section.widget.songMode) {
          if (!section.client.trackQuery) {
            return section.widget.t("search.prompt")
          }
          if (section.client.trackSearchPending) {
            return section.widget.t("search.loading")
          }
          return section.client.trackSearchError || section.widget.t("search.noSongs")
        }
        if (!section.client.playlistsLoaded) {
          return section.widget.t("library.loading")
        }
        return section.widget.t(section.widget.query ? "library.noMatch" : "library.empty")
      }
    }

    delegate: CursorSurface {
      id: row

      required property var modelData
      required property int index
      readonly property string stopId: "pl:" + index
      readonly property bool playingHere: section.client.hasTrack && modelData.target ===
        (section.widget.songMode ? section.client.playback.uri : section.client.playback.contextUri)

      width: results.width
      implicitHeight: labels.implicitHeight + Style.space(12)
      hasCursor: section.widget.cursor.at(stopId)
      current: playingHere
      foreground: section.widget.fg

      MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onContainsMouseChanged: {
          if (containsMouse) {
            section.widget.cursor.hover(row.stopId)
          }
        }
        onClicked: section.widget.playRow(row.modelData)
      }

      SpotifyText {
        id: rowIcon
        widget: section.widget
        text: row.playingHere && section.client.live.playing
          ? Spotify.Glyph.play
          : (section.widget.songMode ? Spotify.Glyph.spotify : (row.modelData.liked ? Spotify.Glyph.heart : Spotify.Glyph.playlist))
        dim: !row.playingHere
        width: Style.space(24)
        horizontalAlignment: Text.AlignHCenter
        anchors.left: parent.left
        anchors.leftMargin: Style.space(6)
        anchors.verticalCenter: parent.verticalCenter
      }

      Column {
        id: labels
        spacing: Style.space(1)
        anchors.left: rowIcon.right
        anchors.leftMargin: Style.space(10)
        anchors.right: duration.left
        anchors.rightMargin: Style.space(8)
        anchors.verticalCenter: parent.verticalCenter

        SpotifyText {
          widget: section.widget
          text: row.modelData.name
          font.bold: row.playingHere
          elide: Text.ElideRight
          width: parent.width
        }

        SpotifyText {
          widget: section.widget
          visible: text !== ""
          text: section.detail(row.modelData)
          dim: true
          font.pixelSize: Style.font.caption
          elide: Text.ElideRight
          width: parent.width
        }
      }

      SpotifyText {
        id: duration
        widget: section.widget
        dim: true
        text: section.widget.songMode && row.modelData.durationMs > 0 ? Spotify.formatTime(row.modelData.durationMs) : ""
        font.pixelSize: Style.font.caption
        anchors.right: parent.right
        anchors.rightMargin: Style.space(8)
        anchors.verticalCenter: parent.verticalCenter
      }
    }
  }
}
