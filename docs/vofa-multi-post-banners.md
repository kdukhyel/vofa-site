# Vofa multi-post banners (panoramas across 3 or 6 posts)

How we build a picture that spans several Instagram posts. First used for the Ramadan 2027 wall (4 December 2026).

## Canvas and slicing
- Draw the whole picture once as one canvas, then cut it into posts. Do not design each post separately: that is the only way background patterns, lines and text stay continuous.
- Post size is 1080 × 1350 (4:5). One row is 3240 × 1350; two rows are 3240 × 2700.
- Cut with a screenshot clip per post. Name files by row and position (right / middle / left).
- **Grid alignment (important):** the profile grid trims 34 px from each side of every post. So the side posts are cut 68 px further in than a plain 3-way split: on a 3240-wide canvas, clip the posts at x = 68, 1080 and 2092, each 1080 wide. Seen in the grid, the strip is then continuous (sloped lines and curves meet across the gaps). The visible seams are at x = 1114 and 2126.
- Posting order: the bottom row before the top row. Inside a row, post the right image first, then the middle, then the left last. The account's post count must be a multiple of 3 before the first post of the set, or the rows shift.

## Seam rules (Instagram grid)
- The profile grid trims about 34 px from each side of a 4:5 post, and there is a white gutter between posts.
- With the shifted clipping above, the seams are at x = 1114 and x = 2126. Treat ±55 px (±40 px for text on a curve) around each seam as a no-letter zone.
- No letter may fall inside a seam zone. A word space or a kashida (ـ) may cross a seam: a straight kashida stroke survives the cut.
- Small repeated details (light bulbs, border diamonds) are dropped inside ±22 px of a seam, so no half-shapes show.
- Photos never cross a seam. Arches and plates are spaced so the gaps between them fall on the seams.
- Check by computer after rendering: measure every glyph with SVG `getExtentOfChar` and list any non-space, non-kashida glyph that overlaps a seam zone. The list must be empty.

## Text across posts (rule for every text, Khalid, 4 December 2026)
- Any phrase that spans posts must read as **one continuous sentence**: centred, normal word spacing. Never split it into per-post pieces.
- Use kashida (ـ) **only when needed**: only at a join where a seam would otherwise cut a letter, at as few joins and as few kashidas as possible. No decorative stretching.
- No comma in these banner sentences unless Khalid wants one.
- Solver (render_wall.py, FIT):
  - Joinable points are found automatically: after a letter that connects left (not ا أ إ آ د ذ ر ز و ؤ ة ء ى), before a letter, and after any shadda or other mark.
  - Try font sizes from large to small. For each size, try no kashida, then one join with 1 to 10 kashidas, then two joins with 1 to KM each. A small position nudge (±60 px) is allowed.
  - Score = −size + 16 × total kashidas, so fewer kashidas win over a bigger size.
  - Measure each letter by its start and end position (getStartPositionOfChar / getEndPositionOfChar), not by its rotated box.
  - Keep the line inside x 150 to 3090.
- Results:
  - «ڤوفا رفيق الجمعة» (straight, 240 px) → «ڤوفـا رفيق الجـمعة».
  - «مبارك عليكم الشهر وعساكم من عوّاده» (on the curved sufra, 165 px) → kashidas in «عليكـم» and «وعساكـم».
- **Long secondary text** (for example the ordering line): keep it inside one post, usually the middle, on one or two short lines.

## Ramadan wall look (approved)
- **Background:** brand brown with the Vofa fan pattern, continuous over all six posts.
- **Top row, the greeting:**
  - Cream sufra with olive edge lines, a thin gold line, an olive diamond border and tone-on-tone fans.
  - Shallow curve, sloping down from top right and rising to top left. It runs past both edges.
  - «مبارك عليكم الشهر، وعساكم من عوّاده» on the sufra.
  - Light strings with hanging clusters across the top.
  - Glowing gold crescent and small stars at bottom left. Three gold lanterns hanging from the sufra at bottom right. Cream logo at the bottom of the middle post.
- **Bottom row, the campaign:**
  - «ڤوفا رفيق الجمعة» in sand gold, centred in the row, with kashidas only at the seams.
  - «إطلب حلويات ڤوفا / عبر الواتساب أو الموقع الإلكتروني» in cream, middle post only.
  - Cream logo at the bottom of the middle post, matching the top row.
  - No photos, no arcade and no lights in this row (Khalid removed them).
- Fonts: Arsenica for all Arabic, Regina for digits. No emoji in the images.
- Source scripts in the claude.ai workspace (not in this repo): social/render_wall.py (ARCH=B), render_ramadan2.py, render_ramadan_flat.py. Final images: public/ig/ramadan/.

## Ramadan story templates (approved by Khalid as the template for all Ramadan stories, 4 December 2026)
- Size 1080 × 1920. Background: brand brown with the Vofa fan pattern. Keep the logo and all text out of the top 250 px and the bottom 250 px (Instagram's name bar and reply bar). Cream logo, about 160 to 170 px wide, 250 px from the bottom.
- **Greeting story:**
  - Light strings with hanging clusters at the top.
  - A cream sufra across the middle, the same as the posts: a gentle dip, olive edges, gold line, diamond border and tone-on-tone fans.
  - The text runs along the curve on two lines, «مبارك عليكم الشهر» and «وعساكم من عوّاده», with no stretching.
  - Glowing gold crescent and stars at bottom left. Gold lanterns hanging from the sufra at bottom right.
- **Campaign or offer story:**
  - Gold lanterns hanging from the top edge.
  - The headline on one line in sand gold, auto-fitted to about 900 px wide.
  - Two short cream lines underneath.
  - An olive arch, about 600 px wide, holding one HD product photo.
- In a single story there are no seams, so text can go on two lines without kashida. The one-sentence rule applies to multi-post designs.
