# Changelog

All notable changes to PatternSoft will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

## [0.9.0] – 2027-01-01

### Added

- **Projector mode** (editor → More): the pattern at true size, bright on black, for cutting straight
  from a projector above the cutting table. Calibrate it once with a 10 cm (or 4 in) square: type
  what the square measures on the table, or make it bigger or smaller until it is right. Move the
  pattern by dragging or with the arrow keys, turn and flip it, show one piece at a time, choose the
  line weight and colour, and show a 10 cm grid to line up with your cutting mat.
- **How to sew it**: patterns drafted from your measurements get a **How to sew it** button in the
  editor. It lists what to buy (fabric for 112, 140 and 150 cm widths worked out from your own
  pieces, lining, rib knit, interfacing, the zip length, elastic, buttons and bias binding), suggests
  fabrics, and gives the sewing steps in order for that garment and the details you chose (zip,
  pockets, lining, fly, collar stand…). It prints on its own page.
- **Where to measure**: while you type your measurements, a figure beside them shows where that
  measurement is taken: the tape around the body for bust, waist, hip and the others, and the line
  from where to where for lengths.
- **Correct for your printer**: after printing the test square, type what it measured and
  PatternSoft works out the scale that makes up for your printer (101.5%, say), and remembers it
  for the next print.
- **A3 and Tabloid paper** (11 × 17 in) for printing at home on a large printer: fewer pages to
  tape together.
- **Finished garment measurements**: while you draft, the preview says how big the garment comes
  out, measured on the pieces themselves: bust and hip with the ease against your body (negative
  for leggings, which stretch), back or skirt length, outside leg and sleeve length.

## [0.8.1] – 2026-12-26

### Changed

- **Install census**: trousers, shorts and leggings now count as a garment (`trousers`), like every
  other block.
- **Install census**: the server now looks up your country from the IP address of the message and
  stores only the country, never the address. The privacy notice says so.

## [0.8.0] – 2026-12-26

### Added

- **Open Seamly2D and Valentina patterns**: Open now takes `.sm2d` and `.val` files. Pick the
  measurement file the pattern was made with (`.smis`, `.vit`, or the base size of a multisize
  `.smms`/`.vst`; the desktop app finds it next to the pattern by itself) and the pattern is
  drafted to those measurements: every piece comes in with its curves, seam allowance and cut
  count. The dialog says how many pieces open and which measurements are missing. Formulas,
  notches and labels stay behind, so the pieces are fixed shapes you go on editing here.
- **Install the web demo, and use it offline**: the browser demo can be installed like an app
  (Chrome, Edge, Chromebooks and Android offer **Install in browser**; on an iPad use Share → Add to
  Home Screen) and opens without an internet connection, garments, templates and fabrics included.
- **Windows on ARM**: native builds for Snapdragon and other ARM laptops
  (`PatternSoft_X.Y.Z_arm64-setup.exe` and a portable exe), faster than the x64 build under
  emulation. The update check offers ARM computers the ARM build.
- **Install updates from inside the app**: "Install and restart" in the update dialog downloads
  the new version, checks its signature, installs it and restarts, keeping your patterns and
  settings. It waits until open patterns are saved. Works for the Windows installer, macOS and
  the Linux AppImage, .deb and .rpm; the portable Windows exe keeps the download button. It starts
  with the first release after this one.
- **Interface size** (Settings → Appearance, desktop app): make text, buttons and panels 80 % to
  150 % of their normal size. Printed patterns keep their real size.
- **Snap sound** (Settings → Drawing, off by default): a soft tick when the pointer snaps to a
  point.
- **Arch Linux package**: `packaging/aur/` has a `patternsoft-bin` PKGBUILD for the AUR, made by
  `npm run packaging` with the other package-manager manifests.

## [0.7.2] – 2026-12-26

### Fixed

- **App icon**: 0.7.1 installed with a blank icon on Windows, macOS and Linux. The new
  tape-measure logo now shows as the app icon, in the taskbar, Dock and app menus.

## [0.7.1] – 2026-12-26

### Added

- **Install with Scoop or Homebrew**: `scoop bucket add drytrix https://github.com/DRYTRIX/scoop-bucket`
  then `scoop install drytrix/patternsoft` on Windows, `brew install --cask drytrix/tap/patternsoft`
  on macOS. Both pick up new releases by themselves.

### Changed

- **New logo**: a tape measure rolled into a "P", in the app's teal on pattern paper. It replaces
  the old blue outline everywhere: the app icon on Windows, macOS and Linux, the title bar, the
  web demo's favicon, the README and the social preview.

### Fixed

- The code signing policy no longer says the Windows builds are signed: they aren't yet.

## [0.7.0] – 2026-12-25

### Added

- **PatternSoft in Spanish**: pick Español in Settings, or let PatternSoft follow the system
  language. Printouts and PDFs are translated too.
- **Tutorial**: [Your first pattern](docs/tutorial-first-skirt.md) drafts, checks and prints an
  A-line skirt step by step, with screenshots.
- **US sizes** next to EU and UK sizes: standard sizes now read like "EU 40 · UK 12 · US 8" (women's
  sizes, EU 34 = UK 6 = US 2 up to EU 54 = UK 26 = US 22).
- **Import measurements from FreeSewing**: My measurements reads a FreeSewing measurements set
  (the JSON or YAML that freesewing.org offers, or an account data export). Bust, high bust,
  waist, hip, neck, waist to hip, body rise, upper arm, wrist and arm length are taken; the rest
  is listed as not used.
- **Tote bag** and **envelope cushion cover** in Make a shape. The tote bag body can have a
  boxed bottom (corner squares cut out by half the depth) and a deeper hem at the top. The cushion
  cover makes the front (cut 1) or the two overlapping back pieces (cut 2), hemmed on the opening.
- **Web demo**: try PatternSoft in the browser at <https://drytrix.github.io/PatternSoft/>, with
  nothing to install. A banner says that work is kept in that browser and links to the desktop
  app. It is published from `develop` by a new GitHub Pages workflow.
- **Package manager manifests** for Flathub, winget, Scoop and a Homebrew cask, in `packaging/`.
  `npm run packaging` writes them from a published release; `packaging/README.md` says where to
  submit each one.

### Changed

- **The Mac apps are signed ad hoc**, so macOS no longer reports a downloaded app as damaged.
  They are not notarized yet; the README and the release notes say how to open them the first
  time (System Settings → Privacy & Security → Open Anyway), and point to the web demo.
- **Docs folder tidied**: design documents are in `docs/design/`, release and signing guides in
  `docs/maintainers/`, and outdated planning documents were removed (they are in the git history).
- **Dependencies**: TypeScript 6.0, Vite 8.4.5, three.js 0.188, typescript-eslint 8.77, tokio 1.55,
  svgpath 2.7.3 and Node 26 type definitions. The release workflow uses tauri-action 1 and the
  SignPath action 3.

### Fixed

- **Translations reviewed**: German now says "du" everywhere, as the rest of the app does (the
  privacy notice, web demo banner, support line and tote bag description said "Sie"), with
  "Bausch" for puff and "Knipsmarke" for the notch at the top of a sleeve. French says "marge
  de couture" and "marge d'ourlet" throughout.
- The **Material** panel now shows fabric names in Dutch, French and German in both the fabric
  picker and **Similar fabrics**. Tests check both lists, custom names and the translations for
  every fabric in the library.

## [0.6.0] – 2026-12-18

### Added

- **PatternSoft in Dutch, French and German**: pick the language in Settings (or follow the
  system). Everything is translated: menus, dialogs, hints, piece and seam names, the notes on the
  pieces, warnings, and the printed PDF and tech pack. Names the app makes from others (a facing,
  a lining, a copy) translate too, and lengths are written with a decimal comma (2,5 cm). Typing
  either 2,5 or 2.5 works. DXF files stay in English, for the cutting machines and CAD programs that
  read them.
- **Raglan T-shirt and raglan sweatshirt**: sleeves that run up to the neckline in a slanted seam,
  drafted so each raglan seam is as long as the body's, front and back. The 3D view shows the
  sleeves over the shoulders and the raglan seams.
- **More garment details**, each shown in the 3D view:
  - a **shirt collar on a stand**: a stand that buttons at the front and a collar sewn into it,
    with notches at the centre back, shoulders and centre front. In 3D the stand closes at the top
    button and the collar points spread over it;
  - **sleeve plackets** on the shirt: the slit marked on the sleeve, and the placket strip;
  - a **lining** for straight, A-line and gored skirts and for dresses: the body pieces again,
    2.5 cm shorter with a narrow hem, in their own Lining group;
  - **patch pockets** on the front of straight, A-line and pull-on skirts, their places marked;
  - **welt back pockets** on trousers and shorts: the opening marked, with the welt and the
    pocket bag.
- **Linux on ARM64**: an AppImage, .deb and .rpm for 64-bit ARM (aarch64) alongside the x64 ones.
- **More sizes: EU 34 to EU 54** (UK 6 to 26). Start someone's measurements from any of them,
  add them to a drafted pattern, or get all eleven in a multi-size pattern. Every garment is
  checked to draft cleanly in every size.
- In the **Sizes** view every size now looks different: after the first five colours, sizes are
  drawn dashed and then dotted, in the pieces and in the legend.
- **Measurement files**: import a person's measurements from a Seamly2D or Valentina file
  (`.smis`, `.vit`) or a CSV table in My measurements, and export them as a `.vit` file or a CSV.
  The import says which measurements the file had, which were taken from the standard size, and
  what it did not use.
- **A privacy notice on first start**: it says what the anonymous usage statistics and the update
  check send, and can turn either off. Nothing is sent until it is closed.
- **Release signing, ready to switch on**: the release workflow signs and notarizes the Mac apps
  once Apple Developer ID secrets are added, and signs the Windows installers and portable exe
  through SignPath once its project is set up. See `docs/code-signing.md`.

### Changed

- **Faster start-up**: the app loads the home screen first and fetches the editor, the 3D view and
  the export code when you first need them; each language is loaded only when picked.
- **"Make a shape" in a parametric pattern**: generated shapes (circle skirt, flounce, cuff…) in a
  piece's timeline now regenerate from formulas, per size, so they grade like any other piece.
- Release builds make both macOS installers (Apple silicon and Intel) one after the other on the
  same runner, so a busy macOS queue no longer fails the release.
- The help counts the garments from the library instead of a fixed number.
- Dependencies updated: Tauri 2.13, React 19.3, three.js 0.187, pdf.js 6, rusqlite 0.44, axum 0.8 and
  others; the tools behind the scenes move to Vite 8, ESLint 10 and Vitest 5.
- Docs: a new README with screenshots, issue and pull request templates, a security policy, a
  code of conduct and a docs index; the roadmap status, the parametric model, the release
  checklist and the comparison with similar tools are brought up to date.

## [0.5.0] – 2026-12-16

### Added

- **3D view on a dress form**: a new **3D view** button next to Check pattern shows the garment on
  a dress form made to the size on screen. Skirts flare and fold by their real hem width, gathered
  and elastic waists show fine gathers, wrap skirts count their overlap once, and circle skirts hang
  in deep folds with the hands resting beside them. Trousers and leggings follow the seat, and a
  front cut longer than the back no longer pulls the hem in. A dress's skirt hangs from the waist
  seam at its own width. Set-in sleeves bend smoothly at the elbow, kimono sleeves grow out of the
  shoulder, neckbands, collars and hoods follow the neckline round in one piece, and bands, cuffs,
  pockets and buttons are shown too. You can turn it to the front, side or
  back, look close up or at the whole figure, pick a fabric colour, hide the form, and export it
  as OBJ. It replaces the experimental flat-piece preview.
- **Darts that work like a pattern maker's**:
  - Clicking a dart opens a **Dart** card where you set its width, length, position along the edge,
    tilt, and which way it is pressed.
  - The cutting line now gets the proper dart cap (the shape the allowance takes when the dart is
    sewn and pressed), so the edge sews up straight.
  - **Move dart…** pivots the dart to anywhere on the outline (the shoulder, the armhole, the
    neckline…) with the same shaping, keeping the seams matched.
- **Printing every size you need**:
  - Pick several sizes in Print & export and they print nested on the same pages. Each size has its
    own colour and line style, with a legend on every page and fabric amounts per size on the
    cover.
  - **How to tape the pages together**: a page map with trim edges, page order and join arrows, and
    which pages each piece is on.
  - **How to lay out the fabric**: the pieces laid on 112 and 150 cm fabric (45″ and 60″), with the fold and
    the selvedges marked.
- **Zips, pockets and other details on the garments**: drafting from measurements now has a
  **Details** section, and the pieces come marked up for sewing:
  - an invisible zip in the centre back, with a stop notch;
  - a fly-front zip on trousers, with a fly shield;
  - side-seam pockets with pocket bags;
  - belt loops;
  - a chest pocket on the shirt;
  - a kangaroo pocket on the hoodie.
- **Detail pieces in the picker**: cuffs, a button placket, a Peter Pan collar, a gusset, belt
  loops, a kangaroo pocket and a hood. You make them to your own numbers, and the collar and hood
  fit your neckline.

- **Five more garments to draft from your measurements**, grouped in the garment list as Skirts,
  Tops & bodices and Dresses:
  - **Gathered skirt**: two rectangles gathered into a waistband (twice the waist, never less than
    the hip plus room to walk), back zip.
  - **Half-circle skirt**: quarter-circle front (on the fold) and back (centre back seam for the
    zip), so it fits on 140–150 cm fabric; narrow hem allowance for the curved hem.
  - **Shell top**: the bodice with more ease, no waist darts and the side seams carried below
    the hip, keeping the bust dart; the back has a centre seam for a zip or buttons.
  - **Top with sleeves**: the shell top with set-in sleeves drafted to fit its armhole.
  - **Gathered dress**: the fitted bodice and sleeve over a gathered skirt.

  Like the others, they grade to more sizes and follow "Measurements…".

- **Thirteen more garments, 23 in all**, with **Trousers** as a new category:
  - **Skirts**:
    - **Full circle skirt**: cut in eight panels so it fits on 150 cm fabric.
    - **Pull-on skirt**: elastic casing, no zip.
    - **Six-gore skirt**: shaped by its seams, no darts.
  - **Tops**:
    - **T-shirt** and **Long-sleeve T-shirt**: knit, no darts, a rib neckband cut 85 % of the
      neckline, and sleeve caps with no ease.
    - **Tank top**.
    - **Kimono top**: a boxy woven top with grown-on sleeves.
  - **Dresses**:
    - **Shift dress**.
    - **T-shirt dress**.
    - **Circle-skirt dress**: the skirt waist is cut to the bodice waist exactly.
  - **Trousers**:
    - **Trousers**: straight leg, darts, waistband and a side zip.
    - **Pull-on trousers**.
    - **Shorts**.

    The back leg is tuned so its side seam and inside leg are exactly as long as the front's.
- **Five more garments, 28 in all**:
  - **Button-up shirt**: a button stand with buttonholes, a one-piece collar cut to the
    neckline, and long sleeves with buttoned cuffs. Collar and cuffs are interfaced.
  - **Sweatshirt**: roomy knit, with rib cuffs, a rib hem band and a neckband.
  - **Hoodie**: the sweatshirt with a two-piece hood whose neck edge is exactly half the
    neckline.
  - **Leggings**: stretch knit with negative ease and an elastic waist.
  - **Wrap skirt**: fronts that cross over, a back on the fold, a waistband and ties.
- **Filter chips** above the garment list in "Draft from your measurements": All, Skirts, Tops,
  Dresses, Trousers.
- **Two new measurements for trousers**: body rise (waist to chair seat, sitting) and waist to
  ankle. Saved profiles get standard values until you measure.
- The home page features the A-line skirt, the T-shirt and the trousers. In the template picker,
  the old fixed-size SVG templates for trousers, the shift dress and the quarter-circle skirt
  give way to the drafted garments, and searching "dress" or "trousers" finds the whole category.

### Fixed

- **The window's close button works**: clicking it did nothing, because the app was not
  allowed to close its own window. It now closes, or asks first if a pattern has unsaved changes
  ([#7](https://github.com/DRYTRIX/PatternSoft/issues/7)).
- **Linux AppImage opens with a blank window on newer systems** (Arch, CachyOS and others, with
  `EGL_BAD_PARAMETER` in the terminal): the AppImage no longer bundles its own Wayland libraries
  and uses the system's ([#6](https://github.com/DRYTRIX/PatternSoft/issues/6)).
- "Draft from your measurements" opened from a home-page card now scrolls the garment list to
  that garment.
- "Opening…" could not find the centre back seam on a shell top's back: its centre line was
  bent slightly at the neck.
- Usage statistics: the new tops and dresses count as bodices, sleeves and dresses. Trousers are
  not counted yet: the census has no value for them.
- Template picker: when a search hid the selected item, the preview kept showing it. The first
  item still shown is selected now.
- Cutting layout: pieces that are not cut on the fold no longer touch the fold line. One touching
  it would be cut joined to its mirror copy.
- A short sleeve's cap could not be drafted to the armhole: the cap height was limited by the
  sleeve length.
- "Change measurements" read "The shorts is drafted again"; it now names the pattern ("The shorts
  pattern is drafted again").

## [0.4.2] – 2026-12-12

### Added

- **Facings**: "Facing…" on a piece makes a neck, armhole, hem or all-in-one facing. Click the
  edges to face and choose a width. The facing copies the edge exactly (curves and notches
  included), its ends run along the neighbouring seams, it is cut on the fold when the piece is,
  and its free inner edge has no seam allowance. Darts on the faced edge are folded out of the
  facing, as they are sewn closed in the garment. On a pattern with several sizes the facing is
  graded to every size. When you change the measurements, facings follow the pieces they were made
  from, and waistbands and bindings follow the waist and neckline.
- **Button and zip openings**: "Opening…" on a piece cut on the fold turns the fold into an opening.
  For buttons you choose the button size, how many and where the first and last go; the
  piece gets a button extension, a CF line and buttonholes. For a zip the fold becomes a seam,
  with a notch where the zip ends. The piece is cut twice afterwards, and every size follows.
  A back with a straight centre back seam can take a zip (or buttons) there too.
- **Interfacing on the cutting list**: each piece can say how many to cut from interfacing. It
  shows on the piece ("Cut 1 on fold + 1 interfacing"), in the piece list, on printed and
  exported patterns, and on the cutting list. New facings and waistbands come with it filled in.
  The cutting layout and the printed cover page say how much interfacing to buy.
- Waistbands made with "Make a shape" have their fold line, grainline and edge names.
- **Add a piece to the open pattern**: "+ New" in the pieces list now offers a waistband, bias
  binding, patch pocket, in-seam pocket, flounce, simple sleeve or circle skirt, or drawing your
  own. A waistband comes sized to the pattern's waist seam (darts closed, plus the button overlap)
  and binding to its neckline, and on a pattern with several sizes it is graded to fit each size.
- **Add fullness** (Piece panel): flare a skirt or a sleeve (the hem gets wider, the waist stays:
  slashed and spread at the hem, pivoting at the top, with the top edge trued into a smooth curve),
  puff it (the top gets wider for gathering and the hem stays: puff sleeves, gathered yokes),
  or spread a piece evenly for gathers (×1.5 to ×3; the darts go, the gathers replace them). The
  fold or centre seam stays put, the matching front or back can change at the same time, and
  pieces beside it move over.
- DXF files carry each piece's name, how many to cut, its size and its notes as text (ASTM layer 15,
  or TEXT), so a plotter or cutting program shows them.
- Command palette: "Add a piece…", "Make a facing for this piece…" and "Buttons or zip on this
  piece…".
- **Better pockets**: a patch pocket with rounded corners and a fold-over top, and a real in-seam
  pocket bag with notches marking the hand opening (also in "Make a shape").
- Drafted pieces now know their edges by name (Neckline, Shoulder seam, Armhole, Hem…).
- **Change measurements after drafting**: "Measurements…" above the canvas (or "Change
  measurements" in the command search) lets you type new numbers for a pattern drafted from your
  measurements. The pattern is redrafted with a live preview, and what you changed by hand (a longer
  hem, moved notches, reshaped curves, pieces moved on the sheet) is kept. Other sizes are graded
  again, and your saved measurements can be updated at the same time. Ctrl+Z undoes it.
- **New version notice**: once a day the desktop app looks at PatternSoft's public release page and
  tells you when a newer version is out, with a small notice and an "Update" button in the top bar.
  "What's new" shows the notes of every release you missed and downloads the right installer for
  your computer (Windows installer or portable, Apple silicon or Intel Mac, deb, rpm or AppImage).
  You can skip a version, check by hand under Settings → About or with "Check for updates" in the
  command search, or turn automatic checks off. Nothing about you is sent.

### Changed

- **Faster start-up**: the app's start-up script is about a third of its old size (797 kB instead
  of 2.3 MB). The 3D preview, PDF export, PDF tracing and zip backups now load the first time
  they are used.

### Fixed

- Bias strips had their grainline straight across; it now runs at 45°, so the cutting layout lays
  them on the bias.
- "Make a shape" said the size it showed included seam allowance; it doesn't.
- **Exported file names lost their capital letters and digits**: "Darted dress — Me" was saved as
  "_arted dress — _e.pdf". File names now keep what you typed, and only characters that aren't
  allowed in file names are replaced.
- Delete could act on a previously selected notch instead of the one just selected, and Ctrl+P
  could use an outdated list of visible pieces.

## [0.4.1] – 2026-12-12

### Added

- **Anonymous usage statistics**, the same install census as TimeTracker and the Jullix
  integration: a random install ID, the app version, OS, units, a rough pattern count and which
  garments, exports and tools were used in the last 30 days. Never patterns, measurements or file
  names. On by default in the desktop app; turn it off under Settings → Privacy. Details in
  [docs/privacy.md](docs/privacy.md).

## [0.4.0] – 2026-12-12

### Added

- **Draft from your measurements**: bodice, straight skirt, sleeve and darted dress drafted from one
  set of body measurements, with standard sizes graded and nested at centre front/back, a full bust
  adjustment, a "My measurements" page, and a new home page to start from.
- **Seams that sew together**: the Check tab compares matching seams (side, shoulder, dress waist)
  in every size, darts closed, and warns when one side is longer — e.g. after lengthening only the
  skirt front.
- **Cutting layout**: fabric width and fold options, grain-aware arranging, arrow-key nudging (Shift
  for more), `R` to turn, `Esc` to let go, click on empty fabric to deselect; stacks vertically on
  narrow windows.
- **Command palette**: ranked search over labels and keywords, plus tools, views, units, light/dark
  and sizes commands.
- Library: rename, notes and folder in one dialog, and "Make a copy".
- Lengths can be typed in cm, mm or inches, including fractions (`1 1/2"`).
- Trace a photo or PDF from the editor's More menu, with calibration that scales about the line.
- Releases are now built for Windows, macOS (Apple silicon and Intel) and Linux (.deb, .rpm,
  AppImage), with SHA-256 checksums; `npm run release:prepare -- X.Y.Z` cuts the changelog and
  bumps every version file.

### Fixed

- **PDF export drew no lines** (paths were flipped twice). Pages now show a solid cutting line, a
  dashed stitching line, darts, internal lines, notes and double-headed grainlines.
- **DXF and HPGL output was mirrored** top to bottom. DXF gains an internal-lines layer for darts.
- The darted dress's bodice waist was ~1.2 cm longer than its skirt waist in every size.
- Tech pack thumbnails were misplaced, and emoji or ½ in names broke PDF export.
- 3D preview showed pieces upside down, framed poorly, and ignored Escape.
- Piece labels on the preview and cutting layout no longer cross grainlines or darts.
- Measurement Manager: a set created while the list was still loading could vanish from the list.
- Name dialogs could swallow the first characters typed: the field selected its text a moment
  after opening, so the next key replaced what was already typed.

### Added

- **Opt-in upgrade to the new parametric model**: opening a visual pattern saved in today's format
  now offers a one-time "Track this pattern's parametric formulas?" prompt (Visual editor).
  Declining just dismisses it — nothing changes, and it won't ask again for that pattern. Confirming
  backs up the current version to Version History first, then every subsequent save additionally
  stores a derived, formula-based mirror of the pattern (`services/parametricEngine.ts`,
  `services/parametricMigration.ts`) alongside the drawing you already see and edit, which is
  unaffected either way — this only prepares pattern files for future parametric editing (see
  `docs/PARAMETRIC_MODEL.md`).
- **Overlap highlight on the Layout canvas**: `services/layout/collision.ts`'s overlap detection
  already recomputed live while dragging, but the only feedback was a text banner above the sheet.
  Overlapping pieces are now also outlined and filled in the error color directly on the canvas,
  both mid-drag and after release.
- **Undocumented keyboard shortcuts added to Help**: the Visual editor's Walk seam (`W`), Annotate
  (`T`), Rectangle (`R`), and Constrained point (`D`) tools have had working hotkeys for a while but
  were never listed in Help (`?`) → Shortcuts; `M`'s dual behavior (flip vs. measure, depending on
  whether the active piece already has points) is now called out there too.

### Fixed

- **SVG import silently dropped unsupported path commands**: `svgImport.ts` skipped any path
  command outside M/L/H/V/C/S/Q/T/A/Z with no signal to the user, so an import could quietly lose
  part of a shape. `svgStringToPieces` now reports whether this happened, and both Visual editor
  import flows surface a non-blocking warning instead of importing an incomplete shape silently.

- **Segment-intersection sign bug**: `visualEngine.ts`'s `segmentSegmentIntersect` (used by
  self-intersection/seam-allowance-collapse validation) and `snapEngine.ts`'s independently
  duplicated `lineLineIntersection` (used by canvas intersection-snapping) both computed their `u`
  parameter from `(a1-b1)` instead of `(b1-a1)` — inconsistent with `t`'s numerator, and wrong per
  the standard 2D segment-intersection derivation. This silently missed genuine crossings (verified:
  even a simple perpendicular cross was missed) in both "Validate for Production" and the intersection
  snap tool. Found while adding the test coverage `validation.ts`/`snapEngine.ts` never had; both
  fixed and regression-tested (`segmentSegmentIntersect.test.ts`, `snapEngine.test.ts`).
- **Tech pack PDF silently dropped rows**: the BOM and POM tables in `techPackPdf.ts` just stopped
  drawing once a page filled instead of paginating, so a style with more pieces/sizes than fit on one
  page shipped an incomplete tech pack with no indication rows were missing. Both tables now paginate.
- **Grain-locked pieces could still be auto-rotated/mirrored**: `PatternPiece.grainLineLocked` was
  never read by `autoNest.ts` — a piece marked "must stay on-grain" could be silently rotated
  90°/270° or mirrored by the layout's global rotation/mirror options. Auto-nest now restricts a
  grain-locked piece to 0°/180° and never mirrors it.
- **Dark theme text-muted contrast**: `.dark`'s `--color-text-muted` reused the light theme's
  `--color-gray-500`, which is only ~3.7:1 against the dark surface color — below WCAG AA's 4.5:1
  for normal text. Now uses the lighter gray `dark-dim` already used (~7.3:1).
- **Heads-up numeric input ignored the display-unit setting**: typing a length into the line tool's
  heads-up input (`HeadsUpInput.tsx`) was always interpreted as millimeters regardless of the
  Settings unit preference — the one numeric input in `VisualView.tsx` that skipped the
  `unitToMm`/`mmToUnit` conversion every other numeric field already used.

### Added

- **Dart rotation tool**: darts could be placed but never repositioned. Added a "Rotate dart…"
  action (Inspector, next to "Remove selected dart"): pick a pivot point, then a target boundary
  point, and the dart's anchor rotates around the pivot and snaps onto the nearest point of the
  piece boundary (`visualEngine.ts`'s new `rotateDart`). This is a v1 "reposition" operation — darts
  remain a decorative overlay on an unmodified boundary, not the textbook boundary-cutting dart
  transfer, which would need a larger data-model change.
- **Formula/grade-rule functions**: `expr.ts` (the hand-rolled, `eval`-free expression evaluator
  behind grade rules and measurement formulas) supported only `+ - * /`. Added `sqrt`, `abs`, `sin`,
  `cos` (degrees), `min`, `max`, `pow` via a small fixed dispatch table, so formulas like
  `sqrt(pow(waist,2)+pow(hip,2))` are now expressible without pre-computing values outside the app.
- **Layout overlap warning**: manually dragging pieces in Layout mode could leave them overlapping
  with no indication before export. A new `services/layout/collision.ts` (`polygonsOverlap`,
  `findOverlappingPieces`) now drives a warning banner ("N piece(s) overlap") whenever the current
  placement has any.
- **Better auto-nest packing**: `autoNestBottomLeft` used one fixed sort order (longest side first).
  Added `autoNestBest`, which tries that plus area/height/width-descending orders and keeps whichever
  packs into the shortest used sheet height — LayoutView now uses it.

### Changed

- **Export presets** now use the same durable Tauri+SQLite → IndexedDB → localStorage store every
  other saved entity (patterns, blocks, measurement sets, version history) uses, instead of being the
  one remaining feature backed by raw `localStorage` (lost on browser data clear in the desktop app).
- **PS export** collapsed into EPS as a single "EPS / PostScript" option — `exportPsFromPieces` was
  byte-for-byte EPS output with a swapped header comment, not a real second format.
- **Mirror/flip** consolidated: the Visual editor had two independent, separately-written
  implementations of the same mirror transform (an instant "Flip ↔/↕" pair and a confirm-gated
  "Mirror ↔/↕" pair). Extracted one `mirrorPiece` into `visualEngine.ts` and removed the redundant
  confirm-gated buttons, keeping the instant ones (consistent with rotate, which has no confirm step
  either — undo history is the safety net).
- **Command palette** now traps focus while open (Tab/Shift+Tab cycle within it) instead of letting
  it escape to the page behind — it already had Escape-to-close and `role="dialog"`/`aria-modal`.
- Began breaking up `VisualView.tsx` (5,700+ lines): extracted the Material/fabric panel, the
  "Save as block"/"Insert block" controls, and the piece rotate/flip button row into
  `src/components/Panels/`, each with its own tests. The drafting-tool state machine, snapping,
  undo/redo, and canvas rendering are untouched — this is an extraction pass, not a rewrite.

### Removed

- Dead `SeamComment`/`ReviewStatus` types and the unused `VisualProject.seamComments`/`reviewStatus`
  fields — scaffolding for a Q4 roadmap "collaboration/review comments" item that was never
  implemented against (the actively-used `Seam`/`SeamRef` types for seam-matching/drape are unrelated
  and untouched).

### Fixed

- **Seam allowance edits could silently do nothing** (found while normalizing terminology, not
  originally reported): `VisualView.tsx`'s own Construction panel and per-segment override wrote
  exclusively to the deprecated `piece.seamAllowanceMm`/`segmentSeamAllowances` fields, while
  `PropertiesPanelContent.tsx`'s equivalent controls wrote to the newer typed `piece.seamAllowance`
  field, which takes precedence for rendering/export once set. Once a piece had ever been touched
  through the Properties tab, VisualView's own seam-allowance controls kept working visually but
  had no effect on the exported/rendered outline. Migrated VisualView's controls onto the same
  typed field (via the existing `getEffectiveSeamAllowance` helper) so both surfaces agree on one
  source of truth. Also fixed `pieceToSvgString` (thumbnail generation) and the "Duplicate piece"
  action, which had the same deprecated-field-only blind spot. Regression-tested in
  `seamAllowanceConsistency.test.ts`.
- **Silent data-loss-look-alike on a Tauri database failure**: `repository.ts`'s `listPatterns`/
  `getPattern` and the generic `localStore.ts` (backing Measurement Manager, block library, and
  version history) caught _any_ error from the desktop SQLite path and silently fell back to
  browser storage — making a corrupted database indistinguishable from "you have no patterns yet."
  Since `isTauri()` being true means a real database is expected, these now let a genuine failure
  propagate to the caller's existing error handling instead of masking it.
- **Seam allowance terminology** normalized across the Inspector ("Seam allowance (this segment)"
  everywhere, matching the underlying `perSegment` field name, instead of a mix of "this edge,"
  "this segment," and inconsistent unit suffixes).

### Added

- **Autosave**: `SaveContext` now saves the active document ~60s after it becomes dirty (reusing
  the existing save handler, silenced so it doesn't toast on every tick) instead of only saving on
  an explicit Ctrl+S.
- **Unsaved-changes guard**: closing a dirty document's tab, quitting the desktop app, or closing
  the browser tab now asks for confirmation (with a "Save and close" option for the tab-close case)
  instead of silently discarding edits. Scoped to the currently active document, since `dirty` is
  only tracked per-active-document today, not per open tab.
- **Database backup-before-write**: the desktop SQLite file is copied to a single rotating `.bak`
  slot before each save/delete, so a write interrupted by a crash or power loss doesn't leave the
  only copy of the user's data corrupted.
- **Crash and error logging**: a Rust panic hook and `tauri-plugin-log` now write to the app's log
  directory (previously nothing — `windows_subsystem = "windows"` hides the console, so a crash
  left zero trace). A new top-level `AppErrorBoundary` (previously only the canvas pane had one)
  catches any other React error, shows a reload screen instead of a blank page, and persists the
  error into the same log via a new `ps_log_client_error` command.
- **About section** (Settings): shows the running version (via `@tauri-apps/api/app`'s
  `getVersion()`, or a Vite-injected build-time constant in the web build), license, and a GitHub
  link — previously nothing in the UI showed this at all.
- **Back up all patterns** (Settings): one-click full-library export reusing the same
  `exportBulkPatterns` the repository's manual multi-select export already used.
- License and package metadata: added a root `LICENSE` (MIT), filled in `package.json`/
  `Cargo.toml`/`tauri.conf.json`'s previously-empty author/license/homepage/repository fields, and
  rewrote `README.md` to lead with an end-user description instead of only developer setup steps.
- Command palette and Help now mention the Local API server, HPGL export, version history, and the
  Measurement Manager — previously invisible to anyone who hadn't already found them by exploring
  their own toolbar buttons.

### Removed

- **i18n scaffolding removed** — `react-i18next`/`i18next` and `src/i18n/` translated only ~10
  strings each across en/nl/de/fr while the rest of the app was hardcoded English; the language
  picker (Settings) promised languages it didn't actually provide (its own option labels admitted
  "(fallback)"). Stripped to plain English strings rather than leaving a picker that overpromises.

- **FreeSewing integration removed entirely** — the `@freesewing/collection`, `@freesewing/config`,
  `@freesewing/core`, and `@freesewing/florence` dependencies, `views/ParametricView.tsx`, the
  `'parametric'` document/pattern-record type, and everything built only for it
  (`services/parametric.ts`, `services/svgSanitize.ts`, `services/measurements/csv.ts`,
  `services/measurements/standardPresets.ts`, the ambient `@freesewing/*` type shims). The
  FreeSewing→pieces import path was genuinely broken, not just unwanted: `svgImport.ts`'s
  `extractAllPathDs` regexed every `<path>` out of FreeSewing's SVG with no transform resolution and
  no class filtering, so a real 4-piece garment produced ~45 "pieces" once grainline arrows, notch
  markers, hidden construction guides, and ruler glyphs were all extracted identically to the real
  pieces alongside them. Rather than rewrite that pipeline, the product direction moved away from
  depending on FreeSewing — drafting now happens only via the Visual editor (manual/block-based) and
  Formula view (measurement-driven, unaffected by this change). `FirstPatternTutorialModal` rewritten
  to walk the Visual/block/Formula flow instead of the removed design-picker flow. Cuts the production
  bundle from ~3.8 MB to ~2.2 MB and removes 87 transitive npm packages.

### Changed

- **Layout is now a mode of the Visual editor** (Draft/Detail/Grade/**Layout**), not a separate
  document opened via a menu item — closes the last structural item on the UI audit's fix list.
  `LayoutView`'s own contract is unchanged (it still takes a `PatternRecord`); `VisualView`
  synthesizes one from its live `pieces`/`grading` the same way "Send to Layout" already did,
  instead of opening a new document tab. `canvasViewMode` (and the version-history drawer's open
  state) moved from `VisualView` local state into `InspectorSlotsContext` so the global
  `QuickAccessBar`/command palette can switch modes and select the right undo stack
  (`docUndo`/`layoutUndoRedo`) without a document-type change to key off. Fixes a would-be
  regression along the way: Undo/Redo in the global bar now correctly follows `canvasViewMode`
  instead of `activeDocument.type`, which no longer changes when entering Layout.
- **Version history moved out of the Inspector into a drawer** (`QuickAccessBar` → History),
  opened from the global bar instead of living inside the "Piece" Inspector tab — it's a per-pattern
  timeline, not a property of the current selection, per the UI audit. "Save as block"/"Insert
  block" stay inline (they're two compact actions in the existing piece toolbar, not the sprawling
  library section the audit pictured — confirmed by reading the actual component before moving
  anything, not assumed from the audit text alone).
- **A second semantic color** (`--color-computed`, `#7C5CBF`) marks values driven by a formula
  reference, grade rule, or fabric-substitute suggestion — Formula view's point-to-point-referenced
  coordinates, VisualView's per-rule grading breakdown, and fabric-substitute suggested names all
  render in it now, distinguishing "the app derived this" from "you typed this."
- **Grading canvas dependency highlighting**: selecting a graded point now rings every other point
  bound to the same grade rule(s) on the canvas (`getPointsSharingRules` in `gradingRules.ts`) — the
  grading analog of Formula view's existing point-reference highlighting, since grade rules bind
  directly to points rather than chaining point-to-point.
- **Grading debugger visual hierarchy**: each rule's contribution in the per-point breakdown now gets
  a colored left border and the new computed-value color, instead of rendering at the same plain
  muted weight as everything around it.
- **ExportDialog progressive disclosure**: the Seam allowance/Grainlines/Notches/Piece labels
  checkboxes now only appear for formats that actually read them — confirmed against each exporter's
  real parameters, not assumed: OBJ, PS, and tech-pack take none of the four; HPGL takes three
  (no piece labels); DXF (CLO3D) forces all three on and hides the checkboxes since they're not
  user-controlled for that format.

### Added

- Shared bezier/arc geometry module (`services/geometry/flatten.ts`), consolidating five
  independent implementations previously duplicated across `dxfExport.ts`, `export/pdf.ts`,
  `export/ps.ts`, `export/obj.ts`, and `pieceRendering.ts`.
- jsdom + React Testing Library for real component tests (previously UI components only had
  "exports a function" smoke tests); `npm test` now runs in CI.
- Rust-side outbound HTTP client (`src-tauri/src/net.rs`) and an optional local API server
  (`src-tauri/src/api_server.rs`, off by default, bearer-token gated, bound to 127.0.0.1 only)
  as shared foundations for future AI-integration and PLM/API workstreams.
- Nesting utilization % in Layout view now uses true polygon area instead of each piece's
  bounding-box area, which overstated fabric usage for non-rectangular pieces.
- `stringifyCsv` (measurement export, the counterpart to the existing `parseCsv` import) and
  an "Export CSV" action in Parametric view for the full size chart, not just a one-row template.
- Standard measurement presets (Parametric view) now include `seat`, `shoulderToShoulder`, and
  `shoulderSlope` across all nine sizes — previously only labeled in the UI but absent from the
  preset data itself.
- New **Measurement Manager** (Measurements button in the top bar): a standalone library of
  reusable measurement sets — named measurements plus derived-formula measurements — independent
  of any one pattern. Persisted via its own SQLite table/Rust commands (`ps_measurements_*`),
  separate from the main pattern repository. Parametric view can load a saved set as a new size
  via "Load from Measurement Manager…".
- Reactivated `services/measurementTable.ts` (previously dead code) onto `expr.ts`'s safe,
  `eval`-free expression evaluator instead of its original `new Function`-based one — formulas
  loaded from a saved measurement set can no longer execute arbitrary JS.
- New generic local-first persistence helper (`services/localStore.ts`) factoring out the
  Tauri-SQLite/IndexedDB/localStorage three-tier pattern `services/repository.ts` established for
  patterns, so future standalone record types (block libraries, grade-rule libraries, version
  history) don't each re-implement it.
- New **block library** (Visual editor, piece toolbar): "Save as block" saves the active piece's
  current shape to a personal library; "Insert block…" adds a fresh copy of a saved block as a
  new piece in any project. This is a saved geometry snapshot, not a re-parametrizable generator
  like the existing `blockGenerators/*` — editing a saved block after insertion means editing its
  points directly. Persisted independently via the same pattern as Measurement Manager.
- **Formula view** points can now reference other points' resolved coordinates (`B_x`, `A_y`, …),
  resolved in dependency order rather than table order, with circular references reported as
  errors instead of looping forever. Previously every point had to be expressed in absolute terms
  from named measurements only, with no way to position one point relative to another.
- **HP-GL (plotter) export** (`services/export/hpgl.ts`), new DXF export option alongside PDF/SVG/
  DXF/PNG/EPS/PS/OBJ. Pen assignment mirrors DXF's layer split (pattern/seam-allowance/grainline/
  notch on separate pens).
- **DXF now supports a real ASTM D6673 / AAMA numbered-layer scheme** ("Layer scheme" option next
  to DXF variant), researched against the actual standard rather than guessed: layer "1" is the
  cut boundary (the seam-allowance offset when one exists, the piece boundary otherwise), "14" the
  net/sew line, "7" grainline, "4" notches. The existing named-layer output (PATTERN/SEAM_ALLOW/
  GRAINLINE/NOTCH) is unchanged and stays the default, so nothing already relying on those names
  breaks. Both schemes now also declare `$INSUNITS` (millimeters) in the DXF header, previously
  absent regardless of scheme.
- **Grading debugger**: the point-grading panel (Visual editor) now shows each bound grade rule's
  individual dx/dy contribution for the selected size, not just their combined sum — see which
  rule actually fired versus the manual override.
- **Grade rules can be exported/imported** as a standalone JSON file (Visual editor, Grade rules
  panel) — independent of any one pattern's `GradingTable`, so a studio can build and share a
  grading-rule library. Imported rules get fresh ids and are added alongside existing rules, not
  bound to any point automatically (point bindings are pattern-specific).
- **Seam allowance can now be graded by size** (Visual editor, Grade rules panel) — optional, since
  seam allowance conventionally stays constant across sizes; bind a rule to a piece only when it
  should genuinely change (e.g. a wider allowance for plus sizes). Notch position already re-flowed
  correctly under grading as a side effect of point grading — verified, not changed.
- **Real tech pack export** ("Tech pack (PDF)" in Export): a structured bill-of-materials/cut-list
  table, a point-of-measure chart (bounding-box width/height per piece per graded size), and piece
  thumbnails. Replaces the old `specSheet.ts`, which was dead code producing only an unwired
  area/perimeter CSV.
- Consolidated the validation issue list previously duplicated between `ExportDialog.tsx` and
  `VisualView.tsx` (each had its own ad hoc rendering) onto the shared `ValidationPanel` component
  — Visual editor's validation dialog also gains keyboard navigation it didn't have before.
- **Version history** (Visual editor): every save now also takes a snapshot; a new "Version
  history" panel lists them with a live changed-piece count against the current editor state, and
  can restore or delete one. Reactivates `services/snapshotHistory.ts` (previously dead code, zero
  references) with real persistence via the same store pattern as measurement sets/blocks.

- **Fabric schema** (`services/fabricLibrary.ts`, `public/fabrics.json`) extended with weight
  (gsm), stretch index, fiber content, relative cost, and a sustainability note — previously only
  id/name/color/texture. All 15 bundled fabrics now have real, plausible values for each field.
- **AI fabric-substitution, heuristic v1** (Visual editor, Material panel): "Similar fabrics"
  suggests up to 3 alternatives ranked by weight/stretch/fiber/cost similarity, with a reason and a
  one-click "Use" action. No AI call involved — ships now on the extended schema; an AI-assisted
  mode can layer on later using the existing outbound-HTTP foundation once there's a real provider
  to call.
- **Local API server now serves real data** (Settings → Local API): `GET /patterns` and
  `GET /patterns/:id`, bearer-token gated, reading the same SQLite table the app itself uses.
  Previously only a `/health` check existed. Settings has a new panel to start/stop the server,
  rotate the token, and copy it. Off by default; writes are deliberately not exposed yet.
- **Formula view canvas dependency highlighting** (UI audit): clicking a point (on canvas or in the
  points table) highlights which other points drive it and which it drives, reusing the
  point-to-point reference links `formulaGraph.ts` already resolves for evaluation
  (`computeDependencyLinks`) but previously exposed nowhere visually. Additive only — does not
  change evaluation, resolution order, or the points/table layout.

### Fixed

- **Inspector showed stale data while editing** (UI audit, critical): `InspectorTabs`' Properties and
  Validation tabs, and `PropertiesPanelContent`'s own validation, read `activeDocument.pattern` — the
  last _saved_ record — instead of VisualView's live editing state. `VisualActionsContext` now also
  carries the live `grading` table (alongside the `pieces` it already had), and a new shared
  `useVisualValidation` hook prefers that live state, falling back to the saved record only when no
  live editor has published one. Regression-tested (`useVisualValidation.test.tsx`) by asserting live
  state wins over an intentionally-different saved snapshot.
- **`ToolStackPanel` was dead code** duplicating `EditorShell/ToolRail` byte-for-byte — confirmed via a
  full-repo search that nothing ever rendered it (all pattern-editor documents route through
  `EditorShell`'s `ToolRail` instead). Removed rather than merged, since there was nothing to reconcile.
- **No live preview on measurement change** (UI audit, critical): Parametric view's preview only
  regenerated on an explicit "Generate" click. It now re-generates ~200ms after the last change to a
  measurement, design option, or size, via a debounced effect — whichever of "one size" / "all sizes"
  was last shown stays live.
- Numeric inputs (measurements, grading deltas, seam allowance, point coordinates) now get monospace +
  tabular-figure rendering everywhere via one global CSS rule, instead of requiring `.font-mono` on
  each individual `<input type="number">` (most of which didn't have it).
- The command-palette trigger read "⌘K" as its own label in both top bars — renamed to "Commands"
  (shortcut moved into the tooltip only), matching the project's own documented tooltip convention.
- **Removed `EditorShellTopBar`** (UI audit — "5 stacked bars"): every action it offered (Undo/Redo,
  Save, Export, Print, Commands, panel toggles) was already reachable from the global `QuickAccessBar`
  one row up and/or the active document view's own toolbar (Visual's Actions menu; Layout's and
  Formula's own Export/Print/Undo/Redo buttons) — confirmed by tracing each button to the same
  underlying handler before removing it, not by inspection alone. One fewer bar, zero functionality
  lost.
- **Panel sprawl consolidated** (UI audit): VisualView's large inline right-hand column (piece list,
  material/fabric, annotations, seams, grading, grade rules, block library, version history) no longer
  renders beside the canvas as a second, unsynchronized properties surface. It's the same JSX, same
  live state and handlers — relocated via `React.createPortal` into a new "Piece" tab in
  `InspectorTabs`, using a small `InspectorSlotsContext` so the portal target survives tab switches.
  The canvas now uses the full row width instead of a fixed 70/30 split. Kiosk mode (which has no
  Inspector) is unaffected — it keeps the original inline rendering, verified by a conditional on the
  existing `inEditorShell` flag rather than a new one.
  - Along the way: `InspectorTabs`' "Layers" tab was actually a piece switcher
    (`LayersPanelContent` calls `focusPiece`), not layer management — confirmed duplicate of
    VisualView's own inline piece-switcher list. Renamed the tab "Pieces" and removed the
    now-redundant inline copy (kept only in kiosk mode, where there's no Inspector to provide it).
    VisualView's second, differently-purposed "Pieces" section (show/hide/reorder) is renamed
    "Piece order & visibility" to stop colliding with the same label.
- The last remaining pre-existing lint errors repo-wide: `LayoutView.tsx` mutated a ref during
  render (`react-hooks/refs`) instead of in an effect — moved into a `useEffect`, safe here since
  the ref is only ever read from user-triggered callbacks, never during render. `npm run lint` is
  now a CI gate (previously held back specifically because of these).

### Fixed

- `export/ps.ts` (EPS/PS) and `export/obj.ts` (3D OBJ) no longer silently drop arc segments —
  they previously fell back to a straight chord because their local flattening never handled
  `PathPoint.arc`.
- `dxfExport.ts` seam allowance now reads the current typed `piece.seamAllowance` field; it
  previously only read the deprecated `piece.seamAllowanceMm`, so DXF export silently ignored
  seam allowance set through the newer per-segment/corner-mode UI.
- `ExportDialog.tsx`: `Number(data.marginMm) ?? DEFAULT_EXPORT_PRINT_OPTIONS.marginMm` could
  never fall through to the default (`Number(undefined)` is `NaN`, not nullish) — preset
  loading could silently set an invalid margin.

## [0.3.0] – 2026-03-01

### Added

- EditorShell with tool rail and inspector tabs.
- Command palette and recent documents hook.
- AppShell, ToolButton, EmptyState; UI primitives (Button, IconButton, Input, Panel, Toast, Tooltip).
- Block measurement form, block template modal, layers panel content.
- Layout undo context; piece label utils and tests.
- Sleeve block generator and tests; measurement profile types.
- Docs: migration checklist, UX/UI specs, PR plan, style guide; samples README and export changelog.

### Changed

- App, views, dialogs, and panels updated for new shell and UX.
- Export, validation, visual engine, and piece rendering updates.

## [0.2.0] – 2026-02-25

### Added

- Tabbed help modal (Getting started, Visual editor, Shortcuts).
- Single "New document" modal: choose Visual, Parametric, or Formula; for Visual, blank or template picker.

### Changed

- Header uses icon-only logo (no wordmark text).
- Background calibration uses app units (mm/cm/in from Settings).
- Right pieces panel is scrollable; "Save to repository" moved into sidebar.

### Fixed

- App layout constrained to viewport height (canvas no longer overflows).

---

## [0.1.0] – 2025-02-22

- Initial implementation per plan (Phases 0–3).
