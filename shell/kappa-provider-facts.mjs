// kappa-provider-facts.mjs: what a person needs to compare the stores a bucket's blocks can be kept on.
//
// Facts only, for showing. Nothing in the reading or writing code uses a price, a limit or a note to choose a store:
// the order sources are asked in is fixed by kind (kappa-sources.mjs arrange) or set by the person.
//
// Every row was read from the provider's own pages on AS_OF. List prices, per TB per month, in the currency given.
// `confirmed: false` marks a figure that was not found on a primary page that day; `approx: true` one the page gives
// as a range or that depends on region. A row a page cannot show honestly without its small print carries it in
// `smallPrint`, and a page that shows the price shows those lines with it. `via` is the PROVIDERS id that reaches it
// (kappa-providers.mjs); "custom" means the person gives the endpoint.
export const AS_OF = "2026-12-11";

const row = (label, via, storage, egress, free, smallPrint = [], more = {}) => Object.freeze({ label, via, storage, egress, free, smallPrint: Object.freeze(smallPrint), confirmed: true, approx: false, ...more });

export const PROVIDER_FACTS = Object.freeze({
  "fil-one": row("Fil One (Filecoin)", "custom", "$5.99", "free", null, ["Minimum charge $5.99 a month.", "A new service in 2026."]),
  "idrive-e2": row("IDrive e2", "custom", "$6", "free up to 3 times what is stored", "10 GB", ["Minimum charge is 1 TB.", "Egress above 3 times the stored amount is billed."]),
  "telnyx": row("Telnyx", "custom", "$6", "free", null, ["Its S3 behaviour was not confirmed."], { approx: true, confirmed: false }),
  "hetzner": row("Hetzner", "hetzner", "EUR 6.5", "EUR 1 per TB", null, ["Keys are made in its console only.", "Price depends on the plan's included amount."], { approx: true }),
  "backblaze-b2": row("Backblaze B2", "backblaze-b2", "$6.95", "free up to 3 times what is stored", "10 GB", ["Egress above 3 times the stored amount is billed.", "No minimum charge or minimum storage time."]),
  "ovhcloud": row("OVHcloud", "custom", "EUR 7", "free", null, [], { approx: true, confirmed: false }),
  "wasabi": row("Wasabi", "wasabi", "$7.99", "free", null, ["Anything deleted before 90 days is billed for the full 90 days.", "Minimum charge is 1 TB.", "Free egress is for use up to about what is stored."]),
  "impossible-cloud": row("Impossible Cloud", "custom", "EUR 7.99", "free, fair use", null, ["Regions in the EU only."]),
  "scaleway": row("Scaleway", "scaleway", "EUR 8 one zone, EUR 16 several zones", "EUR 0.01 per GB", null, ["Prices rise on 2027-01-01."]),
  "akave": row("Akave (Filecoin)", "custom", "$14.99", "free", null),
  "filebase": row("Filebase", "filebase", "$15", "free over S3; billed over IPFS gateways", "5 GB", ["Also pins to IPFS; whether it pins BLAKE3-addressed blocks was not tested."]),
  "cloudflare-r2": row("Cloudflare R2", "cloudflare-r2", "$15", "free", "10 GB", ["Rises to $18.50 in 2027.", "Requests are billed per million."]),
  "vultr": row("Vultr", "vultr", "$18", "$0.01 per GB", null),
  "tigris": row("Tigris", "custom", "$20", "free", "5 GB"),
  "digitalocean": row("DigitalOcean Spaces", "digitalocean", "$20", "$0.01 per GB", null, ["Sold as a monthly plan with included storage and transfer."], { approx: true }),
  "linode": row("Akamai (Linode)", "linode", "$20", "$0.005 per GB", null, ["It rejected the checksums current S3 SDKs send by default."], { approx: true }),
  "google-cloud": row("Google Cloud Storage", "google-cloud", "$20", "$0.12 per GB", null, ["Needs its S3-compatible endpoint and HMAC keys, not a service-account file."], { approx: true, confirmed: false }),
  "aws-s3": row("Amazon S3", "aws-s3", "$23", "$0.09 per GB", null, ["Requests are billed per thousand."]),
  "oracle": row("Oracle Cloud", "custom", "$25.50", "10 TB a month free", "20 GB", [], { confirmed: false }),
  "storj": row("Storj", "custom", "$7", "$7 per TB", null, ["The company has been in Chapter 11 since 2026-07-26."]),
});

/** What every store here has in common, to show once beside the table. */
export const COMMON_SMALL_PRINT = Object.freeze([
  "You sign up with the provider and accept its terms yourself. Your keys stay in this tab and go only to that provider's own host.",
  "The provider bills you directly. Prices here are list prices read on the date shown and can change.",
  "To use a store from a web page, its bucket must allow this site in its cross-origin (CORS) settings.",
  "A store is never trusted for what it returns: every block is checked against its address when read.",
  "A provider can delete or withhold your data under its own terms. Keeping the same blocks on a second store is the protection.",
]);
