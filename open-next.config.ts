import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Minimal config: no incremental cache binding, so nothing is provisioned.
export default defineCloudflareConfig({});
