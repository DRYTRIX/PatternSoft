# Competitor study (January 2027)

What other pattern-making tools do well, and what PatternSoft does about it. Sources are the
products' own pages and store listings, read on 1 January 2027; prices and claims are theirs and
were not tested.

## Who else is out there

| Product | Kind | Price | What it does well |
| --- | --- | --- | --- |
| [Seamly2D](https://seamly.io) / [Valentina](https://smart-pattern.com.ua) | Open-source desktop CAD | Free | Full parametric drafting with formulas; a large base of existing patterns |
| [FreeSewing](https://freesewing.eu) | Open-source web generator | Free, donations | Dozens of designs, each with many options; sewing instructions per design; a showcase of makes; forum |
| [MPattern](https://www.mpattern.app) | Web, made to measure | One-time, optional cloud | A dress-form figure that shows how to take each measurement; US/UK/EU/JP grading; **projector mode** with a 10 cm calibration square; photographing a paper pattern on an A4 sheet to digitise it |
| [Tailornova](https://tailornova.com) | Web design studio | $29–79 a month | Combine bodices, sleeves and collars on a 3D fit model; PDF, PLT, DXF-AAMA; tech packs |
| [Lekala](https://www.lekala.co) | Made-to-measure pattern shop | About $3.95 a pattern | Six measurements plus illustrated **proportion corrections** (shoulder width, bust height, back width…); sewing instructions with every pattern; a photo contest of makes |
| [Wild Ginger PatternMaker](https://www.wildginger.com) | Windows desktop | $75–750 a module | Made to fit; Stitch Kitty generates **sewing guide sheets**; free measuring and fit support |
| [SewGrader](https://apps.apple.com/app/id6761107964) | iPhone and iPad CAD | Free, $24.99 one-time | Before drafting it states the **finished chest, sleeve length and fabric needed**; seam mismatch badges; 3D ease per zone; layout drawn on your real fabric length; **projector mode** |
| [Ourlette](https://ourlette.com) | AI plus drafting engine | Free to $39.99 a month | Photo or text to pattern; on-screen **sewing guide** with cut counts, **notions and fabric amounts for 110/140/150 cm**; A3, Tabloid, A0 and 36×48 in printing; projector file |
| [Sewing Pattern AI](https://www.sewingpatternai.com) | AI plus geometry engine | From $6 a month | 25-step instructions, notions list, "fabric to buy" from the real layout, seam checks, 75 free calculators |
| [sewingpattern.app](https://sewingpattern.app) | Chat-based pattern service | Credits | Asks only for the measurements a design needs; **corrects for your printer** from a printed test rectangle; page map, cutting layout and sewing steps in your language |
| [Bobbinhub](https://bobbinhub.com) | AI, photo to pattern | Free to $29 a month | Screenshot from Pinterest plus four measurements; assembly guide and cutting layout |
| [Seamcult](https://www.producthunt.com/products/seamcult) | Drafting through an AI assistant (MCP) | Free in early access | You ask Claude or ChatGPT to draft or alter; a geometry audit keeps it honest; change journal with rollback; shared editing |
| Sewrio, PatternCraft, SewLens, PatronIA, PatternAI | AI, photo to pattern | Various | Mostly early or credit-based; photo of a garment gives the style, measurements give the fit |
| CLO 3D, Browzwear, Gerber, Lectra, Optitex, Audaces | Industrial | $50 a month to quotes | 3D simulation, production grading and markers; overkill for home sewists |

## What the good ones have in common

1. **They tell you how to sew it.** Nearly every made-to-measure service ships step-by-step
   sewing instructions (Ourlette, Sewing Pattern AI, sewingpattern.app, Lekala, FreeSewing,
   Bobbinhub, Wild Ginger). A pattern without instructions only works for people who already
   know the order of construction.
2. **They tell you what to buy.** Fabric for the common bolt widths and a notions list (zip
   length, buttons, elastic, interfacing) before you start.
3. **Projector sewing.** MPattern, SewGrader, Ourlette and Tailornova all offer a projector mode
   or file: calibrate once, then cut straight from the projection without printing or taping.
4. **They show how to measure.** MPattern and Lekala use a figure that points to where each
   measurement is taken; text alone leaves people unsure.
5. **They fix printer scaling.** sewingpattern.app asks what the test rectangle measured and
   corrects for it; everyone else relies on "print at 100%".
6. **They say what you will get.** SewGrader states the finished chest and sleeve length (with
   ease) before drafting.
7. **AI is for the idea, geometry is for the pattern.** The credible AI tools all say the AI only
   reads the photo or request, and a drafting engine draws and checks the pieces.
   Seamcult goes further and lets an existing assistant drive the CAD through MCP.

## Where PatternSoft already stands out

- Free, open source, local, no account and no credits. Every AI service above charges per
  pattern or per month, and most need an account.
- A real CAD as well as a generator: Bézier editing, darts, grade rules, formulas, layout, DXF,
  HPGL and tech packs. Only Seamly2D, Valentina and SewGrader offer both, and none of the
  generators do.
- 30 garments drafted to your measurements with a live preview, a 3D check on a form of the same
  measurements, seam-length checks, and a fabric layout that says how much to buy.
- Opens Seamly2D and Valentina patterns, and Seamly2D, Valentina, CSV and FreeSewing measurements.
- Desktop on Windows (x64 and ARM), macOS and Linux, plus an offline web app, in five languages.

## What we are doing about the gaps

| Gap | Seen at | Status |
| --- | --- | --- |
| Sewing steps for each drafted garment, following the details chosen | 7 of the products above | Added in 0.9.0 |
| "What you need": fabric for 115, 140 and 150 cm, plus notions | Ourlette, Sewing Pattern AI, SewGrader | Added in 0.9.0 |
| Projector mode with calibration | MPattern, SewGrader, Ourlette, Tailornova | Added in 0.9.0 |
| A figure showing where each measurement is taken | MPattern, Lekala | Added in 0.9.0 |
| Printer scale correction from the measured test square | sewingpattern.app | Added in 0.9.0 |
| A3 and Tabloid paper | Ourlette | Added in 0.9.0 |
| Finished garment measurements and ease before drafting | SewGrader | Added in 0.9.0 |
| US and UK size names | MPattern, SewGrader | Already there (EU 38 · UK 10 · US 6) |
| Proportion corrections (forward shoulder, sway back, broad back…) | Lekala, FreeSewing options | Open: full bust is built in; the rest is done by hand in the editor |
| Photo of a paper pattern on a sheet of A4 for scale | MPattern, SewGrader | Open: tracing a photo works, but the scale is set by hand |
| Garment photo or description to pattern (AI) | Ourlette, Bobbinhub, Sewing Pattern AI and others | Not planned in the app: it needs a paid online service, which goes against local and free. An MCP server that lets people's own assistant drive PatternSoft, as Seamcult does, would fit better |
| Showcase of makes and a community space | FreeSewing, Lekala | Open: GitHub Discussions could host a "Show your make" category |
