"""Presses Ctrl+F, then Ctrl+V, through the Linux desktop's own permission service.

The desktop asks the person the first time. Exits 0 only once the keys were sent.
"""
import os
import sys
import time

from gi.repository import Gio, GLib

NAME, PATH = "org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop"
REMOTE = "org.freedesktop.portal.RemoteDesktop"
KEYBOARD, UNTIL_REVOKED = 1, 2
CTRL, F, V = 0xFFE3, 0x66, 0x76

bus = Gio.bus_get_sync(Gio.BusType.SESSION)


def call(method, args, interface=REMOTE, path=PATH):
    return bus.call_sync(NAME, path, interface, method, args, None, 0, -1, None)


def ask(method, signature, *args, **options):
    """Calls a method that answers later, and returns its answer."""
    token = f"my_prompts_{os.getpid()}_{method}"
    sender = bus.get_unique_name()[1:].replace(".", "_")
    loop, answer = GLib.MainLoop(), []

    def on_answer(*signal):
        answer.extend(signal[5].unpack())
        loop.quit()

    # Listen first: the answer can come before the call returns.
    bus.signal_subscribe(NAME, "org.freedesktop.portal.Request", "Response",
                         f"{PATH}/request/{sender}/{token}", None, 0, on_answer)
    options["handle_token"] = GLib.Variant("s", token)
    call(method, GLib.Variant(signature, (*args, options)))
    loop.run()
    if answer[0] != 0:
        sys.exit("not allowed")
    return answer[1]


def open_session(saved):
    session = ask("CreateSession", "(a{sv})", session_handle_token=GLib.Variant("s", f"my_prompts_{os.getpid()}"))["session_handle"]
    options = {"types": GLib.Variant("u", KEYBOARD), "persist_mode": GLib.Variant("u", UNTIL_REVOKED)}
    if saved:
        options["restore_token"] = GLib.Variant("s", saved)
    ask("SelectDevices", "(oa{sv})", session, **options)
    return session


def close_session(session):
    call("Close", None, "org.freedesktop.portal.Session", session)


def press(session, key):
    for symbol, state in ((CTRL, 1), (key, 1), (key, 0), (CTRL, 0)):
        call("NotifyKeyboardKeysym", GLib.Variant("(oa{sv}iu)", (session, {}, symbol, state)))
        time.sleep(0.02)


def main():
    file = os.path.join(os.environ["CLAUDE_PLUGIN_DATA"], "permission")
    saved = open(file).read() if os.path.exists(file) else ""
    session = open_session(saved)
    try:
        token = ask("Start", "(osa{sv})", session, "").get("restore_token", "")
        os.makedirs(os.path.dirname(file), exist_ok=True)
        # The token lets its holder press keys unasked, so only the person may read it.
        with open(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as out:
            out.write(token)
        time.sleep(0.4)  # The app's window needs the focus back after the question.
        press(session, F)
        time.sleep(0.4)  # The search box needs to open.
        press(session, V)
        time.sleep(0.1)
    finally:
        close_session(session)


if __name__ == "__main__":
    main()
