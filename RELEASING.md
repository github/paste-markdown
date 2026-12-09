# Releasing

Releases are published by the [Publish workflow](.github/workflows/publish.yml) when a GitHub Release is
published. The `publish-npm` job publishes `@github/paste-markdown` to npmjs.com with
[npm trusted publishing](https://docs.npmjs.com/trusted-publishers) (OIDC) and
[provenance](https://docs.npmjs.com/generating-provenance-statements). No npm token is used.

## Prerequisites

The package on npmjs.com must have a trusted publisher configured (package **Settings** → **Trusted
Publisher** → **GitHub Actions**):

| Field             | Value            |
| ----------------- | ---------------- |
| Organization/user | `github`         |
| Repository        | `paste-markdown` |
| Workflow filename | `publish.yml`    |
| Environment       | _(leave empty)_  |

The trusted publisher must also allow direct `npm publish`, not staged publishing only. The workflow publishes
directly, so a stage-only publisher fails authorization even when the fields above match.

Trusted publishing works with the strictest publishing access setting, so keep 2FA required for maintainers and
token publishing disallowed. Do not add an `NPM_TOKEN` secret.

## Publishing a release

1. Make sure `main` contains the changes to release and CI is green.
2. Pick the next unused [SemVer](https://semver.org/) version and tag it `vX.Y.Z` (for example, `v1.5.5`). Check
   existing versions with `npm view @github/paste-markdown versions --registry=https://registry.npmjs.org/`.
3. [Draft a new release](https://github.com/github/paste-markdown/releases/new), create the `vX.Y.Z` tag targeting
   `main`, optionally click **Generate release notes**, and click **Publish release**.

The workflow sets the package version from the release tag, so `package.json` does not need a version bump.

Do not push a tag on its own or run the workflow manually; only a published release supplies the tag the workflow
needs.

## Verifying

1. Open the Publish run for the release in the [Actions tab](https://github.com/github/paste-markdown/actions/workflows/publish.yml)
   and check the `publish-npm` job specifically.
2. Confirm the version is on npmjs.com (it can take a few minutes to appear):

   ```
   npm view @github/paste-markdown@X.Y.Z version --registry=https://registry.npmjs.org/
   ```

## Troubleshooting

- **`npm publish` returns 404 (`E404`).** npm reports some authentication and authorization failures as 404. Check
  that the trusted publisher settings above match exactly (including the workflow filename and direct `npm publish`
  being allowed) and that the job uses
  npm 11.5.1 or later (the workflow uses Node.js 24). See [npm's troubleshooting guide](https://docs.npmjs.com/trusted-publishers#troubleshooting).
- **Sigstore/Rekor `409` (`TLOG_CREATE_ENTRY_ERROR`) during provenance.** This can be a transient transparency log
  conflict. First check whether the version was published with the `npm view` command above. If it was not,
  re-run only the `publish-npm` job for the same release. Keep provenance enabled.
- **`publish-registry` (GitHub Packages) fails.** This job is independent of `publish-npm`; a failure there does not
  affect the npmjs.com release. Do not create a new release or move the tag to fix it.

Never delete or move a published release tag to retry a publish; npm versions cannot be reused.
