# Creator private-release pilot

## Capability updates in the official Windows app

For **Count nonblank lines**, open the blocked report in Creator’s Yard and select **Build capability update**. The configured model proposes steps from the installed text operations. Tabinet checks those steps on known inputs before displaying the revision for approval. Select **Approve and activate update**, then **Resume Minion**. The original goal uses its saved file after verifying its identity and contents. Proposals shows the active revision and its rollback control. Each installation signs its own update records. A different official commit requires a new review.

## Full personal Windows builds

The pilot uses the private GitHub repository for official source and CI. Personal source, build results and enrollment stay on the PC. Enable Windows Sandbox on Windows Pro, restart if Windows prompts you, and open Windows Sandbox once from Start to finish installing the client and its `wsb.exe` command.

From the trusted checkout, start the pilot with Node 22 and a full, independently verified base commit. Use a distinct release ID for each commit. An installed Setup build must contain the pilot integration. Omit `-InstalledApp` to use the development app for verification.

```powershell
.\services\creator-build\pilot.ps1 -ReleaseId <release-id> -Commit <full-sha> -InstalledApp <TabinetAI.exe>
```

The script builds an offline dependency seed from the pinned base and records its SHA-256, lockfile SHA-256 and exact Node version in `creator-pilot/official.json` under the official app profile. It starts TabinetAI with the trusted checkout location. The official app automatically generates an Ed25519 manifest key and enrollment token, stores them under Windows account encryption, and starts the coordinator on a loopback port. Creator uses the AI connection selected in TabinetAI, with the existing signed-in Codex CLI as the fallback. The sandbox receives no provider settings, tokens, browser profile, Git history or publishing credentials.

In a tagged Windows build containing the checksum integration, choose **Proposals → Set up local builds** and select the official checkout. Setup verifies the tag against the commit embedded in the running app and prepares the local dependency seed using Windows x64 Node 22.20.0. The build and verification scripts ship as resources of the official installation.

For a new operation, ask Master to download a sample and save its **Adler-32 checksum** as eight lowercase hexadecimal digits. The official checksum module has no implementation. Creator can edit one JavaScript function that updates an integer state for a single byte. Trusted source checks accept bounded arithmetic and reject imports, calls, property access and loops. The separate text recipe still supports **Count nonblank lines**.

Open the waiting report and select **Request private build**. The local build service checks out the pinned commit, applies the scoped patch, and submits it to the offline Windows runner. A second, clean guest receives the exact archive and an independent challenge. The expected checksum stays on the host. The service offers approval only after the returned answer matches. Review and activate the candidate in Proposals, then choose **Open active version with checkpoint** on the report. In the personal version choose **Resume Minion**. The personal version rechecks the input, writes the report, and reads the file back before marking that Minion finished. Additional online work may require a new sign-in.

On the tested PC, Windows App Control prevented the pinned esbuild and app-builder executables from running in Windows Sandbox. The installed v2.0.0 app reached the real Adler-32 blocker. A completed private activation and continuation on this PC still require an isolated Windows environment that can run the pinned tools and Electron. Hosted CI uses a synthetic patch and synthetic checkpoint. Personal patches, enrollments, downloads and recordings stay local.

To advance a verified release, repeat the command with its release ID and commit. The same local installation queues its approved patch for independent checks on the new base. Approve the new candidate before activating it. A conflict leaves the previous version available and offers a repair for the pilot capability. Rollback selects the previous verified build with its separate profile.

The CLI below also supports direct host launch for existing development fixtures. For actual personal updates, use the Yard controls, which perform launch and readiness checks inside Windows Sandbox.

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

A remote deployment needs an isolated Windows runner, a managed signing key, and an HTTPS ingress. The local pilot binds to loopback and uses a Windows-account-encrypted key. Keep the release keys, official publishing credentials, and live browser profiles outside the generated application.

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

For a same-account development fixture, open a waiting report and choose **Export checkpoint**. In the receiving version, choose **Import checkpoint** under Reports and review the waiting Minion before continuing. The exported file is encrypted for the current Windows account. Use the separate **Open active version with checkpoint** command to transfer to a Windows Sandbox guest.

## Resuming with a local capability

Leader can request a local CSV capability for two or more completed downloads. Creator composes the requested column normalization, row combination, and duplicate removal operations, then checks the actual inputs before presenting the proposal in the report. The proposal is bound to the exact goal revision, Minion, and input digests.

**Approve and continue** rechecks the saved inputs, saves the result as a goal artifact, and puts the same Minion back in the work queue. Completed siblings are preserved. Dependent Minions wait for normal completion checks. The local tool cannot make external changes, and a checkpoint with an uncertain external effect still requires reconciliation. The CSV path supports UTF-8 files with matching columns.

## Creator-authored app updates

A Creator report can request a private build from the Yard. The service receives only the report ID, operation, and expected result. It reads the configured source allowlist on the official Git commit, asks its configured model for exact text edits, rejects out-of-scope edits, and returns a candidate only after the independently configured packaging check passes. Job state and patch data are partitioned by installation. Approving a candidate preserves its ordered patch list for subsequent builds. When the official release record changes, the coordinator queues a rebuild of those approved patches on the new pinned base. The result requires fresh approval. A patch conflict or failed check leaves the approved changes available for repair.

The coordinator entry point is `services/creator-build/service.cjs`. The app starts it directly in the one-installation pilot. A separate operator-owned deployment can supply `root`, `officialMirror`, `releaseRecord`, `signingKeyFile`, `enrollments`, `allowedFiles`, `model`, and either `sandbox` or `packageInIsolatedRunner` in an absolute CommonJS configuration file. The built-in Sandbox adapter needs a pinned offline seed and an independently controlled acceptance script. Keep coordinator credentials and the user's live profile outside the runner. Use one coordinator process per state directory. Remote delivery requires an authenticated HTTPS ingress.

## Official Windows installer

The repository's Windows verification workflow builds the NSIS Setup executable, installs it in a disposable GitHub-hosted Windows runner, and tests managed activation and rollback against the installed application. A manual workflow run with **Retain the verified installer** selected stores the `tabinetai-windows-setup` artifact. It contains the installer and its SHA-256 checksum. Use the installer and checksum from the same successful run when promoting an official version to the private TabinetAI GitHub Releases page. This installer currently has no Windows code-signing certificate. Creator's per-installation manifests use a separate Ed25519 key.

GitHub Releases can distribute the official installer without a hosting account. A single-installation Creator service can listen on loopback without a public endpoint. It still needs a model connection and an isolated Windows packaging environment before it can build private updates.
