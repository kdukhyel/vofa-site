#!/bin/sh
# Test clips for tests/editor-webkit.mjs (needs ffmpeg). Usage: sh tests/make-clips.sh [folder]
set -e
D=${1:-/tmp/vofa-clips}; mkdir -p "$D"; cd "$D"
# portrait with sound, header at the start (like a phone video saved for the web)
ffmpeg -v error -y -f lavfi -i "testsrc2=size=720x1280:rate=30" -f lavfi -i "sine=frequency=440" -t 8 -c:v libx264 -preset veryfast -crf 23 -c:a aac -shortest -movflags +faststart a720.mp4
# the same with the header at the end (as many cameras write it)
ffmpeg -v error -y -i a720.mp4 -c copy e_moovend.mp4
# fragmented
ffmpeg -v error -y -f lavfi -i "testsrc=size=720x1280:rate=30" -t 6 -c:v libx264 -preset veryfast -movflags frag_keyframe+empty_moov c_frag.mp4
# long, with a keyframe only every 10 s (slow to seek)
ffmpeg -v error -y -f lavfi -i "smptehdbars=size=1080x1920:rate=30" -t 20 -c:v libx264 -preset veryfast -g 300 -movflags +faststart d_longgop.mp4
echo "$D/a720.mp4 $D/e_moovend.mp4 $D/c_frag.mp4 $D/d_longgop.mp4"
