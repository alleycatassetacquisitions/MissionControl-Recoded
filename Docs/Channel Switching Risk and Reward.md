# Wi-Fi Channel Switching: Risk and Reward

**Status:** on hold (2026-12-30). Nothing has been built.

**The request:** let Mission Control move the LDNs, RDNs and FDNs to a quieter 2.4 GHz channel during an event, when the current one gets too busy.

## Recommendation

Hold the feature until we have evidence that channel congestion is hurting events. In the meantime, keep the access points we control off channel 6 and watch the link health that RDNs and LDNs already report.

The benefit is real but unmeasured. The cost is a firmware change to every device, including every player's PDN, and a failed switch could split the fleet in the middle of an event.

## How it works today

- Every device is built to use **channel 6**. It is a constant in the firmware (`ESPNOW_CHANNEL`), not a setting.
- PDNs, FDNs, RDNs and LDNs talk to each other over ESP-NOW. Devices must be on the same channel to hear each other.
- The wireless links between RDNs and LDNs use that channel too. Each device has one radio, so it cannot serve two channels at once.
- PDNs and FDNs leave the channel briefly when they use venue Wi-Fi, then return to it.

**So the request cannot stop at LDNs, RDNs and FDNs.** If they move and the PDNs do not, players lose contact with all of them.

## Reward

| Benefit | How much it helps |
| --- | --- |
| A way out when channel 6 is crowded | High if congestion is the cause. No help if the problem is range, walls or placement. |
| Fewer dropped links between RDNs | Likely on a crowded channel. Not measured. |
| More reliable match records, station reads and FDN play | Likely on a crowded channel. Not measured. |
| Choosing a channel per venue without reflashing | Useful at every event, even if we never switch during play. |
| Seeing channel health in Mission Control | Useful by itself, and can be built without switching. |

Only channels 1, 6 and 11 avoid overlapping each other, so there are two alternatives to channel 6. At a busy venue, all three may be crowded.

## Risk

| Risk | Likelihood | Impact | What reduces it |
| --- | --- | --- | --- |
| **A PDN is left behind.** It was off or out of range during the switch, so it cannot reach devices that moved. | High | High for that player | Lost devices search channels 1, 6 and 11 for an RDN. This does not help a PDN with no RDN in range. |
| **The fleet splits.** Some relays switch and others do not, cutting off part of the venue. | Medium | High | Give every node the same switch time, count down by radio, and show who has moved. |
| **Some devices have old firmware.** They stay on channel 6 for good. | High until every device is updated | High | Update every device before the first switch. |
| **Play is interrupted.** Links drop while devices move and reconnect. | Certain; length unknown | Medium | Switch only during breaks. Measure the dropout on the bench. |
| **Over-the-air updates break.** Older devices only listen for updates on channel 6. | High if not handled | High: those devices need USB | Update mode always returns to channel 6. |
| **Someone fakes a switch notice.** Radio notices are not authenticated today. | Low | High: could move the whole fleet | Sign the notices. This needs a key on every device. |
| **The new channel is no better.** | Medium | Medium: disruption for nothing | Survey the channels before switching. |

Likelihoods are our judgement from reading the firmware, not test results.

### Why not switch automatically?

A node has to leave its own channel to check another, so checking during play causes the kind of dropout we are trying to avoid. An automatic system could also switch repeatedly between busy channels. If we build this, a person should decide when to switch.

## Options

| Option | Reward | Risk | Work |
| --- | --- | --- | --- |
| **A. Move our access points off channel 6** | Medium. Does nothing about other people's networks. | Very low | Access point settings only |
| **B. Measure channel health** | Medium. Shows whether we have a problem. | Low | Start with existing reports; small firmware addition later |
| **C. Set the channel before an event** | High | Medium. Every device must be set before play. | Firmware for every device type, plus Mission Control |
| **D. Switch by hand during a break** | High | High | All of C, plus a coordinated switch and recovery |
| **E. Switch automatically during play** | Slightly more than D | Very high | All of D, plus scanning and decision rules |

**Suggested path:** do A and B now. If the evidence supports going further, consider C, then D. Do not plan for E.

## What would change our mind

RDNs and LDNs already report parent signal strength, lost parents by cause, and the longest gap between parent beats. Data Node Nexus receives all of these.

Look for this pattern across several nodes at a real event:

- links drop or go quiet **while signal strength stays good**, which points to interference rather than range
- it gets worse as the venue fills up
- a Wi-Fi survey at the venue shows channel 6 is much busier than 1 or 11

If we see that after moving our own access points, the feature is worth revisiting. If signal strength is weak as well, moving or adding RDNs is the better fix.

## Before we build it

These should all be true before work starts on C or D:

- [ ] Data from an event shows that congestion is a problem.
- [ ] We can update every PDN, FDN, RDN and LDN before first use.
- [ ] We have agreed what happens to a PDN that misses the switch.

D also needs:

- [ ] A way to sign switch notices.
- [ ] Agreement that switches happen only during breaks in play.
- [ ] A bench setup with several relay hops, to test failed switches and switching back.

## Questions for the team

1. Have we seen problems at an event that we believe were caused by congestion? Which event, and what happened?
2. Which venue access points do we control, and what channels are they on?
3. Can we realistically update every PDN before an event?
4. Would choosing the channel before an event be enough, without switching during one?
