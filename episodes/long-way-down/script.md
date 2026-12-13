# The Long Way Down - 3D Digestive System Short (90 s)

_Logline: A cheerful clump of chewed food takes the full tour of the digestive tract and discovers the body is basically a very fancy recycling plant._

## Characters

| Character | Design | Voice |
|---|---|---|
| Bo the Bolus (hero) | Round clump of chewed food, tiny backpack, eager face | Naive, enthusiastic |
| Mr. Acid | Mustachioed droplet of stomach acid (HCl), grumpy boss | Deep, stern |
| Villy | Fuzzy villus with many little arms | Hyperactive |
| Bile | Slick green character, sunglasses, rides in from the gallbladder | Cool, smooth |
| Gus | Friendly gut bacterium in the colon, tiny lab coat | Warm, wise |
| The Body | Translucent 3D human, organs glowing | Silent stage |

## Facts used (standard physiology)

- Adult digestive tract is ~9 m (30 ft) long
- Stomach pH is roughly 1.5-3.5
- Small intestine is ~6 m; villi create a huge absorption surface
- Food can take 24-72 h to pass through

Sources: NIH / Cleveland Clinic.

## Scenes and voice-over

| # | Time | Scene | VO |
|---|---|---|---|
| 1 | 0:00-0:08 | Cold open - translucent human, tract lights up, zoom to mouth | Bo: "One bite. That's all it takes to start a thirty-foot journey." |
| 2 | 0:08-0:18 | Mouth & esophagus slide | Bo: "Chew, swallow, and hold on. This tube's got muscles that squeeze me along. No gravity required." |
| 3 | 0:18-0:34 | Stomach mixer | Mr. Acid: "pH two, baby. I could dissolve a razor blade. And I do, sometimes." / Bo: "That's... comforting." |
| 4 | 0:34-0:52 | Small intestine absorption forest | Villy: "Nutrieeents! Mine, mine, mine! Every bit of this gets grabbed and shipped to your blood." |
| 5 | 0:52-1:04 | Liver & gallbladder emulsifier | Bile: "Fats? I break 'em up. Call it emulsification. The liver's the real boss, though." |
| 6 | 1:04-1:18 | Large intestine final gate | Gus: "Water, back to the body. And me and my buddies? We help out. Rent-free, though." |
| 7 | 1:18-1:30 | Outro, title card | Bo: "Mouth to exit. Nine meters. Respect the pipeline." |

## Production notes

- Style: soft-shaded 3D, warm palette (oranges, pinks, earthy browns)
- Audio: chomping/bubbling SFX, "glug" motif for stomach, funky bass for Bile, gentle pad for colon
- Pipeline: 4-8 s clips per keyframe pair, edit to VO, 24 fps

## Status in this repo

- `lines.json` - narration lines with per-character Kokoro voices
- `voice.wav`, `timeline.json` - recorded narration and word/scene timing
- `scripts/render_long_way_down.py` - procedural reel renderer (vertical 9:16,
  stylized scenes per organ, captions burned in, synced to the voice track)
- Artifact: `long-way-down-animatic.mp4` (voice + captions only)
