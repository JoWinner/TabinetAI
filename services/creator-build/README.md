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

A deployment needs an isolated Windows runner, a managed signing key, and an HTTPS ingress. Keep the release keys, official publishing credentials, and live browser profiles outside the generated application.

## Reviewing a build in Creator’s Yard

When registering a verified candidate, include its review record with a title, a summary of the change, and the checks that actually passed. The worker accepts that record from the operator and returns it only after packaging and verification succeed. The approval manifest covers the review record as well as the package digest and installation.

Set these values for the TabinetAI main process through the installation's trusted configuration:

- TABINETAI_CREATOR_RELEASE_URL is the HTTPS service origin. A local pilot can use HTTP on 127.0.0.1 or ::1.
- TABINETAI_CREATOR_INSTALLATION_ID is the enrolled installation identifier.
- TABINETAI_CREATOR_RELEASE_TOKEN is its 32-byte token encoded as unpadded base64url.
- TABINETAI_CREATOR_PUBLIC_KEY_FILE points to the pinned Ed25519 public key in PEM format.

The renderer receives the proposal and approval status. The client validates the signed approval against the installation, candidate ID, release ID, review record, and exact package digest. Approval is available in the Yard once configured.

## Staging and opening a Windows trial

After approval, choose **Stage approved build** in the Yard. TabinetAI streams the ZIP to a temporary directory in its own profile, verifies it against the signed SHA-256 digest, and publishes the staged directory atomically. The archive is verified again before launch.

**Open isolated trial** is available on a Windows host with Windows Sandbox. The sandbox maps the staged directory read-only and verifies the archive in the guest before extraction. The trial uses a fresh guest profile with networking, clipboard, audio, video, and printer sharing disabled.

## Activating a managed Windows installation

Run the trusted launcher from an official checkout with Node 22. Give it an operator-owned JSON configuration with absolute paths for `root`, `staging`, and `publicKeyFile`, plus the enrolled `installationId`. The staging directory is the `personal-releases` subdirectory of the official TabinetAI profile. Use a local NTFS volume for managed state.

```powershell
node tools/personal-launcher/cli.cjs C:/tabinet/launcher.json activate <candidate-id> <package-sha256>
node tools/personal-launcher/cli.cjs C:/tabinet/launcher.json status
node tools/personal-launcher/cli.cjs C:/tabinet/launcher.json launch
node tools/personal-launcher/cli.cjs C:/tabinet/launcher.json rollback
```

Use the candidate ID and SHA-256 shown in the Yard's Build details. Activation checks the signed approval and probes the unpacked app in a fresh profile. It records the new selection only when the browser workspace renders and the process exits successfully. Rollback rechecks the previous retained archive and selects its own profile. The launcher commands are separate from the Yard. The launch command runs under the current Windows account. For OS-level isolation, run personal builds under a dedicated Windows account or in a VM.

In the originating Yard, open a waiting report and choose **Export checkpoint**. In the receiving version, choose **Import checkpoint** under Reports and review the waiting Minion before continuing. The checkpoint is encrypted for the current Windows account. It carries approved file references and saved assignment progress. Browser sessions and provider settings stay in their profiles. A changed input or an unresolved external action blocks continuation.

## Resuming with a local capability

Leader can request a local CSV capability for two or more completed downloads. Creator composes the requested column normalization, row combination, and duplicate removal operations, then checks the actual inputs before presenting the proposal in the report. The proposal is bound to the exact goal revision, Minion, and input digests.

**Approve and continue** rechecks the saved inputs, saves the result as a goal artifact, and puts the same Minion back in the work queue. Completed siblings are preserved. Dependent Minions wait for normal completion checks. The local tool cannot make external changes, and a checkpoint with an uncertain external effect still requires reconciliation. This pilot supports UTF-8 CSV files with matching columns. Personal application builds still need a separate production activation and run handoff path.

## Creator-authored app updates

A Creator report can request a private build from the Yard. The service receives only the report ID, operation, and expected result. It reads the configured source allowlist on the official Git commit, asks its configured model for exact text edits, rejects out-of-scope edits, and returns a candidate only after the independently configured packaging check passes. Job state and patch data are partitioned by installation. Approving a candidate preserves its ordered patch list for subsequent builds. When the official release record changes, the coordinator queues a rebuild of those approved patches on the new pinned base. The result requires fresh approval. A patch conflict or failed check leaves the approved changes available for repair.

The coordinator entry point is services/creator-build/service.cjs. Start it with the absolute path of a private operator-owned CommonJS configuration file. Supply root, officialMirror, releaseRecord, signingKeyFile, enrollments, allowedFiles, model, and packageInIsolatedRunner. The release record contains id, version, and commit. The model configuration contains baseUrl and model, with an optional token. The packaging adapter takes the checked-out candidate and must return archive bytes and actual verification checks from a disposable Windows runner. Keep coordinator credentials and the user's live profile outside that runner. Use one coordinator process per state directory, and put the loopback listener behind your authenticated HTTPS ingress.

## Official Windows installer

The repository's Windows verification workflow builds the NSIS Setup executable, installs it in a disposable GitHub-hosted Windows runner, and tests managed activation and rollback against the installed application. The `tabinetai-windows-setup` artifact contains the installer and its SHA-256 checksum. Use the installer and checksum from the same successful run when promoting an official version to the private TabinetAI GitHub Releases page. This installer currently has no Windows code-signing certificate. Creator's per-installation manifests use a separate Ed25519 key.

GitHub Releases can distribute the official installer without a hosting account. A single-installation Creator service can listen on loopback without a public endpoint. It still needs a model connection and an isolated Windows packaging environment before it can build private updates.
