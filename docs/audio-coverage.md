# Audio coverage

## Ability readiness, pickups and shops · v0.19.44

On v0.19.43, collecting Gold and a Soul, recharging the Crossbow and Grave Rush, and buying an Angel upgrade produced no action sound in either mode. The wallet, Gold counter and acquired card updated. The shop's status line stayed empty after the purchase. During a Crossbow recharge the countdown could round down to 0.0 s before the next shot was available.

The following events use the effects volume and mute control. The HUD uses steady marks and text with either visual-effects setting.

| Event | When the cue plays | Sound and repetition | Visible feedback |
| --- | --- | --- | --- |
| Crossbow shot and reload | An accepted shot releases a bolt. The active reload timer then reaches zero. | A string release followed by one quieter latch when the next shot is available. Pressing Shoot during reload is silent. | The firing pose and bolt show the shot. The countdown rounds up to a tenth of a second. A check appears on Shoot when ready. |
| Grave Rush | The spent charge completes its recharge during play. | Two rising metallic notes. A refused launch or a refunded landing produces no recharge cue. | Countdown, then a check on Rush. A blocked boss path shows BOSS. |
| Rewind | The recorded history covers the selected duration and the recharge has expired. Starting a reversal is a separate event. | Two rising glass notes when ready. Three falling notes on activation. HUD refreshes, save restoration and reverse playback emit no readiness sounds. | The longer of the history and cooldown waits counts down. A check marks readiness. RUSH identifies a temporary lock during Grave Rush. The playback indicator identifies the reversal. |
| Time slow, fire shield and automatic Crossbow blast | A previously spent timer expires and the owned effect is still available after contacts in that frame. | A quiet paired tap. Simultaneous recoveries share one cue. | A brief line names each newly available effect. |
| Gold | A collectible enters reach and increases the run's Gold count. | A short metallic tick. Gold collected in the same frame shares a receipt. Ticks less than 65 ms apart share one sound. | Gold counter and a numbered pickup receipt. |
| Soul | A pickup scores and increases the wallet. A full wallet or a score-only practice pickup uses a separate cue. | A rising glass pair for a banked Soul, one note for score only. A Soul takes sound priority over Gold collected in the same frame. The receipt includes both. | +1 Soul or Soul · score only. Rejected pickups produce no credit or receipt. |
| Angel and Devil purchases | An offered upgrade is applied and the quoted currency is debited. | One ascending purchase phrase. Spent cards, redrawing the shop and reopening a saved deal are silent. | Acquired card, new balance and a receipt naming the upgrade and its price in Gold or HP. |
| Vendor healing | The player pays for one restored heart. | One softer rising pair per paid heal. | Restored health, remaining Gold and the healing receipt. At full health the button is disabled. |
| Vendor reroll | An available reroll is spent and the offers change. | Three short wooden strikes per reroll. | New offers and remaining rerolls. |
| Rejected transaction | A vendor quote cannot be met, a Reliquary price changed, or a permanent purchase or refund cannot be saved. | Two low, falling taps. Repeated refusals within 220 ms share a sound. | The shop gives the reason. |
| Reliquary purchase or refund | The wallet and rank change is durably accepted. | An ascending purchase phrase or the descending refund phrase. Opening or cancelling the confirmation is silent. | Rank, wallet and a written price or refund including the fee. |

Campaign releases pickup and vendor confirmations after its save succeeds. A storage retry presents a pending confirmation once. Reloading a committed attempt restores the inventory and balances without replaying receipts. Endless confirms a banked Soul after the wallet write, including when the player chooses Retry save. Leaving a failed Soul pickup produces no Soul cue.

Run `node tests/browser-forest-campaign.js --run-feedback` for the touch, mute, Web Audio and save-retry checks. Use `GRIM_RENDERER=webgl` for the WebGL path. The separate `--sound-settings` pass measures both volume channels and verifies interruption recovery.

The next audit covers damage, healing from non-shop sources, death and revival. Physical phone speaker balance and first-time recognition remain field measurements.
