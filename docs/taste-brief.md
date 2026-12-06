# Taste brief: how the client judges MAV

Read this before building or reviewing anything visible. It is a distillation of the client's own words across the project.

## Who it is for
Raghava leadership will use a working POC of the IRIS resident app. Its residents are high-net-worth people in Hyderabad.
- "I'm not going to accept anything less."
- The brief for the build is the SOW, `docs/MAV_SOW_POC.pdf`, which defines six moments.

## The visual bar
1. **The mockups are the law for UI.** They are `docs/mockups/home.png` and `docs/mockups/board.png`. The client wants them recreated "exactly 100%", with "every single inch" tracked. When the brochure and the mockup disagree, the mockup wins.
2. **Colour.**
   - The background is the mockup's deep olive-green gradient (~#0C120A → #1A2015), with lighter olive haze.
   - It also carries a faint warm, yellowish light: soft rays or a glow, like late sun through haze. It must never read as a plain flat green.
   - No teal or emerald. Text is warm ivory (#EFE9DA), never stark white.
   - Champagne (#CDB99D) is used where the mockup uses it: primary or Decline buttons, the Pending pill, the active tab underline, the 3D segment and the send button.
3. **Type.**
   - The hero greeting must look like the mockup's "Good morning, / Priya.": a light, airy, high-contrast serif, never bold or heavy.
   - Hierarchy has three tiers: display serif, heading serif, and small clean sans. Small labels are letter-spaced caps.
4. **Glass must be top-notch.** This covers the tab bar, the Guest Arrival card and buttons, the cards and the chips:
   - frosted, with a fine light edge;
   - soft depth;
   - generous, consistent radii.

   No flat translucent slabs, no muddy grey.
5. **Spacing and radius** must be consistent and precise. The client notices section spacing, e.g. "Your residence / Explore" above the Sky Island card.
6. **Imagery** comes only from the IRIS brochure (`brochure/`, `MAV/Sources/MAV/Resources/brochure-*.jpg`, `iris-*.jpg`). It is graded moody and dusk like the mockup. Never stock or generated imagery.
7. **Tab bar:** a thin champagne underline under the active tab. No capsule.
8. **Icons:** match the mockup's look. This is currently thin outlines, with the active tab filled. There is a single switch for this: `Theme.iconsFilled`.
9. **Raghava loader** on launch, recreated from raghava.world.

## Behaviour and tone
- Human-first: a named Residence Manager, not a bot.
- Calm status: show who owns a request, without ticket numbers, slot counts or badges.
- Fewer, more relevant choices. No gamification, no promotional noise.
- Copy is discreet and warm. Use sentence case. No exclamation marks.

## Process rules
- Do only what's asked; ask before adding extras.
- Never lower 3D or image quality. No paid services or auto-pay. No video streaming.
- Never type the Apple ID password.
- Don't commit unless asked.
- Verify everything visible with side-by-side comparisons against the mockup crops before calling it done.
