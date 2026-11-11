# Creator private-release pilot

The build worker and launcher policy can be exercised with Node 22.

```powershell
node --test scripts/creator-*-check.cjs
```

## Running the build worker

Call the worker in a disposable Windows environment. Supply a read-only mirror of the official repo, an operator-maintained release record with an exact commit, a private patch lookup scoped to the authenticated installation, and a writable job directory. Each patch is addressed by SHA-256. Set the editable files in the worker policy independently of the request. A candidate that fails to apply or verify never becomes eligible for approval.

The Windows packaging adapter uses the pinned npm CLI, a preinstalled dependency seed matched to the release lockfile, and an acceptance check supplied by the operator. It runs the existing Windows packaging command with publishing disabled. The output is a ZIP of the unpacked application.

## Delivering a personal build

The release broker requires an authenticated installation principal from its caller. It approves the exact current candidate and digest and signs a time-limited manifest. The local file store keeps artifact bytes, the approved manifest, and the revision counter in installation-scoped storage. Run one broker process per store directory. The launcher policy verifies audience, signature, digest, and revision before invoking its staging adapter. Its active-version pointer only changes after the staged version passes readiness.

The authenticated delivery server accepts a separate 32-byte enrollment token for each installation and stores only the token digest in its configuration. Keep the service on loopback behind a trusted HTTPS ingress for remote access. The server serves review metadata, accepts approval for an exact digest, and returns the approved manifest and archive through installation-scoped endpoints.

A deployment still needs the isolated Windows runner, a managed signing key, an HTTPS ingress, and trusted Windows staging and readiness adapters. Wire those services before enabling delivery to users. Keep the install pointer, release keys, official publishing credentials, and live browser profiles outside the generated application.
