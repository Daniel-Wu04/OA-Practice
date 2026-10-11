import AppKit

/// The menu bar. A programmatic AppKit app has none unless it builds one, and without the Edit menu
/// ⌘C / ⌘V / ⌘Z never reach the web view. Standard actions use target nil (the responder chain).
@MainActor
enum Menus {
    static func mainMenu(reloadTarget: AnyObject, reloadAction: Selector) -> NSMenu {
        let mainMenu = NSMenu()
        mainMenu.addItem(topLevel(appMenu()))
        mainMenu.addItem(topLevel(editMenu()))
        mainMenu.addItem(topLevel(viewMenu(reloadTarget: reloadTarget, reloadAction: reloadAction)))
        let windowMenu = windowMenu()
        mainMenu.addItem(topLevel(windowMenu))
        NSApp.windowsMenu = windowMenu
        return mainMenu
    }

    private static func appMenu() -> NSMenu {
        let menu = NSMenu(title: "Local Practice")
        menu.addItem(
            withTitle: "About Local Practice",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: ""
        )
        menu.addItem(.separator())
        menu.addItem(withTitle: "Hide Local Practice", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = menu.addItem(
            withTitle: "Hide Others",
            action: #selector(NSApplication.hideOtherApplications(_:)),
            keyEquivalent: "h"
        )
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        menu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Local Practice", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        return menu
    }

    private static func editMenu() -> NSMenu {
        let menu = NSMenu(title: "Edit")
        menu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = menu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        menu.addItem(.separator())
        menu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        menu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        menu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        menu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        return menu
    }

    private static func viewMenu(reloadTarget: AnyObject, reloadAction: Selector) -> NSMenu {
        let menu = NSMenu(title: "View")
        let reload = menu.addItem(withTitle: "Reload", action: reloadAction, keyEquivalent: "r")
        reload.target = reloadTarget
        return menu
    }

    private static func windowMenu() -> NSMenu {
        let menu = NSMenu(title: "Window")
        menu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        menu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        return menu
    }

    private static func topLevel(_ menu: NSMenu) -> NSMenuItem {
        let item = NSMenuItem(title: menu.title, action: nil, keyEquivalent: "")
        item.submenu = menu
        return item
    }
}
