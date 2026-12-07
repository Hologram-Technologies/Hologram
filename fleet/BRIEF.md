# holospace-fleet-kernel: its brief

Written by `prism-code brief` from the registers in `model/`. Edit those, not this file.

**Thesis.** A holospace's machines and clusters never pass the device's bounds, never reach a name the person did not list, and never run container bytes other than the ones asked for by digest, each a theorem Lean's kernel proves.

**For.** The person who runs machines and Kubernetes clusters in their holospace, any agent that asks for one, and anyone who audits what a machine may use, reach or fetch.

## Guarantees

| ID | Status | Statement | Theorems |
|---|---|---|---|
| HK-991 | stated, not checked yet | A machine is admitted only when its processors, memory and disk fit the engine that would run it and this device: never more than one processor in the tab, never more processors than the device has, never memory over the engine's ceiling, never a disk over the storage budget; each refusal names what did not fit | HolospaceProfileProofs.profileInv001Holds, HolospaceProfileProofs.profileInv002Holds, HolospaceProfileProofs.profileInv003Holds, HolospaceProfileProofs.profileInv004Holds, HolospaceProfileProofs.profileInv005Holds, HolospaceProfileProofs.profileInv006Holds, HolospaceProfileProofs.profileInv007Holds |
| HK-992 | stated, not checked yet | A machine's guest connects only to a name on its list, at a public address, on port 443, over TCP: never to an unlisted name, never into a private, loopback or link-local range, never on another port, never over UDP; each refusal names what was wrong | HolospaceOutboundProofs.outboundInv001Holds, HolospaceOutboundProofs.outboundInv002Holds, HolospaceOutboundProofs.outboundInv003Holds, HolospaceOutboundProofs.outboundInv004Holds, HolospaceOutboundProofs.outboundInv005Holds, HolospaceOutboundProofs.outboundInv006Holds, HolospaceOutboundProofs.outboundInv007Holds, HolospaceOutboundProofs.outboundInv008Holds |
| HK-993 | stated, not checked yet | One more machine is added only while the count of machines, the memory of those awake and the origin's storage each have room for it; each refusal names the budget that is full | HolospaceQuotaProofs.quotaInv001Holds, HolospaceQuotaProofs.quotaInv002Holds, HolospaceQuotaProofs.quotaInv003Holds, HolospaceQuotaProofs.quotaInv004Holds |
| HK-994 | stated, not checked yet | A container image is fetched only from a listed registry and only by its digest; from the mirror whenever the mirror holds those bytes, else from the registry directly, else through the person's extension, else refused by name; never from an unlisted registry and never by a tag alone | HolospacePullProofs.pullInv001Holds, HolospacePullProofs.pullInv002Holds, HolospacePullProofs.pullInv003Holds, HolospacePullProofs.pullInv004Holds, HolospacePullProofs.pullInv005Holds, HolospacePullProofs.pullInv006Holds, HolospacePullProofs.pullInv007Holds, HolospacePullProofs.pullInv008Holds, HolospacePullProofs.pullInv009Holds |

## Defects the model must catch

| Guarantee | Defect | Last run |
|---|---|---|
| HK-991 | A machine with more than one processor is admitted in the tab | caught by contract.theorem-unproved HK-991, proof.rejected, 1 acceptance vector |
| HK-992 | A guest connects to a name that is not on its list | caught by contract.theorem-unproved HK-992, proof.rejected, 2 acceptance vectors |
| HK-992 | A listed name that resolves into a private range is connected | caught by contract.theorem-unproved HK-992, proof.rejected, 1 acceptance vector |
| HK-993 | A machine is added past the memory budget | caught by contract.theorem-unproved HK-993, proof.rejected, 1 acceptance vector |
| HK-994 | An image from an unlisted registry is served from the mirror | caught by contract.theorem-unproved HK-994, proof.rejected, 1 acceptance vector |
| HK-994 | An image asked for by tag alone is fetched from a registry | caught by contract.theorem-unproved HK-994, proof.rejected, 1 acceptance vector |
