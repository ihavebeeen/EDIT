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

## True photographic cutouts (Blue Journal, pages 1–2)

Do not describe a polygon clipped from a precomposited image as background
removal. On these two pages photographs now use separate, actually transparent
RGBA PNGs; the person/laptop, clouds, notebook/pen, cup and smartphone are five
independently replaceable layers. The built-in image generator regenerated each
from its original v2 photographic composition: isolate the named subject,
preserve its pose/angle, material and lighting, remove all the surrounding
graphics/photographic background, retain fine alpha edges without a matte,
old sticker outline, or canvas background. Image assets live under
`public/presets/v4/` (versioned, so existing drafts are unchanged).

A cutout frame is transparent and its adjustable border follows the displayed
image alpha, not a traced polygon. It does not automatically remove a JPEG
background upon replacement; supply a transparent PNG/WebP for that behavior.
Tests decode PNG alpha samples and verify that these layers have neither a
polygon mask nor a composite source region. Other pages retain their original
photo window masks pending individual art review; they are not certified as
background-removed cutouts.
