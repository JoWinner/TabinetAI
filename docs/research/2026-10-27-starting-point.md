# Tabinet: starting research brief

Date: 2026-10-27
Status: Proposed experiment; no implementation or benchmark results yet.

## Purpose

Build a browser work environment in which a user gives one goal and the system performs many related tasks with different inputs. Investigate how much reasoning can be shared across those tasks while preserving each task's correctness and evidence.

The existing Tabinet installation and other projects are references and possible experimental equipment. They do not determine the architecture.

## Initial observations

- The installed Tabinet process is running at `C:\Users\Winner\AppData\Local\Programs\Tabinet\Tabinet.exe`.
- The owner confirms the running workspace had three columns containing six tabs. The earlier screenshot showed only a portion of that workspace and did not establish the total count.
- The application source is on GitHub at `https://github.com/JoWinner/tabinet-app`. At initial inspection, this local folder contained only an initialized Git repository; that local state did not imply the application lacked a codebase.
- Window inspection works. Independent programmatic control of its browser columns has not been established.

## Central hypothesis

Several tasks can sometimes share a reasoning decision even though their page contents and inputs differ. If the runtime recognizes the relevant common situation, it can ask for one parameterized decision and bind it to each worker's own data.

A worker retains its own state, permissions, target, input values, and evidence. Shared reasoning must not transfer another worker's observed facts or imply another worker's success.

Working name: shared-decision execution. This is a proposed design, not a claim of prior-art novelty or demonstrated savings.

## Mechanism to investigate

1. Each worker observes its assigned page and produces a compact description of the facts and available actions relevant to the goal.
2. The scheduler groups workers whose next decision is equivalent under the task's requirements. Visual similarity alone is insufficient.
3. A reasoning request produces a parameterized decision, its applicability conditions, and expected evidence of success.
4. Each worker checks those conditions against its own page and binds its own values before executing.
5. Workers with incompatible state leave the group. They receive another shared decision where possible, or individual reasoning where necessary.
6. Every worker checks its own result. A later compatible state may allow it to join a group again.

Reusable code, cached observations, shared decisions, and unique content generation are separate sources of cost. Measure each rather than attributing all savings to one mechanism.

## Experiment 01

Use controlled browser pages containing fictional product records. Give one goal: identify the qualifying option for each assignment under its own price and availability constraints, and return the facts supporting that selection.

Begin with 16 assignments. Vary product values, ordering, and availability. Include several page structures and controlled failures: delayed loading, a moved control, stale state, and an item becoming unavailable. Keep the correct answer available to the evaluator, outside the worker's input.

Compare three modes on identical workloads:

- Independent reasoning for each assignment.
- Reusable deterministic workflows without shared online reasoning.
- Shared decisions with individual condition checks and divergence handling.

This comparison must establish whether shared decisions add value beyond ordinary scripting. Run larger batches only after correctness and useful differences are understood.

## Measurements

- Verified result accuracy, including false success reports and cross-worker data mixups.
- Model requests and actual usage reported by the provider, including setup, learning, validation, coordination, retries, and final synthesis.
- Wall-clock time, peak memory, CPU use, and browser responsiveness.
- Fraction of assignments served by each shared decision; split, rejoin, and escalation counts.
- Cold runs including discovery costs and later runs reusing artifacts, reported separately.
- Identical quality requirements and recorded configuration for each comparison mode.

Do not equate fewer requests with fewer tokens, or fewer tokens with lower total cost. Record input, cached input, output, reasoning usage where exposed, and non-model resources separately.

## Exit decision

Continue if shared decisions preserve the required correctness and provide a measurable advantage over both comparison modes on a useful class of tasks. If grouping costs exceed its benefit, identify where direct execution is preferable and revise the hypothesis.

The first milestone is a reproducible result with individual evidence, not a claim of hundreds of autonomous agents or a particular cost reduction.

## Architecture deliberately left open

Browser engine, display technology, page-control transport, model provider, subscription integration, and the number of active workers remain experimental choices. Select them for the test requirements and replace them when evidence supports doing so.

Next engineering decision: determine the minimum observation/action interface needed by the experiment, then select a development harness that exposes it without interfering with the user's current browser work.
