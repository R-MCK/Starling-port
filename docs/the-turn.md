# The Turn

[Try the local study](http://127.0.0.1:5173/?turn=1). Brush one edge of the murmuration, then take your hand away. Look for a subtle darkening moving beyond the point you touched. Press Z to fly alongside a bird and Escape to return.

The portfolio can show how Ryan works through a single gesture. You touch a few birds. A few hundred others make a decision. Let a visitor discover how that happened.

## What the evidence changes

**The shadow is the interesting part.** [Procaccini and colleagues](https://www.sciencedirect.com/science/article/pii/S0003347211002867) documented dark pulses moving away from attacks. [A simulation of rolling manoeuvres](https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/) reproduced a band by changing how much wing surface the viewer sees. That gives us a way to draw a wave without forcing the whole group into a tighter space.

**Let the reaction weaken.** [Hemelrijk and colleagues, 2019](https://link.springer.com/article/10.1007/s00265-019-2734-4) measured fading pulses in attack footage. Smaller banks were a plausible explanation in their model. This differs from the near-constant strength measured in [ordinary turns](https://pmc.ncbi.nlm.nih.gov/articles/PMC4173114/). Keep those two events visually distinct.

**The cast changes.** [Cavagna and colleagues](https://pmc.ncbi.nlm.nih.gov/articles/PMC3574359/) tracked individual birds and found that ordinary movement could account for changes in neighbours. A replay should record the birds present at the instant of transfer. Drawing lines to today's nearest birds would tell the wrong story.

**Looking has limits.** [An eye-tracking study](https://pmc.ncbi.nlm.nih.gov/articles/PMC5784912/) tested starlings viewing mounted specimens. The birds did not preferentially use high-acuity vision for another starling. It is a reason to keep close-up glances restrained. The experiment cannot tell us precisely where a flying starling is looking.

## What the prototype does

The existing simulation checks up to seven nearby birds at each step. It collects incoming signals before committing them, so an alarm can travel only one link per tick. Each responding bird banks over roughly a quarter of a second, briefly showing more wing area. The timing varies by bird. The silhouettes keep their original colour throughout. The effect uses the simulated alarm strength and elapsed recovery time. There is no screen-space ripple or second animation clock.

The normal homepage keeps its original rendering. The preview adds a single trace control. It uses the existing pause and reduced-motion behaviour and stays out of the Z camera.

## Trace a turn

Tap the flock to trace an alarm near the point you chose, or press T to select one automatically. Quiet flight starts a labelled test signal at a bird with listeners. The simulation runs for another 15 steps to record the response. The replay freezes the live simulation and uses a separate copy of the flock. Escape, T or Back to sky ends the replay.

The circular buffer holds 61 snapshots, roughly 33 MB of position and pose data for 13,500 birds on desktop, plus references to alarm events. The separate horizon flock fades out. Each accepted alarm records its strongest sender. Direct contact wins. A chain with an expired origin is ineligible.

The gold line follows one chain of senders. Teal marks the wider response. At each handoff, the count includes unique birds reached through any branch of that exact root event, including the origin itself. Independent alarms from the same gesture are excluded. The 30 Hz simulation clock supplies the elapsed milliseconds. The first beat holds for 720 ms, then the replay spends 430 ms per simulation step and stops at the last handoff. Visitors can pause, scrub, tap an earlier participant, replay the path or enter live flight as the highlighted bird. The recorded positions and signal times are real simulation data. The larger silhouettes and connecting line are illustrative.

## Sweeps and flicks

Move slowly through the flock to steer nearby birds together. Flick across it to scatter them and start an alarm. The preview measures viewport widths per second, smooths the speed over 55 milliseconds and uses different thresholds for entering and leaving escape mode. Slow sweeps influence alignment without recording an alarm. Trace a turn follows escape signals only.

## Through their eyes

Choose “Through their eyes” or press E. After a trace, the camera follows the last bird in that recorded chain as it flies live. Otherwise the camera favours a bird with neighbours ahead and alongside. Escape returns to the sky. Z from the sky keeps the existing external close-up.

The camera sits at the bird's position and smooths changes in heading. The horizon and other birds roll together by up to about 14 degrees in response to changes in heading. The camera levels out in straight flight. First-person playback runs at 46% of simulation speed once inside the flock. The tracked bird coasts and neighbours vary their speed, so overtakes depend on their actual positions and flight paths. This is an artistic interpretation of a forward-facing view. It does not reproduce starling vision. The surrounding birds come from the live simulation. The staged close pass used in the Z camera is disabled here.

## Behind the magic

Opening the notes freezes flight. After a trace the chart uses each participant’s position at the tick when the alarm arrived, projected onto the simulation's horizontal and vertical axes and scaled to fit. The elapsed time is the difference between the recorded ticks divided by 30. The notes retain the latest trace in memory for the page session. Before any trace, the notes describe a bird in the current flock.

The notes also explain the model. “How one bird decides” covers what each bird stores and reads. “How an alarm travels” lists the relay figures: one link per 33 ms step, a 72% hearing threshold, 1% lost per handoff and 1.35 s of recovery. `signalFacts` in `flight.ts` derives those figures from the constants the simulation uses, so the copy changes with the model. A “Trace a turn” link in that chapter closes the notes and starts a trace.

Astra directed the experiment and prioritised the replay. Claude Opus 5.5 proposed the silhouette projection, signal timing checks and rewind idea. Gemini 4 Neon synthesised the selected studies and proposed the two gestures and local viewpoint. The full Gemini search timed out. Primary references were checked separately. The preview is a local simulation with no model calls during playback.

## First-person visual checks

The foreground uses textured meshes. Midground and distant birds project their wing joints, head, body and tail using the same wingbeat model and the local viewing direction. A parallel bird at the right-hand edge now shows its flank. The camera roll affects the whole flock. Only the first-person view uses the backlit shader setting and the softened silhouette layer.

For a repeatable comparison, capture the preview at 1120 × 720 and 390 × 844 with a flock seed of 145, using 30 animation steps per second. Enter with E before step 19. Inspect steps 51 and 110 for changing wing profiles, bright spots on the heads, silhouettes behind the controls and contrast around the scan attribution. Compare real-time playback separately from the fixed-step recording. On the test machine the revised view painted about 35 and 61 frames per second in the two respective headless Chromium viewports over 4.5 seconds. These are short local samples. A physical mobile device may behave differently.

Claude Opus 5.5 and Gemini reviewed the original and revised images. Both identified the sharp V shapes and lighting mismatch. The final reviews still noted birds crossing behind the heading and some thin wing angles in steep banks. The scan credit now sits over darker ground.
