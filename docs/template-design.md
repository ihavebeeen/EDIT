# Design-tick — editable SVG / photography update

The six native theme families (36 pages) are now classified as **디자인틱**
in the template gallery. Each new draft contains separate vector designs,
native text layers, and independently replaceable photo windows. No full
decorated composition is used as a backdrop. Earlier drafts and their
versioned v2 photo references remain readable.

- SVG shapes use a normalized path, fill/stroke, editable pattern colors and
  spacing, procedural paper/print/fabric surface texture, gradients and shadow.
  They are ordinary shape layers with normal selection, transformation,
  visibility, duplication, undo and layer ordering.
- Photo windows refer to precise regions of the earlier generated photo art.
  Hand-authored polygon masks isolate the photographic parts; sticker outline,
  paper frames and decorations are now separate vector layers. These masks
  are approximations rather than pixel-perfect segmentation. Replacing a
  photograph clears the source window, preserves the frame and mask, and
  lets the user crop the new photo. Masks can also be removed.
- Night scrapbook uses six new clean photographic backgrounds in
  public/presets/v3/, generated as a 3×2 contact sheet of dark Paris,
  greenhouse, river, airplane, and library scenes with no overlay graphics.
- Template list and page previews use the actual editable layers. The
  existing Penpot-derived templates and prior saved draft data are preserved.

The design remains page-based rather than a shared panoramic canvas: stylistic
continuity does not imply a seamless multi-page artboard.

---

# Carousel art direction — photographic presets (v2.8)

The six native themes now each contain six finished photo compositions:
36 generated image layers and editable headlines, captions, labels and accents.
The generated artwork is bundled under `public/presets/v2/` and automatically
resolved by versioned preset-photo IDs. It does not import into the personal
asset catalog. The art is an ordinary replaceable image frame: text, labels
and accents remain native layers, while elements within the photo collage are
rasterized together. The artwork source cards are approximately 454×568 px;
the editor renders them into the normal 1080×1350 or 1080×1440 canvas.

The gallery previews the real native SlideCanvas lazily, so they cannot drift
away from the current design. Penpot-imported templates retain their static
preview sprites and existing data. Previously saved drafts remain unchanged.
Use a fresh template or replace individual pages.

The six themes are stylistically coordinated, not continuous panoramic slices.
The composition review allows the intentional full-bleed photographic backdrop
under the text, still checking independent text bounds, collisions and native
layer operations. New typography choices include Editorial Serif and Condensed
Poster with system font stacks and the corresponding Korean font fallbacks.

---

## Previous v2.7 design review (historical)

The six native themes are fully redrawn as editable layer systems: 30 pages and
26 empty photo frames. This updates built-in template data, not existing saved
drafts or the user's 99 Penpot-derived page designs.

## Design methodology

The user's reference page had several competing focal points: a large serif
headline, a tilted photo, a highly contrasting scalloped text panel and stars.
The visual mass of the decorative panel competed with the main message.
Metadata occupied the Instagram overlay area. Merely installing a new font
would not solve these relationships.

Reference material (guidance adapted to the editor; no third-party scripts or
design assets are installed):
- [Social Media Ad Design Skill](https://github.com/Devilkil/social-media-ad-design-skill): repository overview on creative direction and social graphics; the full skill file was unavailable during this review.
- [Visual Hierarchy](https://github.com/SkillMedev/brand-visual-identity/blob/main/skills/visual-hierarchy/SKILL.md): define the reading order and one main focal group, size/weight/contrast before decoration.
- [Typography System](https://github.com/SkillMedev/skills/blob/main/skills/typography-system/SKILL.md): roles and scale before font choice; line length and spacing.
- [Canvas Design](https://github.com/anthropics/skills/blob/main/skills/canvas-design/SKILL.md): composition and rhythm are the medium, not ornament applied afterward.
- [Frontend Design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md): plan, build, screenshot, critique; make the theme specific and cut unnecessary ornament.
- [Image Text Layout Skill](https://github.com/Errno722/image-text-layout-skill): the repository's stated content-plan → layout preview → contact sheet workflow.

## Theme systems

| Theme | Art direction | Dominant structure |
|---|---|---|
| Blue Journal | cobalt print journal | broad cobalt photo band, paper background, serif headline |
| Sage Story | photo essay | muted vertical binding, asymmetric photo groups |
| Bold Brand | graphic typography poster | black/orange spatial division, large sans display |
| Night Scrapbook | photographic archive | graphite contact sheet, a disciplined image grid |
| Orange Editorial | retro print poster | warm color fields, concentric circle motif |
| Holiday Luxe | classic winter journal | restrained brass border, burgundy/forest binding |

Each deck has a distinct cover, middle page roles and an ending. A consistent
80px content margin, purposeful page progress and 24/40px spacing establish
alignment. The primary headline is generally 90–145px; body is 38–54px with
generous line height. Korean text is upright. A primary headline's explicit
line breaks should not split individual Hangul words. Photos have independent
regions — content never needs to fight the photo's tonal contrast.

## Geometry-first review

1. Build content areas, photo frames and text roles before detail.
2. Render grayscale wireframes: replace imported images and graphic assets
   with rectangular masses, text with line-length/size bars. Review reading
   order and separation with no reliance on the photo itself.
3. Run geometry gates (text in safety area, upper-right icon avoidance,
   non-overlapping text and photo bounds on all 30 native pages).
4. Render actual SlideCanvas using local fonts and empty frame fills.
5. Inspect contact sheets; fix word breaks, low contrast and excessive detail.
6. Re-render and commit only regenerated public WebP previews.

Run with the dev server on port 5173:
```bash
python scripts/review-template-layouts.py
PREVIEW_SCOPE=native python scripts/generate-template-previews.py
npm run build
```
Use `CHROMIUM`, `PREVIEW_URL`, and `REVIEW_DIR` to configure the Python/Playwright
local browser. The review utility defaults to native templates;
`REVIEW_SCOPE=all` allows reviewing the bundled Penpot layout geometry as well.
Rotated original layers are approximated by their unrotated bounds in the
offline audit; original overlaps are not automatically flagged as design defects.
The browser's **구도 검토** dialog uses the actual SlideCanvas with a non-destructive
projection of image/shape layers to grayscale rectangles, preserving rotations,
geometry and live text style. It works on original and native designs without
decoding photos or writing to storage. This dialog is separate from edited and
exported slides. It is not an automated aesthetic score or a design generator.

Design choices apply to new template applications. Previously saved drafts
remain intact; use the same theme's page replacement to adopt the new design.

## True photographic cutouts — native Design-tick presets (v5)

All six built-in themes (36 pages) now use independent clean photographic
sources, true alpha cutouts, or native artwork. The five v4 cutouts are retained
and 26 new transparent PNG subjects (one retained for compatibility after review) plus 14 standalone JPG photographs are
bundled under `public/presets/v5/`. The v3 Night Scrapbook scenes remain valid.
No newly created native slide references a v2 precomposited JPEG.

- **Blue Journal:** cloud, person, notebook, cup, phone, hydrangea, and laptop
  cutouts; clean sky, coastal, portrait and desk photos in independent frames.
- **Sage Story:** CRT computer, seated person and botanical sprigs; individual
  film frames, landscape, foliage and still-life photographs.
- **Bold Brand:** light bulb, headphone portrait, sunglasses sculpture and
  laptop isolated; clean night-office photo; native dimensional speech bubble.
- **Night Scrapbook:** separate hand/cup, headphone portrait, instant camera,
  alarm clock, travel documents, croissant/plate, reader and books; existing
  complete clean photographic backgrounds.
- **Orange Editorial:** four independent fashion photographs (pink outfit,
  red shoes, sunglasses, orange outfit); other pages remain native graphics.
- **Holiday Luxe:** fir branch, tree, wrapped gifts and product still life;
  separate portrait, skincare and interior photos; editable native gold
  ornaments instead of polygon-cropped photographs.

Generated subject prompts specify the original editorial mood, materials,
pose or viewing angle, full isolated object, alpha transparency with fine
edges and holes, no exterior matte, rectangle or baked sticker outline.
Scene prompts explicitly request one clean standalone photograph, no text or
graphics. The 4 remaining polygon masks are intentional torn-paper or angled
photo apertures, not object or person silhouettes. The `photoFrame` helper
reconstructs a rectangular rotated frame from the four intended corners.

Cutout frames are transparent and their adjustable border follows rendered
alpha, not a traced polygon. A contain fit preserves actual subject aspect
ratio rather than distorting the picture in its placement box. Replacing a
cutout with an opaque JPEG does not automatically remove its background;
use transparent PNG/WebP. Existing drafts continue resolving v2/v3/v4 IDs.

Native model regression: 36 pages, 90 editable text elements, 288 editable
shapes including 275 vector layers, 71 independent photo layers including
40 actual transparent cutouts, 4 intentional photo apertures. Tests decode
every distinct cutout's PNG alpha and prohibit legacy composite-backed photo
layers for new designs. In addition, geometry, editing, ratio conversion,
duplication, insertion, replacement and migration remain covered.

### Live gallery visual review and correction pass

All 36 cards were opened and inspected theme by theme in the deployed
Design-tick gallery, after photo loading. Follow-up adjustments address
the Blue Journal laptop crop and sky card, Sage Story duplicate foliage
photo, Bold Brand portrait positioning and caption, Night Scrapbook
title/clock collision and cropped travel stickers or reader caption, Orange
Editorial typographic scale, shoe silhouette and sunburst artwork, and
Holiday Luxe repeated skincare frames and product backing. The original
leg/shoe cutout remains resolvable for drafts created before this pass.

---

# 사견형 (opinion) — seven live photo-and-copy layouts

A separate gallery category opens a seven-page family: photo above body,
left inset / body right, text above bottom bleed, text left / right bleed,
staggered, sentence–photo–sentence, and full-bleed photo with readable text.
All are native editable image/text layers; the overlay has a transparent
editable SVG gradient. No added photo border, backing rectangle or shadow.
The three original generated example photographs are versioned bundled
preview media (not imported personal assets).

Default body: Pretendard 38 canvas px, 55px line pitch. Automatic layout is
stored per slide, with stable slot roles independent of remapped layer IDs.
Replacement reads the actual image dimensions. Inset frames adapt to the
source ratio; deliberate bleed variants crop without stretching. Photo
fit and focal position remain adjustable. Body geometry grows or contracts
with the unchanged copy and the canvas performs real-font fitting (floor
30px unless a smaller size was explicitly selected); arbitrarily long copy
may exceed the available region and triggers the existing overflow feedback.
For the split-text layout, both passages remain independently editable.

Replacing a photo by the frame, media drawer, or a single drop onto the
photo uses the same command; auto-match and AI set_photo also respect the
slot. Manually moving, resizing, locking or hiding an authored slot pauses
automatic layout, preventing a subsequent edit from undoing intentional
placement. The slide inspector can re-enable and reflow it. Existing drafts,
Design-tick and Penpot designs keep their original behavior.

Regression tests cover 7 variants, two canvas heights, 5 image aspect ratios
and 3 unmodified copy lengths (210 edits), safe geometry, collision rules,
persistence, fresh IDs, manual override and page insertion.
