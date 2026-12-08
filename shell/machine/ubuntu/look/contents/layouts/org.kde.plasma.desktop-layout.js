// Hologram's arrangement of Plasma's own parts, read once when a person's desktop is first made: a thin bar on top
// (the application launcher as a grid with its name beside it, the date and time in the middle, the system tray), a floating dock below that is only as wide
// as its icons, a photograph from Plasma's own wallpapers, and a large clock on the desktop. Every widget is one
// Plasma ships; nothing here draws anything itself. WALLPAPER is written by look.sh when the disk is made.
var bar = new Panel
bar.location = "top"
bar.height = Math.round(gridUnit * 1.6)
bar.floating = false
// Kickoff, Plasma's own launcher, as a grid of icons that opens under the bar's left end: the nearest of Plasma's
// launchers to a paged grid with a search field and categories beside it. (Its categories are on the left.)
var menu = bar.addWidget("org.kde.plasma.kickoff")
menu.currentConfigGroup = ["General"]
menu.writeConfig("icon", "view-app-grid-symbolic")
menu.writeConfig("menuLabel", "Hologram")
menu.writeConfig("favoritesDisplay", 0)
menu.writeConfig("applicationsDisplay", 0)
menu.writeConfig("favorites", [
    "applications:org.kde.dolphin.desktop",
    "applications:org.kde.konsole.desktop",
    "applications:org.kde.kate.desktop",
    "applications:systemsettings.desktop",
    "applications:org.kde.plasma-systemmonitor.desktop"
])
bar.addWidget("org.kde.plasma.panelspacer")
var barClock = bar.addWidget("org.kde.plasma.digitalclock")
barClock.currentConfigGroup = ["Appearance"]
barClock.writeConfig("showDate", true)
barClock.writeConfig("dateDisplay", "BesideTime")
barClock.writeConfig("dateFormat", "longDate")
bar.addWidget("org.kde.plasma.panelspacer")
bar.addWidget("org.kde.plasma.systemtray")

var dock = new Panel
dock.location = "bottom"
dock.height = Math.round(gridUnit * 3)
dock.alignment = "center"
dock.lengthMode = "fit"
dock.floating = true
dock.hiding = "none"
var tasks = dock.addWidget("org.kde.plasma.icontasks")
tasks.currentConfigGroup = ["General"]
tasks.writeConfig("launchers", [
    "applications:org.kde.dolphin.desktop",
    "applications:org.kde.konsole.desktop",
    "applications:org.kde.kate.desktop",
    "applications:systemsettings.desktop",
    "applications:org.kde.plasma-systemmonitor.desktop"
])

var all = desktops()
for (var i = 0; i < all.length; i++) {
    var d = all[i]
    d.wallpaperPlugin = "org.kde.image"
    d.currentConfigGroup = ["Wallpaper", "org.kde.image", "General"]
    d.writeConfig("Image", "WALLPAPER")
    d.writeConfig("FillMode", 2)
    var w = Math.round(gridUnit * 22), h = Math.round(gridUnit * 7)
    var clock = d.addWidget("org.kde.plasma.digitalclock",
        Math.round((screenGeometry(d.screen).width - w) / 2), Math.round(screenGeometry(d.screen).height * 0.42), w, h)
    clock.currentConfigGroup = ["Appearance"]
    // No seconds: a clock that ticks redraws the screen every second, which doubled the idle processor use (measured).
    clock.writeConfig("showDate", false)
}
