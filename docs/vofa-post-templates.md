# Vofa post templates (middle column tool)

## Standing rule (Khalid, 11 December 2026)
Whenever Khalid sends photos or videos to post:
1. Load them into the middle-column template (photos in «منشور», videos in «ريلز»). For a big video, use a light preview copy (720p, SDR, same shape, under 32 MB) for editing; keep the original for the final render.
2. Show it to Khalid so he can adjust zoom, rotation and position himself, then tap «اعتماد للنشر».
3. Take his framing ({mode, media, z, r, x, y, srcW, srcH, at}), render the final file from the full-size original (render_reel.py below), show it to him, and post only after his yes.

The team app's posting page (stage 3 of vofa-app-spec.md) should rebuild this flow.

## The template (today a claude.ai artifact)
- «قالب ڤوفا · العمود الأوسط»: https://claude.ai/artifact/TKYsgU8Utud6NZxzVEzdPh (slug d524a2cd-7856-42a1-8a74-6b59ee2cb42c). Capabilities: downloads, db.
- Look: brand brown with the faint olive fan pattern (opacity 0.45), arch opening with a thin sand-gold line (#FFE1A6), cream logo centred below. No text on the image.
- Controls: pick a photo/video, drag, pinch, zoom slider (1–3×), rotation slider (−45° to 45°, the media always covers the arch), «توسيط» to reset, «معاينة قصّ الشبكة» overlay, «اعتماد للنشر» (saves {mode, media, z, r, x, y, srcW, srcH, at}).
- **Post:** 1080 × 1350. Opening 853 × 960, top 120 px. Logo 150 px wide, centred at y = 1215. Grid crop = the centre 1012 px width.
- **Reel (trial, 11 Dec 2026):** 1080 × 1920. The profile grid shows the centre 3:4 band (1080 × 1440, y 240–1680), so the post layout is scaled ×1440/1350 into that band: opening ≈ 910 × 1024 at top 368, logo 160 px centred at y = 1536. In the grid the reel matches the middle-column posts.
  - In-page real-time canvas recording (16 Mbps) is only for short, light clips. A 130 MB iPhone video lagged badly when recorded on the iPad (11 Dec), so the final reel is rendered with ffmpeg instead.
  - «حفظ الغلاف» saves the current frame as the reel cover.
- Layer files (in the claude.ai workspace, not in this repo): layer_{post,reel}_{bg,top,mask,hole}.png and geo_{post,reel}.json (hole = bg with the arch cut out).

## Image quality (11 Dec 2026)
- High-quality smoothing, photos drawn from halved copies (never more than 2× shrink in one step), static layers cached so playback is light.
- Output is 1080 px wide, Instagram's maximum.
- iPhone limits: the Photos picker in Safari can compress videos; the Files app keeps the original. iPhone HDR video looks washed out in a browser; render_reel.py tone-maps HLG/PQ to normal colour.
- A 10 s 4K 60 fps HDR clip takes about 1 minute to render.

## render_reel.py
```python
#!/usr/bin/env python3
"""Render the final Vofa middle-column reel from the full-size original video.
Usage: render_reel.py SETTINGS.json ORIGINAL_VIDEO OUT.mp4"""
import json, math, subprocess, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
st = json.load(open(sys.argv[1])); src = sys.argv[2]; out = sys.argv[3]
mode = st.get('mode', 'reel')
M = json.load(open(f'{HERE}/geo_{mode}.json'))
W, H = 1080, M['H']
probe = json.loads(subprocess.check_output([
    'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,color_transfer,r_frame_rate:stream_side_data=rotation',
    '-of', 'json', src]))['streams'][0]
w, h = probe['width'], probe['height']
rot_meta = 0
for sd in probe.get('side_data_list', []) or []:
    if 'rotation' in sd: rot_meta = int(sd['rotation'])
if abs(rot_meta) in (90, 270): w, h = h, w
num, den = map(int, probe['r_frame_rate'].split('/'))
fps = min(60, round(num / den)) or 30
hdr = probe.get('color_transfer') in ('arib-std-b67', 'smpte2084')
a = math.radians(st.get('r', 0)); c, s = abs(math.cos(a)), abs(math.sin(a))
bw, bh = M['aw'] * c + M['ah'] * s, M['aw'] * s + M['ah'] * c
sc = max(bw / w, bh / h) * st.get('z', 1)
pw, ph = round(w * sc / 2) * 2, round(h * sc / 2) * 2
cx, cy = M['ax'] + M['aw'] / 2 + st.get('x', 0), M['ay'] + M['ah'] / 2 + st.get('y', 0)
tone = ("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
        "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,") if hdr else ""
fc = (f"[1:v]fps={fps},scale={pw}:{ph}:flags=lanczos,{tone}format=rgba,"
      f"rotate={a}:ow=rotw({a}):oh=roth({a}):c=none[v];"
      f"[0:v][v]overlay=x={cx}-overlay_w/2:y={cy}-overlay_h/2:shortest=1[b];"
      f"[b][2:v]overlay=0:0[b2];[b2][3:v]overlay=0:0,format=yuv420p[out]")
cmd = ['ffmpeg', '-y', '-loglevel', 'error',
       '-f', 'lavfi', '-i', f'color=c=0x2a1b15:s={W}x{H}:r={fps}', '-i', src,
       '-loop', '1', '-i', f'{HERE}/layer_{mode}_hole.png',
       '-loop', '1', '-i', f'{HERE}/layer_{mode}_top.png',
       '-filter_complex', fc, '-map', '[out]', '-map', '1:a?',
       '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-profile:v', 'high',
       '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
       '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out]
subprocess.run(cmd, check=True)
```
