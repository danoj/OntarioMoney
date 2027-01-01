# Guide images: provenance

Hero photos sit behind the header band of each guide (title, tagline, byline on the picture, with a teal wash so the text stays readable). All three are free under the [Unsplash License](https://unsplash.com/license) (free to use, no permission or credit required). Each is self-hosted (no hotlinking), resized to 1600 px wide, and saved as WebP with a JPEG fallback. No visible caption is shown on the pages (Dan's choice, 2026-12-20, and the licence does not require one); this table is the provenance record. To show a credit, pass `credit` to GuideLayout.

| Guide | Files | Photo | Photographer | Source page | Licence |
|---|---|---|---|---|---|
| /rrsp/how-much-to-contribute/ | public/images/guides/rrsp-how-much.webp, .jpg | Couple looking at papers in a bright kitchen | Vitaly Gariev | https://unsplash.com/photos/couple-looking-at-papers-in-a-bright-kitchen-mTtTJE6SU78 | Unsplash License |
| /rrsp/deadline-2027-first-60-days/ | public/images/guides/rrsp-deadline.webp, .jpg | Open monthly planner on wooden desk | Eric Rothermel | https://unsplash.com/photos/open-monthly-planner-on-wooden-desk-FoKO4DpXamQ | Unsplash License |
| /rrsp/rrsp-vs-tfsa/ | public/images/guides/rrsp-vs-tfsa.webp, .jpg | Elderly couple smiling while looking at a laptop together | Vitaly Gariev | https://unsplash.com/photos/elderly-couple-smiling-while-looking-at-laptop-together-XIdcEnBVHfI | Unsplash License |
| /cost-of-living/cheapest-places-ontario/ | public/images/guides/col-cheapest.webp, .jpg | People walking on a small-city downtown street | Feranmi Ogundeko | https://unsplash.com/photos/1a0vnmnPnWk | Unsplash License |
| /cost-of-living/most-expensive-cities-ontario/ | public/images/guides/col-expensive.webp, .jpg | Toronto skyline with CN Tower at dusk | Jochem Raat | https://unsplash.com/photos/s0grRYEDaL4 | Unsplash License |
| /cost-of-living/property-tax-by-city/ | public/images/guides/col-proptax.webp, .jpg | Brick and stone house with a double garage on a suburban street | Dillon Kydd | https://unsplash.com/photos/XGvwt544g8k | Unsplash License |

Fetched 2026-12-20 from images.unsplash.com (resized by the Unsplash image service). Photos were chosen by eye: real photographs, no readable brand logos, no US cash close-ups, no AI-generated people. The people are models in stock photos; the pages do not imply they are customers or give any testimonial.

Fallback: the drawn teal illustrations (public/images/guides/rrsp-*.svg, made for the site, no credit needed) can replace any photo. Point `hero.src` at the SVG and drop `webp`.

To add or swap a photo: record it in the table above, self-host it, and pass `hero` to GuideLayout.

## Baby guides (added 2026-12-20, photos swapped the same day)

| Guide | Files | Photo | Photographer | Source page | Licence |
|---|---|---|---|---|---|
| /baby/how-much-does-a-baby-cost-ontario/ | public/images/guides/baby-costs.webp, .jpg | Loving mother smiles at her adorable laughing baby | Rashmi Kalburgie | https://unsplash.com/photos/loving-mother-smiles-at-her-adorable-laughing-baby-GvxSWZ8slPA | Unsplash License |
| /baby/ei-parental-standard-vs-extended/ | public/images/guides/baby-ei.webp, .jpg | Newborn baby sleeping peacefully on a soft blanket (mirrored, cropped to a banner and extended with a soft blur on the left so the baby sits clear of the headline) | Olivia Anne Snyder | https://unsplash.com/photos/a-newborn-baby-sleeps-peacefully-on-a-soft-blanket-NfE2M4Z9rME | Unsplash License |
| /baby/canada-child-benefit-explained-ontario/ | public/images/guides/baby-ccb.webp, .jpg | Baby lying on fabric cloth (smiling newborn; cropped to a banner and extended with a soft blur on the left) | Filip Mroz | https://unsplash.com/photos/baby-lying-on-fabric-cloth-oko_4WnoM98 | Unsplash License |

Fetched 2026-12-20 from images.unsplash.com at 1600 px wide, no cropping beyond the page's own banner crop. Alt text on each page describes the photo as shown. No visible captions (Dan's choice). Guides 8 and 9 use baby-only photos (Dan, 2026-12-20). Runners-up: newborn on a knit blanket seen from above (Olivia Anne Snyder, LcJARfBVhW8) and a close-up of a newborn's feet in a hand (Omar Lopez, vTknj2OxDVg).

## Retirement guides (added 2026-12-20)

| Guide | Files | Photo | Photographer | Source page | Licence |
|---|---|---|---|---|---|
| /retirement/when-to-take-cpp/ | public/images/guides/retire-cpp.webp, .jpg | Man and woman sitting on a bench facing the sea (mirrored, cropped to a 2200x640 banner) | Matt Bennett | https://unsplash.com/photos/man-and-woman-sitting-on-bench-facing-sea-78hTqvjYMS4 | Unsplash License |
| /retirement/rrif-minimums-explained/ | public/images/guides/retire-rrif.webp, .jpg | Two people sitting on a bench facing a lake (cropped to a banner) | Sven Mieke | https://unsplash.com/photos/two-people-sitting-on-pavement-facing-on-body-of-water-zlA7c39DfFk | Unsplash License |
| /retirement/pension-income-splitting/ | public/images/guides/retire-split.webp, .jpg | Man in white dress shirt hugging woman in white dress (cropped to a close-up banner of the two faces) | Hector Reyes | https://unsplash.com/photos/man-in-white-dress-shirt-hugging-woman-in-white-dress-deRqTSOWY0Y | Unsplash License |

Fetched 2026-12-20 from images.unsplash.com at 2400 px wide, then cropped to the banner. Alt text on each page describes the crop as shown. No visible captions (Dan's choice). Chosen as warm, natural photos of older couples (no stock clichés, no logos). Runners-up: older couple walking arm in arm down a road (Hector Reyes, GrSfB6-OPoY), older couple on a garden path (PpZasS086os).

## Tax-season guides (added 2026-12-27)

| Guide | Files | Photo | Photographer | Source page | Licence |
|---|---|---|---|---|---|
| /tfsa/tfsa-limit-2027/ | public/images/guides/tfsa-limit-2027.webp, .jpg | Two people smiling while looking at their Surface laptop (cropped to the two faces, 2200x640 banner; replaced the sofa photo on Dan's request, 2026-12-27) | Surface | https://unsplash.com/photos/VfDX9EXTwEA | Unsplash License |
| /fhsa/how-the-fhsa-works/ | public/images/guides/fhsa-how-it-works.webp, .jpg | Couple happily moving into a new home (mirrored, cropped to a banner) | Vitaly Gariev | https://unsplash.com/photos/couple-happily-moving-into-a-new-home-x8l4lN6-xd0 | Unsplash License |
| /tax/ontario-tax-brackets-2027/ | public/images/guides/tax-brackets-2027.webp, .jpg | Calculator and notebook on beige surface (cropped to the calculator, notebook and pen) | Numbers On Your Tip | https://unsplash.com/photos/calculator-and-notebook-on-beige-surface--tb6j_YMNmg | Unsplash License |

Fetched 2026-12-27 from images.unsplash.com at 2400 px wide, then cropped to the banner. No visible captions. Rejected: a tax-forms photo showing a US 1040 form (wrong country). Unsplash+ photos were skipped (different licence).

Guide 15 (/tax/ontario-tax-brackets-2027/, photo: Numbers On Your Tip, https://unsplash.com/photos/calculator-and-notebook-on-beige-surface--tb6j_YMNmg) is held until the January 1 switch; the page and its picture are in the full patch in project files tax-season-guides/.

## RESP and spousal RRSP guides (guides 16 and 17, added 2026-12-27)

| Guide | Files | Photo | Photographer | Source page | Licence |
|---|---|---|---|---|---|
| /resp/how-to-get-the-full-resp-grant/ | public/images/guides/resp-grant.webp, .jpg | Family helping child with schoolwork (woman and man with a girl at a laptop) | sofatutor | https://unsplash.com/photos/family-helping-child-with-schoolwork-zgq9OXecyqI | Unsplash License |
| /rrsp/spousal-rrsp/ | public/images/guides/rrsp-spousal.webp, .jpg | Couple looking at an open photo album together | Vitaly Gariev | https://unsplash.com/photos/couple-looking-at-an-open-photo-album-together-HNje_5arfEk | Unsplash License |

Fetched 2026-12-27 from images.unsplash.com at 1600 px wide, cropped to the 2200 x 640 banner. No visible captions.
