# Release procedure

Obtain explicit authorization for the exact public package and version before releasing.

1. Merge the reviewed changes and confirm the main branch checks pass. Run the opt-in real API suite and the five packed consumer checks.
2. Check the target name and version in the npm registry. A missing listing does not reserve the name. Review the changelog and the complete output of `npm pack --dry-run`. Inspect the tarball for exactly the expected library files, metadata, README, changelog and license.
3. For an approved release, check the package name, version and public access setting. Configure npm trusted publishing for this repository, the `release.yml` workflow and the `npm-release` GitHub environment. Restrict that environment to authorized maintainers with required approvals. For a first release without a trusted publisher, an authenticated maintainer can publish the verified tarball with `npm publish <tarball> --access public` after completing npm’s authentication challenge.
4. Dispatch **Publish approved release** on main with the exact approved version. The job validates the version and privacy flag, tests the packed artifact, then publishes it using `npm publish <tarball> --access public --provenance`. No npm token is stored in the repository.
5. After publication, verify the registry metadata, install the public version in fresh consumers and rerun the smoke tests. Record that evidence before marking release verification complete.

The separate live-test workflow runs only by manual dispatch on main. Configure GNANI_API_KEY in the gnani-live environment if maintainers want hosted live checks. Pull requests never receive it.
