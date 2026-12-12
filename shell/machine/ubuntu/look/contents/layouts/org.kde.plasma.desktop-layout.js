// Hologram's arrangement of Plasma's own parts, read once when a person's desktop is first made. Nothing of the
// machine's sits above its screen: the Hologram frame around it is the one bar, with the device's own clock, battery
// and network, so the machine draws no top bar, no clock and no tray of its own. What it keeps is a floating dock
// below, only as wide as its icons, with Plasma's launcher at its start, because the frame cannot list Linux apps
// yet; and a photograph from Plasma's own wallpapers. Every widget is one Plasma ships; nothing here draws anything
// itself. WALLPAPER is written by look.sh when the disk is made.
var dock = new Panel
dock.location = "bottom"
dock.height = Math.round(gridUnit * 3)
dock.alignment = "center"
dock.lengthMode = "fit"
dock.floating = true
dock.hiding = "none"
// Kickoff, Plasma's own launcher, as a grid of icons with a search field: every installed app, from the dock.
var menu = dock.addWidget("org.kde.plasma.kickoff")
menu.currentConfigGroup = ["General"]
menu.writeConfig("icon", "view-app-grid-symbolic")
menu.writeConfig("favoritesDisplay", 0)
menu.writeConfig("applicationsDisplay", 0)
menu.writeConfig("favorites", [
    "applications:org.kde.dolphin.desktop",
    "applications:org.kde.konsole.desktop",
    "applications:org.kde.kate.desktop",
    "applications:systemsettings.desktop",
    "applications:org.kde.plasma-systemmonitor.desktop"
])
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
}
