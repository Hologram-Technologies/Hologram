# holospace-voice-kernel: its brief

Written by `prism-code brief` from the registers in `model/`. Edit those, not this file.

**Thesis.** A voice loop that never opens the microphone without the person, never sends their voice out of a private holospace, and never talks over them, each a theorem Lean's kernel proves.

**For.** The person who talks to their holospace, and anyone who audits what its voice loop may hear, send or say.

## Guarantees

| ID | Status | Statement | Theorems |
|---|---|---|---|
| HK-70 | proved | The microphone opens only on the person's own action, never for an agent, a model's reply or another script; speech is transcribed and spoken in the tab, and by a remote engine only for an open holospace on the person's yes; a recording is kept only on the person's yes | HolospaceVoiceProofs.voiceInv001Holds, HolospaceVoiceProofs.voiceInv002Holds, HolospaceVoiceProofs.voiceInv003Holds, HolospaceVoiceProofs.voiceInv004Holds, HolospaceVoiceProofs.voiceInv005Holds, HolospaceVoiceProofs.voiceInv006Holds, HolospaceVoiceProofs.voiceInv007Holds, HolospaceVoiceProofs.voiceInv008Holds, HolospaceVoiceProofs.voiceInv009Holds, HolospaceVoiceProofs.voiceInv010Holds, HolospaceVoiceProofs.voiceInv011Holds |
| HK-72 | proved | The voice loop starts only on the person's press and stops at once on their release; speech always interrupts the answer and the assistant never speaks over the person; nothing is transcribed, answered or spoken out of order | HolospaceTurnProofs.turnInv001Holds, HolospaceTurnProofs.turnInv002Holds, HolospaceTurnProofs.turnInv003Holds, HolospaceTurnProofs.turnInv004Holds, HolospaceTurnProofs.turnInv005Holds, HolospaceTurnProofs.turnInv006Holds, HolospaceTurnProofs.turnInv007Holds, HolospaceTurnProofs.turnInv008Holds |

## Defects the model must catch

| Guarantee | Defect | Last run |
|---|---|---|
| HK-70 | An agent opens the microphone | caught by contract.theorem-unproved HK-70, proof.rejected, 2 acceptance vectors |
| HK-70 | A private holospace's voice is sent to a remote engine | caught by contract.theorem-unproved HK-70, proof.rejected, 2 acceptance vectors |
| HK-72 | The assistant keeps speaking when the person speaks (no barge-in) | caught by contract.theorem-unproved HK-72, proof.rejected, 1 acceptance vector |
| HK-72 | The person's release leaves the loop running | caught by contract.theorem-unproved HK-72, proof.rejected, 2 acceptance vectors |
