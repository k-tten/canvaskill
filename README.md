copy of windowkill in the browser

## Window controls

`BaseWindow` accepts optional `bar.minimize`, `bar.maximize`, and `bar.close`
flags. Controls are omitted by default. A minimized window is hidden without
being destroyed. Select its taskbar button or call `restore()` to show it
again. The taskbar lists open windows and brings them to the front when selected.

`maximize()` fills the browser viewport above the taskbar and `restore()`
returns a maximized window to its previous bounds. Restoring a minimized window first returns it
to its previous state (including maximization, if applicable). The `minimized`
and `maximized` getters expose those states. Closing a window removes it and its
taskbar button. Transitions respect the system reduced-motion preference.
