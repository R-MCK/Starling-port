# What makes a murmuration look alive?

Research for Ryan McKay’s homepage, 12 December 2026. The subject is the European starling (*Sturnus vulgaris*). The main visual opportunity is to let a visitor follow a change through the flock. One flank tilts, the change crosses the group, a dark patch briefly catches the eye, then the birds stretch out again. The sequence is an artistic interpretation of several distinct observations.

## What observers measured

**Setting and rhythm.** Starlings gather around a communal roost at dusk. In a citizen-science study of more than 3,000 reports, predator presence was associated with larger, longer displays and a greater likelihood of the birds descending together to roost. The reports cannot establish the cause of each turn. A quiet stretch of travel belongs in the scene as much as an escape. [Goodenough and colleagues, 2017](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0179277)

**A thin group in three dimensions.** Field reconstructions of compact flocks near Rome found average proportions of roughly 1 to 2.8 to 5.6 across the shortest, middle and longest axes. The groups tended to travel parallel to the ground. Birds at the boundary were more closely spaced than those near the centre in these samples. These are measurements of a three-dimensional volume in particular conditions. They do not prescribe a screen outline or a dark rim. A broad sheet viewed edge-on can look like a narrow, dense stroke. [Ballerini and colleagues, 2008, especially pp. 9–11](https://arxiv.org/pdf/0802.1667)

**Local attention, large-scale coordination.** Researchers inferred a typical interaction range of six or seven neighbours from the arrangement of birds across flocks of different densities. A fixed search radius can lose those neighbours as the flock expands. A separate study of 24 flight events found that the distances over which changes in heading and speed were correlated grew with flock size. The local interaction estimate and the extent of collective motion describe different things. [Ballerini and colleagues, 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121/) and [Cavagna and colleagues, 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2900681/)

**A turn has a starting point.** In tracked spontaneous turns, the first birds tended to be close to one of the lateral tips. Individuals followed arcs of similar radius. This allows birds to keep comparable speeds while their places in the group change. A bird at the side can become part of the new leading edge. [Attanasi and colleagues, 2015, figures 2–5](https://arxiv.org/pdf/1410.3330)

**Two speeds are visible.** In reconstructed turns, directional information travelled at about 20–40 m/s within flocks flying at 7–12 m/s. The peak turning response weakened very little across the group. These figures are specific to the study. For an animation, compare how long a turn takes to cross the group with how long the group takes to travel its own length. The turn should usually win that race. [Attanasi and colleagues, 2014, figure 2 and supplementary movies](https://pmc.ncbi.nlm.nih.gov/articles/PMC4173114/)

## Why a dark wave can move faster than the birds

During observed peregrine attacks, dark pulses travelled away from the attacking bird, sometimes faster than the flock itself. This measured optical effect is distinct from the measurements of ordinary collective turns above. [Procaccini and colleagues, 2011](https://www.sciencedirect.com/science/article/pii/S0003347211002867)

One plausible explanation comes from a simulation that reproduced waves when birds copied a rolling manoeuvre. As a bird banks it can present more of its wing surface to the viewer. A succession of such changes can make a band travel across the flock without birds piling up inside the band. The model demonstrates a possible mechanism. It does not prove every wild pulse has this cause. [Hemelrijk and colleagues, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/)

## What should happen near the pointer?

Recorded responses to hunting peregrines included local darkening, passing waves, splits, sudden outward expansion, thin connections and temporary openings. Darkening was the most frequent of these in the analysed footage. The preceding response and the approach of the falcon both mattered. [Storms and colleagues, 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6404399/)

A 2026 study analysed 19 flocks pursued by a robotic falcon. Different areas of the same flock sometimes responded differently at the same time. In the accompanying model, birds turning inwards compressed the group. Short-range avoidance then spread it again, even though the steering rules stayed the same. That sequence is a useful way to let the previous turn influence the next one. [Hemelrijk and colleagues, 2026, figures 1 and 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC13448496/) and [supplementary movies](https://doi.org/10.6084/m9.figshare.27606744)

## Design experiments for this page

These suggestions translate the findings into design choices.

1. Let the camera lag behind the centre of the flock. Keep a stationary horizon so the viewer can read sideways travel, climb and descent. Leave enough sky for a change of direction.
2. Give birds a short-lived memory of turning. Let an edge group initiate a bank and share it with neighbours. Compare a patch of birds at the far end with those that started the turn.
3. Vary the visible wing area with bank and viewing angle. Keep individual wingbeats independent. Test for a coherent change in darkness even when watching at thumbnail size.
4. Keep gentle mouse movement local. Let fast passes open a larger gap. Birds well away from the stroke can continue their turn. When the pointer stops, let alignment and spacing draw the pieces together from their current positions.
5. Review several uninterrupted minutes and several starting conditions. Look for accidental loops, a permanently round swarm, rigid outlines, a camera that cancels all travel, or a gap that closes at an identical rate after every interaction. Review a still frame separately for reduced motion.

## How the homepage interprets the evidence

The homepage uses local steering plus two different kinds of signal. A spontaneous turn begins on one flank. Each bird starts banking after a delay based on its position at the start of the turn. A pointer disturbance instead passes through actual neighbour links. Birds briefly ignore repeat alarms, which keeps an isolated disturbance from echoing back and forth. Drawing wider silhouettes during a bank creates a moving dark patch.

The fixed search radius can leave a bird with fewer than seven neighbours. A weak group heading, a spreading force after compression and a camera that follows the centre help keep the scene legible in a browser. The forces, timing, camera framing and wing proportions are artistic choices. The simulation uses arbitrary units and has no calibration against a specific field recording.

The stationary backdrop is an AI-generated interpretation of the Solway Firth at dusk. All flying silhouettes are drawn live.

## Following one bird with Z

The close-up uses the same bird and trajectory as the wide view. The renderer projects articulated wings onto the canvas. Wind-tunnel observations give useful constraints for the motion, although the studies cover particular birds, flight speeds and conditions.

### Timing and wing shape

[Ward and colleagues, table 1](https://blog.espci.fr/marcfermigier/files/2017/04/4291.full_.pdf#page=3) measured one bird at five airspeeds. Its mean frequencies ranged from 9.53 to 9.86 Hz. At 12.60 m/s the downstroke lasted 0.76 times as long as the upstroke. Dividing 0.76 by 1.76 puts the downstroke at roughly 43% of a cycle. [A separate high-speed flight study](https://pmc.ncbi.nlm.nih.gov/articles/PMC3838395/) reported 13.3 Hz and a 28 cm peak-to-peak vertical tip excursion at 12 m/s. These numbers show why a single frequency inferred from speed would be misleading.

The close-up samples 9.55–11.25 cycles per simulated second. With the existing 19% playback rate, that becomes roughly 1.8–2.1 visible beats per second during flapping. The power stroke occupies 44–48.5% of each beat. The projected reach is modelled separately from elevation, so changing the viewing angle changes the apparent wingspan.

[Starling shoulder X-ray and muscle recordings](https://pubmed.ncbi.nlm.nih.gov/29865507/) show flexion early in recovery and sequential reopening from the elbow outwards. The model uses separate timing for the inner wing, hand and twisting feather surface. The wing extends on the downstroke, tucks and sweeps back on recovery, then opens before the next downstroke. The near and far wings share one stroke phase and rotate together during a bank.

In Through their eyes, two curved sections meet at a shared wrist angle. During a bank the lower wing draws in and the upper wing reaches farther. The feather surface rotates along the span before the hand folds, and the free ends of the primaries trail the reversal. These are artistic choices. The textured mesh and distant silhouettes use the same shoulder, wrist, tip and twist angles. Check both renderers from behind and at an oblique angle during a steep bank, especially at the bottom of the downstroke.

### Body and intermittent flight

[Rayner and colleagues, figure 4](https://www.academia.edu/figures/28040418/figure-4-fic-flight-path-dynamics-for-european-starling) show a small vertical recoil during flapping. [Side-view photographs in figure 3](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0134582) illustrate the relative orientation of the torso and wings. The animation uses modest vertical recoil and pitch. Head compensation, tail spread, feather shading and the exact phase offsets are visual estimates.

[Starling intermittent-flight experiments](https://pubmed.ncbi.nlm.nih.gov/9319121/) distinguish gliding and bounding. The animation includes brief extended-wing glides during quieter flight and suppresses them during hard turns. It does not model full bounds or calculate aerodynamic forces. The glide intervals are varied for visual rhythm.
