# Publishing RDX

## Creator-only terminal beta

Terminal refinements can be tested by publishing only `@lexibase/create-rdx`
with an unused `<next-patch>-beta.<attempt>` version and `--tag beta`.
Its template keeps the stable framework
dependency. Do not run stable `release:prepare` or generate a documentation
snapshot for each terminal experiment. Keep these prerelease versions on the
beta branch until the behavior is approved.

```sh
pnpm --filter @lexibase/create-rdx publish --tag beta --access public --no-git-checks
npm view @lexibase/create-rdx dist-tags
```

Commit and validate the beta branch first. `--no-git-checks` permits publication
from that beta branch instead of `main`; publication remains a manual action.
Confirm that `beta` points to the intended prerelease and `latest` still points
to the stable creator. Test in a fresh directory:

```sh
pnpm --config.minimumReleaseAge=0 --config.dlxCacheMaxAge=0 create @lexibase/rdx@beta docs-terminal-beta
```

The age override applies to this test command; it does not change global policy.
For later attempts, increment only the creator prerelease number,
and keep publishing with the beta tag. Once approved, restore the creator's
stable baseline version before adding a patch changeset and preparing the stable
release through the normal workflow. Stable package versions and documentation
are advanced once, rather than once per terminal experiment.

## Automated preparation

Accumulate compatible fixes and features for the next grouped release. Write one
public release note in `apps/web/changelog/<version>.md` when there are changes to
announce. Group them by what readers can use or what they need to do. Routine
patches can share a later note. Include any public note with the version updates
and documentation snapshot in the release PR.

Use Changesets to record package changes and the RDX command to prepare a grouped
release. Tooling is a workspace development dependency; generated projects do not
install it. Run these commands from the repository root:

```sh
pnpm release:note
pnpm release:plan
pnpm release:prepare
```

`release:note` asks which public packages changed, the bump type and an English
summary. Choose patch for fixes, minor for compatible features and major only
for incompatible public API changes. Review the framework's bump severity;
dependency propagation cannot decide whether a feature deserves a framework
minor. The framework and creator share their release number; the runtime, UI,
types, core and optional plugins keep independent versions. For plugin-only
releases, include the framework in the note to select a documentation edition.

`release:plan` previews the affected packages without applying versions or
snapshots. When `@lexibase/rdx-ui` moves to a new major, the plan also shows the
runtime's `@lexibase/rdx-ui` peer range moving to that version, and preparation
writes it to `@lexibase/rdx-next`. Changesets does not update this range because
it is not a workspace range. Include `@lexibase/rdx-next` in the same release:
without it, preparation stops before consuming notes, since the published runtime
would keep the old range. `release:prepare` consumes the pending notes, updates package versions
and dependencies, pins the template's framework version, promotes the root
changelog, refreshes the public package table and generates publication commands
for only the changed packages. It updates the lockfile offline and builds the
small dependency set needed by `docs:version`; it does not build every website
or run the installed-package test suite. This build streams its logs and skips
writing new cache artifacts before taking the snapshot. Stop development watchers before
preparing a release so they do not compete with those package builds.

The command publishes the documentation edition locally using the existing
`docs:version` command, preserving historical snapshots, redirects and Canary.
It formats the resulting snapshot and release files before you stage them.
No Git commit, tag, push, GitHub Release or npm publication happens automatically.

To create a local commit after snapshot generation and formatting, opt in with:

```sh
pnpm release:prepare --commit
```

This stages the generated release paths and consumed tracked notes, then commits
them as `chore(release): prepare RDX <version>`. Other staged files are excluded
with Git's `--only` option. The default command keeps edits uncommitted, and
`--dry-run --commit` still performs no Git writes. Push, tags and publication
remain separate from preparation. Commit hooks and any configured signing still run normally;
a hook failure leaves the prepared files available for review.

Review the generated diff and any required migration guidance, then commit one
release PR. Local verification should focus on changed behavior. GitHub Actions
runs `pnpm check` and the full packed-installation suite; do not repeat that full
suite locally for routine release preparation. Reproduce a specific failing
scenario locally when needed.

Preparation makes ordinary working-tree edits, without backup copies or automatic
rollback. If a step fails after versioning, inspect the diff and follow the
reported command to finish the remaining steps; consumed notes and updated
versions stay available for review. Install workspace dependencies first so the
offline lockfile update has the required metadata.

Preparation creates no tag or GitHub Release. Publication does, as described in
[Tag the release on GitHub](#tag-the-release-on-github).

## Release workflow: one PR

Prepare each release in a single PR containing the implementation, package
versions, migration guidance, changelog, updated guides and documentation
snapshot. Validate the workspace and installed archives together before merging.

Publish ready live guides with `pnpm --filter web docs:version <release>`.
Patch and minor releases replace the published edition of their major in the
manifest and dropdown; a new major adds an edition and preserves earlier majors.
Canary remains the independent development documentation. Commit the updated
`versions.json`, its generated `redirects` map and the new snapshot directory in
the release PR. Historical directories are retained; their URLs redirect to the
latest edition of the same major. Existing labels cannot be reused, and releases
must advance within their major. Do not edit or delete redirect history.

1. Merge the tested release PR into `main`. The documentation deployment can run
   automatically from that merge.
2. Publish the packages from the merged release in dependency order. Use the
   manually dispatched GitHub Actions workflow after configuring Trusted Publishing,
   or follow the terminal commands in the release checklist.
   Before a terminal publish, run `pnpm build` from the merged checkout so
   every archive includes current compiled files and runtime templates.
3. Verify each exact version and its intended dist-tag in npm, allowing for
   registry propagation. Elapsed time alone is not confirmation.
4. Verify a fresh public-registry installation. Refresh the creator's local cache
   when needed with `pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest`.
   This refresh does not bypass pnpm release-age policies.

Do not open a second PR solely to release the documentation or wait for npm
publication before creating the snapshot. Code and documentation ship in the
same PR; npm publication follows the merge. Record confirmed publication details
with the next appropriate change rather than requiring another documentation-only
release PR.

This workflow supersedes the former packages-first, separate-documentation-PR
process and takes precedence over the historical checklists below.

### Publish with GitHub Actions

Run **Publish RDX** from `main` and enter the version shown in
`release-manifest.json`, generated by `pnpm release:prepare`. Leave **publish**
unchecked for a dry run. The workflow builds the workspace packages, packs the
planned archives, checks their versions on npm, and uploads them for inspection.

For the first real release, configure a GitHub Actions Trusted Publisher in
each package's npm settings. Use owner `lexibase`, repository `rdx`, workflow
filename `publish.yml`, no environment name, and allow `npm publish`. Configure
this near the first publish because unused configurations expire after two days.
The workflow requests short-lived OIDC credentials in its publish job.

For a package debut, run a dry run first to get the verified archive and see
which package needs an initial authenticated publish. Trusted Publishing is
configured on an existing npm package. If the new package depends on unpublished
versions from the same release, publish those verified dependency archives in
dependency order before publishing the new package. After its `latest` tag is
visible, run the workflow to publish the remaining archives.

After the release PR merges, run the workflow with **publish** checked. It waits
up to 35 minutes for push CI on that exact `main` commit and prints the CI run
link if CI fails or the wait expires. After CI passes, it publishes the verified archives in dependency order,
waiting up to 10 minutes for each new version and its `latest` tag before
continuing. The publish job checks the entire release for missing packages and
version conflicts before uploading any archive. If a run
stops partway through, rerun it for the same version. Existing versions with the
correct tag are skipped. If a version already exists under a different tag,
inspect it on npm before retrying.

### Tag the release on GitHub

After npm publication, the workflow's `github-release` job tags the commit that
prepared the release as `v<version>` and creates its GitHub Release. The commit
comes from the history of `release-manifest.json`, so the tag stays correct even
when other commits reach `main` before publication. The Release title and
introduction come from the public note in `apps/web/changelog/`, followed by a
link to the full note on the site and the published packages. A release without
a note uses its section of the root `CHANGELOG.md`. The newest version is marked
as the latest Release.

The job is safe to rerun: an existing Release is kept, and a tag that points to a
different commit stops the job. After a terminal publication, or to fill in
missing Releases, run the same script with your GitHub CLI login. Preview first:

```sh
pnpm release:tag 7.2.0 --dry-run
pnpm release:tag 7.2.0
```

`pnpm release:tag --all` covers every version recorded in `release-manifest.json`
and published to npm, oldest first, so the newest Release ends up on top.
Versions before 5.0.0 predate the manifest and are not tagged.

### Publish the official changelog

Keep the note in the release PR. Preview deployments show all notes for review.
In production, the site checks whether both `@lexibase/rdx` and
`@lexibase/create-rdx` have published the version before including its note in
the changelog, RSS feed, or Markdown export. The documentation snapshot can
deploy from the merge while the note is pending. The registry is queried during
the build.

Set up the automation once for the official site:

1. Enable **Automatically expose System Environment Variables** in the Vercel
   project so the build can detect the production environment and deployment ID.
2. Create a [Vercel Deploy Hook](https://vercel.com/docs/deploy-hooks) for the
   `main` branch and save its URL as the `VERCEL_CHANGELOG_DEPLOY_HOOK` Actions
   secret in `lexibase/rdx`.

When the release commit includes `apps/web/changelog/<version>.md` or
`<version>.mdx`, the workflow requests a production redeploy in the
`deploy-changelog` job after npm publication is verified. Patches without a
public note use the regular deployment from the merge. For releases with a note,
check the extra deployment in Vercel. If the hook request fails, retry the
failed job. If npm is unavailable during the site build, retry the Vercel
deployment after the registry recovers. After a terminal publication with a
note, verify npm and redeploy the latest `main` from Vercel.

## Prepared grouped release: RDX 8.0.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 3.0.0   |
| @lexibase/rdx-core       | 5.0.0   |
| @lexibase/rdx-ui         | 5.0.0   |
| @lexibase/rdx-versioning | 2.0.0   |
| @lexibase/rdx-i18n       | 2.0.0   |
| @lexibase/rdx-changelog  | 0.2.0   |
| @lexibase/rdx-next       | 8.0.0   |
| @lexibase/rdx            | 8.0.0   |
| @lexibase/create-rdx     | 8.0.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The publish workflow tags the release on GitHub. After a terminal publication,
run `pnpm release:tag 8.0.0`. The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.4.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 4.4.0   |
| @lexibase/rdx-next   | 7.4.0   |
| @lexibase/rdx        | 7.4.0   |
| @lexibase/create-rdx | 7.4.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The publish workflow tags the release on GitHub. After a terminal publication,
run `pnpm release:tag 7.4.0`. The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.3.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.10.0  |
| @lexibase/rdx-core       | 4.1.0   |
| @lexibase/rdx-ui         | 4.3.0   |
| @lexibase/rdx-versioning | 1.5.0   |
| @lexibase/rdx-i18n       | 1.0.17  |
| @lexibase/rdx-changelog  | 0.1.9   |
| @lexibase/rdx-next       | 7.3.0   |
| @lexibase/rdx            | 7.3.0   |
| @lexibase/create-rdx     | 7.3.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The publish workflow tags the release on GitHub. After a terminal publication,
run `pnpm release:tag 7.3.0`. The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.2.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 4.2.1   |
| @lexibase/rdx        | 7.2.1   |
| @lexibase/create-rdx | 7.2.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The publish workflow tags the release on GitHub. After a terminal publication,
run `pnpm release:tag 7.2.1`. The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.2.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 4.2.0   |
| @lexibase/rdx-next   | 7.2.0   |
| @lexibase/rdx        | 7.2.0   |
| @lexibase/create-rdx | 7.2.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The publish workflow tags the release on GitHub. After a terminal publication,
run `pnpm release:tag 7.2.0`. The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.1.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 4.0.1   |
| @lexibase/rdx-ui         | 4.1.0   |
| @lexibase/rdx-versioning | 1.4.10  |
| @lexibase/rdx-i18n       | 1.0.16  |
| @lexibase/rdx-changelog  | 0.1.8   |
| @lexibase/rdx-next       | 7.1.0   |
| @lexibase/rdx            | 7.1.0   |
| @lexibase/create-rdx     | 7.1.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 7.0.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.9.0   |
| @lexibase/rdx-core       | 4.0.0   |
| @lexibase/rdx-ui         | 4.0.0   |
| @lexibase/rdx-versioning | 1.4.9   |
| @lexibase/rdx-i18n       | 1.0.15  |
| @lexibase/rdx-changelog  | 0.1.7   |
| @lexibase/rdx-next       | 7.0.0   |
| @lexibase/rdx            | 7.0.0   |
| @lexibase/create-rdx     | 7.0.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.6

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.6.3   |
| @lexibase/rdx-versioning | 1.4.8   |
| @lexibase/rdx-i18n       | 1.0.14  |
| @lexibase/rdx-changelog  | 0.1.6   |
| @lexibase/rdx-next       | 6.5.3   |
| @lexibase/rdx            | 6.6.6   |
| @lexibase/create-rdx     | 6.6.6   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.5

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.6.2   |
| @lexibase/rdx-versioning | 1.4.7   |
| @lexibase/rdx-i18n       | 1.0.13  |
| @lexibase/rdx-changelog  | 0.1.5   |
| @lexibase/rdx-next       | 6.5.2   |
| @lexibase/rdx            | 6.6.5   |
| @lexibase/create-rdx     | 6.6.5   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.4

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.6.1   |
| @lexibase/rdx-versioning | 1.4.6   |
| @lexibase/rdx-i18n       | 1.0.12  |
| @lexibase/rdx-changelog  | 0.1.4   |
| @lexibase/rdx-next       | 6.5.1   |
| @lexibase/rdx            | 6.6.4   |
| @lexibase/create-rdx     | 6.6.4   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.3

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx        | 6.6.3   |
| @lexibase/create-rdx | 6.6.3   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.2

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx        | 6.6.2   |
| @lexibase/create-rdx | 6.6.2   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 3.7.1   |
| @lexibase/rdx        | 6.6.1   |
| @lexibase/create-rdx | 6.6.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.6.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.6.0   |
| @lexibase/rdx-versioning | 1.4.5   |
| @lexibase/rdx-i18n       | 1.0.11  |
| @lexibase/rdx-changelog  | 0.1.3   |
| @lexibase/rdx-next       | 6.5.0   |
| @lexibase/rdx            | 6.6.0   |
| @lexibase/create-rdx     | 6.6.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.5.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.5.1   |
| @lexibase/rdx-versioning | 1.4.4   |
| @lexibase/rdx-i18n       | 1.0.10  |
| @lexibase/rdx-changelog  | 0.1.2   |
| @lexibase/rdx-next       | 6.4.1   |
| @lexibase/rdx            | 6.5.1   |
| @lexibase/create-rdx     | 6.5.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.5.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.8.0   |
| @lexibase/rdx-core       | 3.5.0   |
| @lexibase/rdx-ui         | 3.7.0   |
| @lexibase/rdx-versioning | 1.4.3   |
| @lexibase/rdx-i18n       | 1.0.9   |
| @lexibase/rdx-changelog  | 0.1.1   |
| @lexibase/rdx-next       | 6.4.0   |
| @lexibase/rdx            | 6.5.0   |
| @lexibase/create-rdx     | 6.5.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.4.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.4.0   |
| @lexibase/rdx-ui         | 3.6.0   |
| @lexibase/rdx-versioning | 1.4.2   |
| @lexibase/rdx-i18n       | 1.0.8   |
| @lexibase/rdx-changelog  | 0.1.0   |
| @lexibase/rdx-next       | 6.3.0   |
| @lexibase/rdx            | 6.4.0   |
| @lexibase/create-rdx     | 6.4.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-changelog publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.3.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 3.5.8   |
| @lexibase/rdx-next   | 6.2.1   |
| @lexibase/rdx        | 6.3.1   |
| @lexibase/create-rdx | 6.3.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.3.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.7.0   |
| @lexibase/rdx-core       | 3.3.0   |
| @lexibase/rdx-ui         | 3.5.7   |
| @lexibase/rdx-versioning | 1.4.1   |
| @lexibase/rdx-i18n       | 1.0.7   |
| @lexibase/rdx-next       | 6.2.0   |
| @lexibase/rdx            | 6.3.0   |
| @lexibase/create-rdx     | 6.3.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.2.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 3.5.6   |
| @lexibase/rdx-next   | 6.1.0   |
| @lexibase/rdx        | 6.2.0   |
| @lexibase/create-rdx | 6.2.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.1.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-versioning | 1.4.0   |
| @lexibase/rdx-next       | 6.0.1   |
| @lexibase/rdx            | 6.1.0   |
| @lexibase/create-rdx     | 6.1.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 6.0.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.6.0   |
| @lexibase/rdx-core       | 3.2.0   |
| @lexibase/rdx-ui         | 3.5.5   |
| @lexibase/rdx-versioning | 1.3.6   |
| @lexibase/rdx-i18n       | 1.0.6   |
| @lexibase/rdx-next       | 6.0.0   |
| @lexibase/rdx            | 6.0.0   |
| @lexibase/create-rdx     | 6.0.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.2.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.5.0   |
| @lexibase/rdx-core       | 3.1.1   |
| @lexibase/rdx-ui         | 3.5.4   |
| @lexibase/rdx-versioning | 1.3.5   |
| @lexibase/rdx-i18n       | 1.0.5   |
| @lexibase/rdx-next       | 5.2.0   |
| @lexibase/rdx            | 5.2.0   |
| @lexibase/create-rdx     | 5.2.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.1.2

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-ui     | 3.5.3   |
| @lexibase/rdx-next   | 5.1.2   |
| @lexibase/rdx        | 5.1.2   |
| @lexibase/create-rdx | 5.1.2   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.1.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx-next   | 5.1.1   |
| @lexibase/rdx        | 5.1.1   |
| @lexibase/create-rdx | 5.1.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.1.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.4.0   |
| @lexibase/rdx-core       | 3.1.0   |
| @lexibase/rdx-ui         | 3.5.2   |
| @lexibase/rdx-versioning | 1.3.4   |
| @lexibase/rdx-i18n       | 1.0.4   |
| @lexibase/rdx-next       | 5.1.0   |
| @lexibase/rdx            | 5.1.0   |
| @lexibase/create-rdx     | 5.1.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.0.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-core       | 3.0.1   |
| @lexibase/rdx-ui         | 3.5.1   |
| @lexibase/rdx-versioning | 1.3.3   |
| @lexibase/rdx-i18n       | 1.0.3   |
| @lexibase/rdx-next       | 5.0.1   |
| @lexibase/rdx            | 5.0.1   |
| @lexibase/create-rdx     | 5.0.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 5.0.0

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.3.0   |
| @lexibase/rdx-core       | 3.0.0   |
| @lexibase/rdx-ui         | 3.5.0   |
| @lexibase/rdx-versioning | 1.3.2   |
| @lexibase/rdx-i18n       | 1.0.2   |
| @lexibase/rdx-next       | 5.0.0   |
| @lexibase/rdx            | 5.0.0   |
| @lexibase/create-rdx     | 5.0.0   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 4.2.2

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx        | 4.2.2   |
| @lexibase/create-rdx | 4.2.2   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 4.2.1

Generated by `pnpm release:prepare`. Only the packages listed here need publication.

| Package              | Version |
| -------------------- | ------- |
| @lexibase/rdx        | 4.2.1   |
| @lexibase/create-rdx | 4.2.1   |

After the tested release PR is merged, publish sequentially and confirm each exact
version in npm before its consumers:

```sh
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Check exact versions with `npm view <package>@<version> version` and dist-tags
with `npm view <package> dist-tags`. Then verify a fresh registry installation.
The documentation snapshot ships in this same PR.

## Previous grouped release: RDX 4.2.0

This compatible minor release adds `.md` documentation and public image logos,
improves creator progress and avoids repeated package-manager startup. The UI
ships Mermaid's complete browser distribution with fewer production dependencies.

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.2.0   |
| @lexibase/rdx-core       | 2.2.0   |
| @lexibase/rdx-ui         | 3.4.0   |
| @lexibase/rdx-versioning | 1.3.1   |
| @lexibase/rdx-i18n       | 1.0.1   |
| @lexibase/rdx-next       | 4.2.0   |
| @lexibase/rdx            | 4.2.0   |
| @lexibase/create-rdx     | 4.2.0   |

All eight packages changed or select the updated internal dependencies. Keep
workspace dependencies local. The adapter requires UI ^3.4.0 for the new branding
module; the main framework supplies it automatically. Optional plugins stay
optional and receive compatible patches for Markdown content recognition.

Before merging, run `pnpm check` and `pnpm test:release --install --i18n`.
Validate the new creator, installed archive exports, framework updates, Markdown
and MDX pages, image logos, diagrams, plain/versioned/multilingual builds and HTTP
responses. Include the 4.2.0 snapshot and 4.1.0 redirect in this same release PR.

After merging, publish sequentially in dependency order:

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Confirm each exact version and its `latest` tag in the public registry before
publishing its consumers. Use `npm view <package>@<version> version` and
`npm view <package> dist-tags`. Then verify a fresh registry installation with
`pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs-validation`.

Existing projects update `@lexibase/rdx@latest`. Update versioning and i18n to the
listed patches when installed. No file migration is required: authored content,
configuration, components and public assets are retained. The next dev run or
build refreshes `.rdx/`. See the 4.1-to-4.2 update guide for direct integrations.

## Previous grouped release: RDX 4.1.0

This minor framework release adds optional multilingual documentation and automatic
build validation without changing the single-language project structure.
Publish the following packages after merging the tested release PR:

| Package                  | Version |
| ------------------------ | ------- |
| @lexibase/rdx-types      | 2.1.0   |
| @lexibase/rdx-core       | 2.1.0   |
| @lexibase/rdx-ui         | 3.3.0   |
| @lexibase/rdx-versioning | 1.3.0   |
| @lexibase/rdx-i18n       | 1.0.0   |
| @lexibase/rdx-next       | 4.1.0   |
| @lexibase/rdx            | 4.1.0   |
| @lexibase/create-rdx     | 4.1.0   |

The adapter's UI peer floor is ^3.3.0: earlier UI releases do not expose all
language-selector and localized-404 modules used by this runtime. Workspace
dependencies stay local; `pnpm pack` resolves their published versions.

```sh
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-i18n publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/rdx publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

Verify the exact versions and `latest` tags in the registry, then create a fresh
project and run `rdx add i18n`. Existing projects update `@lexibase/rdx@latest`;
existing versioning users also update `@lexibase/rdx-versioning@latest` to capture
all configured languages together. The new 4.1.0 documentation snapshot ships
in this same PR; 4.0.0 routes redirect to 4.1.0 and Canary stays independent.

## Historical preparation: RDX 4.0.0

This records the previous preparation plan. Publish all seven packages after the
release PR is merged and tested. The major change is removal of metadata.robots;
existing configurations must remove that field. Indexing is managed by RDX.
Sitemap/robots generation and rdx check are included in the same release.

| Package                  | Version | Reason                                                         |
| ------------------------ | ------- | -------------------------------------------------------------- |
| @lexibase/rdx-types      | 2.0.0   | Remove metadata.robots from the configuration contract         |
| @lexibase/rdx-core       | 2.0.0   | Enforce the new contract and expose the static checker         |
| @lexibase/rdx-ui         | 3.2.1   | Align the types dependency; existing visuals and component API |
| @lexibase/rdx-versioning | 1.2.1   | Align core/types dependencies; existing commands and manifests |
| @lexibase/rdx-next       | 4.0.0   | Automatic indexing, metadata routes and rdx check              |
| @lexibase/rdx            | 4.0.0   | Select runtime 4.0.0 and UI 3.2.1                              |
| @lexibase/create-rdx     | 4.0.0   | Pin framework 4.0.0 in new projects                            |

Keep workspace dependencies local. Packing resolves them to the exact versions
above. The runtime retains its compatible UI peer range ^3.2.0; UI and versioning
do not need a major release for their dependency alignment.

Prepare the snapshot with `pnpm --filter web docs:version 4.0.0`. The new major
adds 4.0.0 above 3.2.0, 2.0.0 and 1.0.1. Preserve Canary, previous snapshots and
the redirects from 3.0.0/3.1.0 to 3.2.0. Do not redirect earlier majors to 4.0.0.

Before merging, run `pnpm check` and `pnpm test:release --install`. Verify the
packed creator, new and upgraded projects, removal of metadata.robots, static
checks, sitemap/robots, plain/versioned HTTP responses, assets and workspace
installations. Keep the changelog, migration guide, package versions and snapshot
in this one PR.

After merging, update main, install its frozen lockfile and build. Publish one
package at a time, confirming its exact version before its consumers:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
npm view @lexibase/rdx-types@2.0.0 version
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@2.0.0 version
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@3.2.1 version
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
npm view @lexibase/rdx-versioning@1.2.1 version
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@4.0.0 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@4.0.0 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@4.0.0 version
```

Verify latest tags against the table, then create a project from the public
registry with `pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs-validacao-4`.
Approve trusted RDX releases in the governing pnpm workspace policy if its
release-age check requires it. Validate `pnpm rdx check`, dev, build/start,
search and generated metadata files. Existing users update `@lexibase/rdx@latest`,
remove metadata.robots when present and update the optional versioning plugin
to 1.2.1 or newer when installed. See the 3.x-to-4.0 migration guide.

## Previous grouped release: RDX 3.2.0

This release is published. The instructions in this section are historical;
use the 4.0.0 plan above for the current release. It added compatible APIs and
preserved the configuration available in 3.x.

| Package                  | Version | Changes                                                                           |
| ------------------------ | ------- | --------------------------------------------------------------------------------- |
| @lexibase/rdx-types      | 1.2.0   | Canonical redirect prefixes for historical content sources                        |
| @lexibase/rdx-core       | 1.4.0   | Complete Markdown keyboard combinations and canonical source validation           |
| @lexibase/rdx-ui         | 3.2.0   | Accessible shortcut notation, shared skip link and sidebar reflow                 |
| @lexibase/rdx-versioning | 1.2.0   | One published edition per major, historical redirects and preserved archive state |
| @lexibase/rdx-next       | 3.2.0   | Native Next redirects, canonical search sources and UI ^3.2.0                     |
| @lexibase/rdx            | 3.2.0   | Compatible runtime and UI, including the new public UI exports                    |
| @lexibase/create-rdx     | 3.2.0   | Pin framework 3.2.0 in generated projects                                         |

All seven packages changed and must be published. Workspace dependencies remain
local during development and become exact versions when packed. Existing
projects update the main framework; projects with versioning also update that
optional plugin. See the 3.1-to-3.2 section of the upgrade guide. The commands do
not replace the user's content, configuration or components.

Documentation publication now advances the existing major-3 edition from 3.1.0
to 3.2.0. Canary stays independent. The manifest retains 2.0.0 and 1.0.1 and
redirects both 3.0.0 and 3.1.0 to 3.2.0; historical snapshot files stay in Git.
New patch and minor documentation releases use the same workflow.

Before merging, run `pnpm check` and `pnpm test:release --install`. The archive
check covers fresh installations, framework-only updates, plain and versioned
sites, optional plugin activation, archive/restore, same-major publication,
new-major preservation, historical redirects, localized keyboard labels, assets,
search, generated CSS and a pnpm workspace with parent-installed dependencies.

After merging, use the merged `main`, install the frozen lockfile and build the
packages. Publish sequentially in dependency order; confirm each exact version
is available before publishing its consumers:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
npm view @lexibase/rdx-types@1.2.0 version
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@1.4.0 version
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@3.2.0 version
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
npm view @lexibase/rdx-versioning@1.2.0 version
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@3.2.0 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@3.2.0 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@3.2.0 version
```

Verify each package's `latest` tag against the table. Then check a fresh registry
installation with `pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs-validacao-3-2`.
The cache refresh does not bypass pnpm release-age policies. Approve trusted RDX
releases in the governing workspace policy when required, then validate dev,
production build/start, search and version publication. Existing users update
with `pnpm add @lexibase/rdx@latest` and, if installed,
`pnpm add @lexibase/rdx-versioning@latest`.

## Previous grouped release: RDX 3.1.0

This previous grouped release is published. Its table and commands below are
historical; use the 4.0.0 instructions above for the current release.
No required migration is introduced for existing 3.0 projects.

| Package                  | Version | Changes                                                                    |
| ------------------------ | ------- | -------------------------------------------------------------------------- |
| @lexibase/rdx-core       | 1.3.0   | Natural Markdown components, heading/search integration and fence metadata |
| @lexibase/rdx-ui         | 3.1.0   | Mermaid, enhanced code fences, mobile motion/swipes and highlight tokens   |
| @lexibase/rdx-versioning | 1.1.0   | Archive and restore commands; compatible core dependency                   |
| @lexibase/rdx-next       | 3.1.0   | Project CSS loading and integration with UI ^3.1.0                         |
| @lexibase/rdx            | 3.1.0   | Select the compatible runtime and UI releases                              |
| @lexibase/create-rdx     | 3.1.0   | Pin framework 3.1.0 for new projects                                       |

Types stay at 1.1.1 and must not be republished. Workspace dependencies stay
local and become exact versions during packing. The versioning plugin remains
optional and is updated separately in existing projects.

Before merging, run `pnpm check` and `pnpm test:release --install`. Verify the
fresh and upgraded installations, plain and versioned documentation, archive
commands, search, assets, styles and production HTTP responses.

After merging, use updated `main`, run `pnpm install --frozen-lockfile` and
`pnpm build`, then publish one package at a time. This ensures the local archives
match the merged sources. Confirm each exact version is readable before
publishing its consumers:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@1.3.0 version
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@3.1.0 version
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
npm view @lexibase/rdx-versioning@1.1.0 version
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@3.1.0 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@3.1.0 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@3.1.0 version
```

Confirm every package's `latest` tag matches the table. Validate a fresh public
installation inside and outside a pnpm workspace:

```powershell
pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs-validacao-3-1
```

For existing sites, update `@lexibase/rdx@latest` and, when installed,
`@lexibase/rdx-versioning@latest`. Preserve authored content and configuration.
Follow the installation policy guide if pnpm blocks newly published releases;
refreshing the creator cache does not bypass release-age policy.

## Published grouped component release: RDX 3.0.0 (reference)

The six releases below are published; their exact versions and latest tags were
verified against npm on 2026-10-26. Do not republish them. The documentation
snapshot at `apps/web/versioned_docs/version-3.0.0` is prepared after package
publication, retaining 2.0.0 and 1.0.1. The checklist below records the release
procedure for reference.

The complete shadcn Code Block changes the public React composition from a pre
wrapper to the official root/content API. DialogContent also adopts the official
centered defaults. This requires a major release for custom React callers;
standard Markdown fences and images remain automatic. See PUBLIC_API.md for
migration examples. Do not regenerate existing projects or authored content.

| Package                  | Version | Reason                                                          |
| ------------------------ | ------- | --------------------------------------------------------------- |
| @lexibase/rdx-core       | 1.2.0   | Diff and folder fence transformations                           |
| @lexibase/rdx-ui         | 3.0.0   | Complete shadcn Code Block/Dialog, image previews, hooks/styles |
| @lexibase/rdx-versioning | 1.0.2   | Align its core dependency to 1.2.0; plugin stays optional       |
| @lexibase/rdx-next       | 3.0.0   | Integrate the updated MDX components and require UI ^3.0.0      |
| @lexibase/rdx            | 3.0.0   | Select runtime/UI 3.0.0 and expose official highlighter/hooks   |
| @lexibase/create-rdx     | 3.0.0   | Pin framework 3.0.0 and deliver updated starter examples        |

Types remain at the published 1.1.1 and must not be republished. Workspace
dependencies remain local and are converted to exact versions during packing.

Run `pnpm check` and `pnpm test:release --install` before publishing. Verify
archive exports, new project creation, an existing framework update, optional
versioning, diff/folder rendering, clipboard/wrap controls, image dialogs,
production builds and HTTP responses. Merge the preparation PR after its checks
pass. Publish from updated main, one command at a time, waiting for each exact
version to become readable before publishing consumers:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@1.2.0 version
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@3.0.0 version
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
npm view @lexibase/rdx-versioning@1.0.2 version
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@3.0.0 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@3.0.0 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@3.0.0 version
```

Query each package's `latest` tag as well as its exact version. Then validate a
fresh public-registry installation outside and inside a pnpm workspace:

```powershell
pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@3.0.0 docs-validacao-3
```

A dlx cache refresh does not bypass release-age policy. Review/approve trusted
exact versions in the consumer policy, or wait for the configured age; do not
disable the policy globally. Existing projects update the framework with
`pnpm add @lexibase/rdx@latest`; update the optional versioning plugin separately
when installed. Migrate direct React CodeBlock callers before rebuilding.

The 3.0 upgrade guide and snapshot belong to this release's documentation. The
snapshot command is `pnpm --filter web docs:version 3.0.0`; existing 2.0.0 and
1.0.1 snapshots are preserved. For future releases, prepare the corresponding
guides and snapshot in the same PR as the package updates, following the workflow
above. Do not run the snapshot command again for an existing version.

## Published grouped release: RDX 2.0.0 (reference)

All versions in this section are already published and registry-verified. Do not
republish them. The instructions below describe the previous release.

The 2.0 release removes the published ButtonLink module. Project-owned imports
must migrate to Button with href; the implementation stays in button.tsx.
See the [upgrade guide](apps/web/docs/05-guides/updating.mdx#upgrade-from-rdx-1x-to-2x).
Existing MDX, content, public assets, configuration, and snapshots are preserved.

| Package                  | Version | Reason                                                                     |
| ------------------------ | ------- | -------------------------------------------------------------------------- |
| @lexibase/rdx-types      | 1.1.1   | Updated configuration JSDocs for localization and social previews          |
| @lexibase/rdx-core       | 1.1.1   | Align the dependency on types 1.1.1                                        |
| @lexibase/rdx-ui         | 2.0.0   | Remove ButtonLink; add shadcn Table/Kbd, localization, and shared 404      |
| @lexibase/rdx-versioning | 1.0.1   | Align optional plugin dependencies on core/types 1.1.1                     |
| @lexibase/rdx-next       | 2.0.0   | Require UI ^2.0.0; deliver localized UI, document previews, and shared 404 |
| @lexibase/rdx            | 2.0.0   | Select runtime 2.0.0 and UI 2.0.0                                          |
| @lexibase/create-rdx     | 2.0.0   | Generate projects pinned to framework 2.0.0                                |

Core and versioning receive dependency-only patches; the plugin remains optional.
Workspace dependencies stay local during development and become exact versions
in published archives. Do not pair runtime 2.x with UI 1.x.

Run pnpm check and pnpm test:release --install. Check packed imports, the fresh
project, existing framework updates, optional snapshots, English/Portuguese UI,
custom 404s, production HTTP, and nested pnpm workspaces. The local release test
uses archives and does not publish them. Preserve versioned_docs/version-1.0.1.
The 2.0.0 documentation snapshot is prepared from the finalized live guides.

Merge the preparation PR after Linux and Windows checks pass. From updated main,
confirm npm whoami and publish ONE command at a time, waiting for each version
to become readable before publishing its consumers:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
npm view @lexibase/rdx-types@1.1.1 version
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@1.1.1 version
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@2.0.0 version
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
npm view @lexibase/rdx-versioning@1.0.1 version
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@2.0.0 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@2.0.0 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@2.0.0 version
```

Confirm each latest tag matches the table. Validate creation inside and outside a
pnpm workspace using the explicit creator release:

```powershell
pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@2.0.0 docs-validacao-2
```

If a release-age policy blocks the new release, review and approve its exact
versions following the [policy guide](apps/web/docs/05-guides/troubleshooting.mdx#a-release-age-policy-blocks-installation),
or wait for the configured age. A cache refresh does not override this policy.

Existing main-package projects update with pnpm add @lexibase/rdx@latest after
migrating any ButtonLink imports. If versioning is installed, its dependency
patch can be updated separately with pnpm add @lexibase/rdx-versioning@latest.
Run development, build, and production startup again; .rdx is refreshed by RDX.
Record the publication date in CHANGELOG.md only after registry verification.

## Published CSS and TypeScript patch: runtime/framework 1.2.2 and creator 1.2.3 (reference)

Registry-verified publication: 2026-10-25. Do not republish these versions.

This patch delivers the Tailwind build-output exclusion, transitive PostCSS plugin
resolution for development workers, and a project-root
TypeScript configuration for new projects. Publish only runtime, main framework
and creator. The main package selects runtime 1.2.2 and UI 1.1.0; creator 1.2.3
pins framework 1.2.2. UI, core, types and versioning remain unchanged.

Run `pnpm check` and `pnpm test:release --install`. Confirm that the creator
archive includes `templates/default/tsconfig.json` and that generated styles
exclude `.rdx/.next` while retaining runtime, component and MDX classes. Validate
`rdx dev` after a production build with clean CSS and no parsing warnings.
Merge the preparation PR after Linux and Windows checks pass. From updated main,
publish one package at a time, waiting for each dependency to become available:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@1.2.2 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@1.2.2 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@1.2.3 version
```

Verify latest tags: runtime/framework 1.2.2 and creator 1.2.3. For release-day
validation, use `pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@1.2.3 docs`.
pnpm 11's default release-age policy can select an older creator for `@latest`
during the first 24 hours; refreshing the dlx cache alone does not change that
policy. Test inside and outside a workspace and verify the generated framework
dependency is 1.2.2.

Existing main-package projects update the framework dependency; project-owned
configuration, content and components are preserved. Add the project-root
`tsconfig.json` from the creator template to an existing project that needs it,
merging settings if a config already exists. Record the publication date after
registry validation. Package changes do not publish automatically.

## Published layout patch: runtime/framework 1.2.1 and creator 1.2.2 (reference)

These versions are already published. Do not republish them.

Publish only these three packages, in this order. UI, core, types and versioning
remain at their published versions. The main package selects runtime 1.2.1 and
UI 1.1.0; the creator template pins the main framework at 1.2.1.

Run `pnpm check` and `pnpm test:release --install`, including the generated CSS
layout assertions and the pnpm workspace fixture with nested dist ignore rules.
Merge the preparation PR after Linux and Windows checks pass. From updated main,
run one command at a time and wait for each dependency to become available:

```powershell
npm whoami
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@1.2.1 version
pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@1.2.1 version
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@1.2.2 version
```

Verify all three latest tags. Test fresh creation with
`pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs` outside and
inside a pnpm workspace, then check development and production layout. Existing
main-package projects update with `pnpm add @lexibase/rdx@latest`; projects using
the runtime directly update `@lexibase/rdx-next@latest` instead. Do not regenerate
existing documentation or edit `.rdx` manually. Record the publication date after
registry validation. Package preparation does not publish anything.

## Published CLI patch: 1.2.1 (reference)

Only `@lexibase/create-rdx` changed version for this patch. Do not republish it.
The generator handles
repeated exact RDX approvals in pnpm workspaces before installation and runtime
preparation. Generated projects still pin `@lexibase/rdx@1.2.0`; runtime, UI, core,
types and versioning do not need another publication.

Run `pnpm check` and `pnpm test:release`. Verify that the creator archive includes
`bin/pnpm-policy.mjs` and declares its `yaml` dependency. Merge the preparation PR
after Linux and Windows checks pass. From the updated `main` branch:

```powershell
npm whoami
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@1.2.1 version
npm view @lexibase/create-rdx dist-tags --json
```

The exact version and `latest` must both be 1.2.1. Validate creation in a workspace
with earlier RDX approvals, not just an empty workspace. Refresh the cached creator
when testing a fresh publication:

```powershell
pnpm --config.dlxCacheMaxAge=0 create @lexibase/rdx@latest docs
```

Check installation, a second lockfile policy verification, development, build and
production startup. Record the actual publication date only after registry
validation. These preparation steps do not publish packages.

## Published release: 1.2.0 (reference)

`@lexibase/rdx` is the main framework entry for newly generated projects. It
selects compatible runtime and UI versions. Optional plugins remain separate.
This grouped release is already published. The following table and commands
record its dependency order; do not republish these existing versions.

This grouped release publishes six changed packages:

| Package                | Role                                 | Selected RDX dependencies in its archive      |
| ---------------------- | ------------------------------------ | --------------------------------------------- |
| `@lexibase/rdx-types`  | Configuration types 1.1.0            | Adds metadata.since                           |
| `@lexibase/rdx-core`   | Configuration validation 1.1.0       | Types 1.1.0                                   |
| `@lexibase/rdx-ui`     | Shared theme and components 1.1.0    | Types 1.1.0; adds FooterCredit                |
| `@lexibase/rdx-next`   | Runtime and CLI implementation 1.2.0 | Core/types 1.1.0; compatible UI peer `^1.1.0` |
| `@lexibase/rdx`        | Main framework entry 1.2.0           | Runtime 1.2.0 and UI 1.1.0                    |
| `@lexibase/create-rdx` | Project generator 1.2.0              | Generated projects pin main framework 1.2.0   |

The framework, runtime and creator versions 1.1.0 are already published. Do not
overwrite them or republish the unchanged versioning package at 1.0.0. Workspace
dependencies become exact internal versions in `pnpm pack` and `pnpm publish`.

Run `pnpm check` and `pnpm test:release --install`. Inspect all seven archives
and merge the preparation PR after the Linux and Windows checks pass. From the
updated `main` branch, confirm `npm whoami` and publish one command at a time,
waiting for each dependency to become available before its consumer:

```powershell
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
npm view @lexibase/rdx-types@1.1.0 version

pnpm --filter @lexibase/rdx-core publish --tag latest --access public
npm view @lexibase/rdx-core@1.1.0 version

pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
npm view @lexibase/rdx-ui@1.1.0 version

pnpm --filter @lexibase/rdx-next publish --tag latest --access public
npm view @lexibase/rdx-next@1.2.0 version

pnpm --filter @lexibase/rdx publish --tag latest --access public
npm view @lexibase/rdx@1.2.0 version

pnpm --filter @lexibase/create-rdx publish --tag latest --access public
npm view @lexibase/create-rdx@1.2.0 version
```

Confirm each `latest` tag matches the table, then create fresh projects outside
and inside a pnpm workspace with `pnpm create @lexibase/rdx@latest`. A project
named `docs` is supported; its content remains in its own `docs/` subdirectory.
Validate development, production build/start, footer year ranges, the repository
credit link, custom component imports and optional versioning. Test adoption in
an existing project using the migration instructions in the updating guide.
Only after registry validation, record the actual 1.2.0 publication date in
`CHANGELOG.md`. Keep the official 1.0.1 documentation snapshot unchanged.

For an existing project using the main entry, update `@lexibase/rdx@latest`.
Projects using direct runtime/UI dependencies must update both to meet the new
UI peer requirement, or migrate their configuration/component imports to the main
package before removing those direct dependencies. No versioning update is required.

A later UI-only release updates the UI package and the main package's selected
UI version. An unchanged runtime does not need another publication. Existing
projects update `@lexibase/rdx`; optional plugins keep their own release cycle.

## Published patch: 1.0.1

The six 1.0.0 packages and the 1.0.1 patch are published. That patch updated only
`@lexibase/rdx-next` and `@lexibase/create-rdx`. Its creator template selected
runtime 1.0.1 and UI 1.0.0. Those published archives cannot be overwritten.

The official website's 1.0.1 snapshot documents that released package layout.
Leave it unchanged when preparing the new main framework entry.

## First stable release runbook (1.0.0)

This is the maintainer runbook for the prepared first stable release.
Changing manifests, merging a PR and deploying documentation do **not** publish
npm packages. Nothing in the verification scripts uploads packages.

## Before proceeding

- Verify the MIT code and CC BY 4.0 documentation notices in `LICENSE` and `LICENSE-docs`.
- Review and merge the preparation PR with successful Linux and Windows checks.
- Follow the Node.js and package-manager policy in [installation requirements](./apps/web/docs/02-getting-started/installation.mdx#requirements).
- Confirm the six public manifests are 1.0.0 and the creator template pins
  `@lexibase/rdx-next@1.0.0` and `@lexibase/rdx-ui@1.0.0`.
- Do not change npm tags or announce availability before actual publication.

The unscoped `create-rdx` belongs to another project. Our package is
`@lexibase/create-rdx`; the stable creation commands are
`npm create @lexibase/rdx@latest` and `pnpm create @lexibase/rdx@latest`.

## Validate the exact source

From the repository root, using the declared pnpm version:

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm test:release --install
pnpm audit --prod
```

The release test packs all six packages and installs their actual archives in an
isolated generated project. It verifies production builds/HTTP with search on,
versioning on, and search off, including execution from the project root and
the generated app directory. Third-party dependencies are resolved independently
of the workspace lockfile. Inspect the final retained path printed by the test.

Optional browser tests cover interactions beyond HTTP. A successful native
`apps/web` deployment alone does not prove a generated project deploys correctly.
The separate generated Vercel test project exercises that deployment path.

Review [CHANGELOG.md](./CHANGELOG.md), public examples and the configuration
migration before publishing. MDX expression blocking, Node support, removed beta
configuration fields and generated-runtime boundaries must remain explicit.

## Confirm identity and registry state

```powershell
npm whoami --registry=https://registry.npmjs.org/
npm org ls lexibase --registry=https://registry.npmjs.org/
npm view @lexibase/create-rdx dist-tags --json
npm view @lexibase/rdx-next dist-tags --json
```

Check the exact target version of **each** package before uploading:
`npm view @lexibase/rdx-types@1.0.0 version`, and likewise for the others.
An absent version may return 404. Stop if authentication fails or a target
version already exists; do not try to overwrite it.

Historical `latest` tags may still point at the first beta. The stable publication
must replace them with actual stable versions. Do not fix this by promoting an
old beta to `latest`.

Authentication and two-factor prompts belong only in the terminal/browser.
Never put tokens, one-time passwords or credentials in source files or chat.

## Inspect archives

`pnpm test:release` verifies required files, rewritten workspace dependencies
and matching template references. Review its retained archives when needed.
Plain `npm pack --dry-run` is only a preview, not a publication.

Use pnpm to publish workspace packages: it rewrites internal `workspace:*`
dependencies to their matching public versions. The UI intentionally ships
React/Next.js source to preserve component boundaries.

## Publish manually, in order

Run one command at a time and stop on the first error:

```powershell
pnpm --filter @lexibase/rdx-types publish --tag latest --access public
pnpm --filter @lexibase/rdx-core publish --tag latest --access public
pnpm --filter @lexibase/rdx-ui publish --tag latest --access public
pnpm --filter @lexibase/rdx-versioning publish --tag latest --access public
pnpm --filter @lexibase/rdx-next publish --tag latest --access public
pnpm --filter @lexibase/create-rdx publish --tag latest --access public
```

The optional plugin is published before exposing the stable runtime and creator.
A stable `rdx add versioning` asks for the plugin's `latest` channel, not `beta`.
Installing the plugin remains optional in generated projects.

A successful `+ @lexibase/package@1.0.0` means the upload was accepted.
Allow registry propagation and verify it; do not repeat a successful upload.
If publication stops midway, inspect all six registry versions/tags before resuming.
Do not publish private configuration packages or the development website.

If a release candidate is desired instead, prepare proper prerelease versions,
update the template and rerun validation first. Publishing 1.0.0 under `rc`
does not reserve an editable candidate: npm versions cannot be overwritten later.

## Verify the registry, not only local archives

Check each package's 1.0.0 version and `latest` tag, then use separate empty
directories outside the monorepo for npm and pnpm:

```powershell
npm create @lexibase/rdx@latest
# Answer the name prompt, then enter the generated folder.
npm run dev
# Stop development before the production commands.
npm run build
npm run start
```

Repeat creation with `pnpm create @lexibase/rdx@latest` in another directory,
using `pnpm dev`, `pnpm build` and `pnpm start`.

Check the generated configuration, sidebar, components and public images.
Enable search/TOC and a custom homepage, restart development, and rebuild.
Initially there must be no version manifest or snapshot directory.

Stop the server, then activate and validate versioning with the same manager:

```powershell
pnpm rdx add versioning
pnpm rdx add versioning
pnpm rdx version 1.0.0
```

The repeat must not duplicate configuration or upgrade an installed plugin.
Change a live page, build and start: Current must show the edit while the
snapshot retains its content. Search must stay within the selected edition.

If a package-manager release-age policy rejects new releases, approve only
the exact versions you trust using the project's policy. Do not globally disable
protections, delete lockfiles reflexively or mix package managers.

Recheck a generated site's public deployment after the final package release.

## Multilingual archive validation

Run the focused optional-plugin matrix after building the packages:

```sh
pnpm test:release --i18n
```

This packs the local releases and installs those archives in a standalone `docs`
project and a plain pnpm workspace at `apps/docs`. It validates package presence
without activation, assisted language setup, contribution links, untranslated-page
fallback, isolated search, multilingual snapshots, archive/restore, same-major
redirects, production HTTP and deployment traces. The monorepo server also starts
directly from `.rdx/`, exercising the serverless working directory.

Artifacts remain under the timestamped `.rdx-package-smoke/release-*` path printed
by the command. This does not publish packages or edit another repository. Use
`--install --i18n` together to include the existing installation matrix; CI runs
both against one set of packed archives on Windows and Ubuntu.

## Finish the launch

After registry and deployment checks succeed:

- Change the changelog entry from Unreleased to the actual release date.
- Verify the official installation page's `@latest` commands against the registry.
- Deploy the final stable instructions only after all stable packages are available.
- Create the actual 1.0.0 documentation snapshot once, not on every build.
- Announce the release and retain beta/RC channels separately.

Git commits, merges, release tags and publication remain explicit maintainer
actions. This document does not execute them.
