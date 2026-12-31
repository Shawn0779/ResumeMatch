# ResumeMatch interaction design

- **Screen**  Match Studio, Job tracker and Versions
- **Primary interaction**  A reversible settings sheet opened from the account button
- **Implementation**  React, TypeScript, native dialog, Pointer Events and a shared spring integrator

## A. Feel audit

These scores assess the implemented code against the brief. They are design judgments. Device testing is still needed for touch comfort and sustained frame rate.

| Dimension | Score | Evidence and remaining risk |
| --- | --- | --- |
| Response | 4/5 | A capture-phase pointer-down handler sets the press highlight before the click. A button compresses to 96.6% of its size. Large PDF parsing still depends on device speed. |
| Directness | 4/5 | The sheet captures the primary pointer on its 44 px handle. The first 10 px distinguish a drag from an accidental touch. After recognition the full displacement counts. Only the handle owns the drag so text selection and scrolling remain native. |
| Interruptibility | 5/5 | A new grab removes the sheet from the animation loop and records the current travel distance. The reversal test grabs a closing sheet, drags it back 30 px, and settles it open. |
| Spring behavior | 4/5 | The integrator advances position and velocity together. A test compares 60 Hz with 120 Hz and verifies a monotone return from rest. Long frames stretch the wall-clock settling time. |
| Spatial consistency | 4/5 | The settings sheet aligns horizontally to its trigger on wide screens. It opens and closes through the same lower edge. Report sections share a continuous underline. The page change from scan to report is immediate. |
| Materials | 4/5 | Controls, sheets and panels bend the background at their edges where supported. The lifted selection also refracts the icons and text directly under its rim. |
| Reduced motion | 5/5 | The same gestures select the same outcomes. Springs resolve immediately, hover transitions are suppressed, and state feedback remains visible. A live preference change resolves pending springs. |

## B. Interaction redesign

### Open and dismiss

1. On primary pointer-down, darken the settings button immediately. Let the native click activate the control on release. Keep keyboard activation intact.
2. Remember the trigger center. Open a modal dialog and measure its height. Define open as `y = 0` and closed as `D = height + 28 CSS px`. On wide layouts, clamp the trigger-centered left edge to a 12 px viewport inset. At 680 px and below the sheet spans the viewport.
3. Set the opening position to D and target zero. The scrim appears once. As the sheet rises, the text reaches full opacity. The close control is usable throughout.
4. On handle pointer-down, capture the primary pointer and stop the running spring without resetting its position. Ignore secondary pointers and non-primary buttons. Only the handle sets `touch-action: none`.
5. While travel is under 10 px, hold the presentation value. If horizontal movement wins, resume the previous destination. Once vertical wins, set the sheet to the stored starting coordinate plus the pointer’s vertical displacement. This preserves the grab offset.
6. Release with a projected position below halfway to dismiss. Otherwise return to open. Fade the background scrim in proportion to the remaining distance so the outcome is visible before release.
7. Back and Escape rebuild the previous menu, restore its scroll position and focus the control that opened the child. At the top level Escape closes the window. The close control and a tap on the scrim dismiss the entire stack.
8. Use a single viewport-height window with safe-area insets throughout Settings. Keep the title and navigation above the scrolling content. Opening Appearance from the toolbar retains the compact sheet. Sign-in keeps its full-height layout.

### Interrupt, reverse and handle edges

- Re-grab while closing to arrest the spring on that frame. Lift inside the dead zone to resume its previous target. Reverse direction to replace the old velocity estimate immediately.
- For travel outside the legal interval, transform the signed excess `d` to `d / (1 + |d| / 58)`. Overshoot approaches 58 px. Apply the inverse when grabbing an overscrolled sheet.
- On pointer cancellation or unexpected capture loss, discard velocity and return to open. Clear the active pointer before ordinary capture loss can replay the release.
- In reduced motion, direct tracking and the selected destination remain unchanged. Open, close, button release and tab movement resolve without animated travel.

## C. Motion specification

| Element | Properties | Response | Damping ratio | Rule |
| --- | --- | --- | --- | --- |
| Button press | Individual scale, immediate brightness | 0.15 s in, 0.27 s out | 1.0 | Standard buttons reach 0.966. Upload and disclosure surfaces reach 0.989. |
| Sliding selection and report underline | Independent left and right edges | 0.275 s leading, up to 0.325 s trailing | 0.82 | Follow the pointer directly while dragging. Settle on release and switch content once. |
| Sheet at rest | Vertical translation, scale, opacity | 0.30 s | 1.0 | Start from its current value. No overshoot is requested for a tap. |
| Released sheet | Same transform | 0.30 s | 0.8 only with momentum | Allow bounce only when speed exceeds 300 px/s and points toward the chosen target. |
| Settings detail | Opacity and 14 px horizontal travel | 0.22 s | Ease out | Reverse direction on Back. Skip the transition with reduced motion. |
| Backdrop | Opacity | Follows sheet | None | Fade from 31% in light mode or 57% in dark mode to zero at dismissal. |

**Velocity and snap.** Work in CSS pixels and seconds. Filter pointer speed with `α = 1 − exp(−Δt / 0.028)`. On a sign change, use the new sample directly. Clamp release speed to ±2,400 px/s. If the finger pauses, multiply velocity by `exp(−max(0, idleSeconds − 0.024) / 0.040)`. The exponential decay model `v(t) = v₀ exp(−t / 0.19)` projects a resting point of `y + 0.19v₀`. Select D only if this exceeds D/2. Pass the same signed release velocity to the spring. With D = 500 px, releasing at 120 px with +900 px/s projects to 291 px and closes. At 320 px with −500 px/s it projects to 225 px and opens.

**Frame policy.** The analytical damped oscillator uses `ω = 2π / response`. A single animation frame loop advances live state with a step no longer than 32 ms. The sheet reduces simulated time when a spring step would move over 32 px. This safeguard applies only to automated travel. Manual dragging tracks the input. For translation, finish below 0.1 px and 1.2 px/s. Response is a spring parameter, so it does not prescribe a fixed completion time.

**Excluded from CSS keyframes.** Button compression, sheet entry, dragging, release, and interruptible closing. CSS handles colors, borders, shadows and the reduced-motion override.

## D. Materials and hierarchy

| Surface | Material and depth | Focus |
| --- | --- | --- |
| Navigation | Floating toolbar with a translucent center, edge highlights and backdrop saturation. A solid surface replaces glass with reduced transparency or higher contrast. | No scrim. The active section remains visible. |
| Upload and job cards | Refractive panes with recessed fields and a soft edge highlight | Both inputs remain equally accessible. |
| Report, editor and job rows | Translucent panels with a quieter finish on repeated rows | The finding and supporting line stay together. |
| Primary action | Tinted blue glass with a fixed rim | Pressing darkens the button. Hovering adds no light. |
| Help, settings and edit sheets | A translucent rim, high-opacity reading area and 72 px shadow | One dark scrim. Reuse the open sheet when navigating settings. |

### Appearance

Click or drag to select Light, Dark or System. Both the header and sheet reflect the same setting. Dragging previews the destination and releasing applies the theme once. Arrow keys retain native radio behavior.

Use separate background displacement maps for round controls, capsules, strips, panels, sheets and the resizable header. Browsers without SVG backdrop filtering keep the highlights and blur where available. Document previews and printed pages retain their own colors.

### Sliding selection

Lift the active pill on press, or when a horizontal drag begins on a neighboring option. Apply a local SVG filter to the strip so that the moving rim bends the actual icons and labels. A rounded bevel uses Snell’s law with a refractive index of 1.52. The middle magnifies gently. Composite two opposing highlights over the result. Move the cached maps with the spring edges and remove the filter when the selection settles. No screen capture is involved.

Use the same behavior for navigation, Studio tools, report sections and appearance. Skip the optical effect with reduced motion, reduced transparency, increased contrast or forced colors. Keep selection and keyboard controls available if filters or canvas export are unavailable.

### Match Studio

One input form accepts a resume and an optional job description. A resume alone opens Resume review. A targeted scan opens Match report. Both share the same header, application details, save action and tool selector. Keep one tool selected and return focus to that button when switching tools with the keyboard. The last tool and report section remain selected when returning from Job tracker or Versions.

Keep the original separate from the editable resume. Recalculate the draft score before a new document, match report or save uses it. Preserve existing documents until the user requests a refresh. Changing only the posting retains the original and drafts, then scores them against the new job. Leaving the input form with Back to Match Studio restores the previous workspace.

On narrow screens put the editor before the suggestions. **View suggestions** focuses the suggestions heading. **Back to draft** returns focus to the same text area. Rescoring keeps the cursor and draft in place.

**Compare** uses a fresh score for the current text. It shows changes to the ATS estimate, job match and skill evidence. An incomplete draft can still be compared line by line. Count repeated lines separately and ignore line moves. With **Changes only** selected on a phone, the sheet scrolls as one document.

**Versions** shows the word count and score for the same resume. A version with a revised resume offers separate Word downloads for the draft and original. Opening or downloading a saved version leaves the active scan intact. Only **Restore version** replaces that scan.

### Appearance and link entry

Light uses a sun icon, Dark uses a crescent moon, and System uses a display. The header shows three radio controls when space permits. On narrow screens, the current icon opens a labeled selector. Use the keyboard arrow keys to move between choices. Apply the saved preference before first paint. Only System responds to changes in the device color scheme. Print output remains black on white.

A link dropped on the Job tracker tab or pasted in the tracker saves immediately. A visible dashed state marks a valid drop target. The new or matching job appears first. Duplicate links retain progress and notes. The full form is available after saving under Edit. Links are parsed locally. When a title is missing, display the source and posting identifier when available.

## E. Implementation checklist

- [x] Use one shared, interruptible animation loop in `src/motion.ts` and pure spring, projection and edge math in `src/physics.mts`.
- [x] Keep native file input, paste, keyboard activation, focus handling, dialog semantics and visible close controls.
- [x] Keep the pointer grab zone separate from the editable job notes and draft. Confirm before replacing an active resume or removing a saved record.
- [x] Verify direction reversal, capture cancellation, projected targets, elastic boundaries, 60/120 Hz agreement and immediate reduced-motion state in `test.mjs`.
- [x] Keep motion causal. The report appears when scoring completes. No artificial scan delay, decorative vibration or completion sound.
- [ ] Test a long PDF and a long job description on an actual iPhone, then check thumb reach, VoiceOver, zoom and scrolling with the keyboard open.
- [ ] Profile the sheet over long reports under GPU load. Measure frame intervals on physical devices at several refresh rates.
- [x] Give guests and signed-in users the same workspace tools. Online accounts add sync across devices.
- [x] Offer **Add name** or **Edit** beside the workspace identity. Focus the display name field, keep validation inline and restore focus to the edit button after saving. Clearing the field changes the action to **Remove name**. Cancel leaves the saved identity untouched.
- [x] In Match Studio, score the uploaded text before making edits. Filter feedback by Add, Remove or Improve, select the exact source line, and support Undo for accepted changes. Invalidate the displayed score on input and cancel stale work. Wait 650 ms after typing before rescoring off the main thread. **Rescan draft** skips the delay.

## F. Do / Don’t

| Do | Don’t |
| --- | --- |
| Press the Analyze match button visually on contact and run the scan on activation. | Start parsing or scanning on pointer-down when the user may be starting to scroll. |
| Let users grab the settings sheet during its exit. | Wait for a timeout to unlock the sheet or restart it at a fixed position. |
| Limit dragging to the handle above job notes. | Hijack a swipe that selects a resume line or scrolls a cover letter. |
| Reveal the selected report section immediately while the underline moves. | Make users wait for the previous tab motion to finish before viewing missing skills. |
| Show the exact text that would be sent for cloud editing and require its own action. | Treat opening settings, releasing a sheet or running a scan as permission to upload resume text. |


## Sliding between tabs

Drag along the top navigation, Match Studio tools, report sections, tracker view selector or review controls. A wrapped filter grid keeps its native buttons. After 6 CSS pixels of horizontal travel the selection tracks the pointer and adapts to each button’s width. Release to use the same action as a click. The current screen, drafts and selected state remain intact during preview. Escape, interrupted capture or dragging away cancels the gesture.

Press the active tab near either edge. The lens lifts at that point and gradually centers under the pointer as it travels. Release selects the button under the pointer, even when the lens is still offset. On a click or release, the leading edge moves first and the trailing edge catches up.

Vertical swipes scroll the page. On phones with a sticky header, scrolling down collapses the account row and leaves all four destinations in place. Scroll up or move keyboard focus to a header control to reveal the full toolbar. Short landscape windows keep the toolbar in the page flow.

With enlarged text, an overflowing tab strip keeps native horizontal scrolling. Arrow keys, Home and End move focus, then Enter or Space activates the focused button. Reduced motion removes spring travel, lift and the moving rim highlight. Reduced transparency and higher contrast replace the translucent surface with a solid background.

For manual checks, drag across multiple destinations in both directions, cancel outside the bar, and switch back to a partially edited draft. Check the sticky toolbar with a long report, both themes, narrow screens and a short landscape window.
