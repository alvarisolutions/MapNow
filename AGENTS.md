# MapNow project handover

## Start here

- Check the branch, revision and local changes with `git status -sb` and `git rev-parse --short HEAD`. The reference branch is `prod`. The application described here runs locally with fictional inputs.
- Read the [product brief](MapNow_Requirements_and_Architecture.md) for intended outcomes, the [implementation register](docs/implementation.md) for current capabilities and open gates, and the [verification record](docs/evidence/verification.md) for evidence.
- Help an environmental consultant produce a reviewable draft faster, including corrections and specialist referrals. For a design change, verify that the affected maps, area table and current report wording agree. If survey coverage is incomplete, preserve the hold and identify the omission while allowing independent work to continue.

## Work and verify

Follow [local setup](README.md) with Node 24 LTS, `npm ci` and `npm run dev`. Keep the server on loopback and use a separate local workspace for test runs. Storage is unencrypted. Use trusted synthetic files only. Keep credentials, real project data and individual trial records out of this public repository.

For application changes, run `npm test`, `npm run test:local`, `npm run build` and `npm run test:browser`. Check the resulting diff, including regenerated evidence. Preserve the original kit and blank observation log. Connected tests require a separately authorised synthetic environment.

## Next evidence needed · 27 December 2026

The 26 December record covers local automated checks. Independent consultant performance and live readiness remain unverified.

For an authorised trial, follow the [facilitator notes](docs/consultant-trial/README.md). Observe an unaided attempt before any demonstration. Provide only the participant pack. Time the existing and proposed workflows from complete brief to internal acceptance, including waits, corrections and review. Keep all five agreed pairs, failures and timeouts visible. Record retests separately. The proposed target is at least a 50% reduction in median elapsed time with every critical fault caught and none accepted.

After substantive work, update the existing implementation or verification record with the revision, checks performed, open limitations and next action. Keep trial targets separate from measured results.
