# Video editor test (WebKit, Safari's engine)

`editor-webkit.mjs` opens the posting page «أنشر» → «فيديو», picks a clip and checks the three timeline bugs of December 2026:
the clip appears on the bar with its frames, the loading screen lifts within 6 s, the bar follows the playing video
(within 0.1 s of the editor's playing time, starting to move within 1.2 s), pausing hands the place back to the scroller and
dragging the bar moves the video. It reads the editor through `VofaPost._t()`.

## Setup (Debian or Ubuntu)

    sudo apt-get install -y webkit2gtk-driver xvfb gstreamer1.0-libav gstreamer1.0-plugins-good gstreamer1.0-plugins-bad ffmpeg
    npm i --no-save selenium-webdriver        # in app/
    Xvfb :99 &
    DISPLAY=:99 GST_PLUGIN_FEATURE_RANK="openh264dec:NONE,vah264dec:NONE,v4l2slh264dec:NONE" WebKitWebDriver --port=4444 &
    sh tests/make-clips.sh /tmp/vofa-clips

Run the app locally with a test user and a session (a local wrangler config with its own D1 database; the session cookie
`__Host-vs=testtoken123` must match a row in `sessions`), then:

    DISPLAY=:99 node tests/editor-webkit.mjs /tmp/vofa-clips/*.mp4

Options by environment: `BASE`, `DRIVER`, `COOKIE`, `BUSY_MS`, `LAG`, `FIRST_MOVE`.

## Known limits of the test engine

WebKitGTK under Xvfb draws in software: during playback it paints only 5 to 9 frames a second, so the bar is compared with
the editor's own playing time exactly and with the video allowing one screen frame. Its blob playback also fails at random
with some larger 1080p files (MediaError 4, "bogus atom size" in GStreamer), which Safari doesn't do; keep the test clips
at 720p, or simple 1080p as `d_longgop.mp4`. Always try the result on an iPhone or iPad in Safari too.
