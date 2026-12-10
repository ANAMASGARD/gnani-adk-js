# Release procedure

The package remains private. Obtain explicit authorization before changing its publication flag or releasing a version.

1. Merge the reviewed PRs in dependency order and confirm the main branch checks pass. Run the opt-in real API suite and the five packed consumer checks.
2. Check the target name and version in the npm registry. A missing listing does not reserve the name. Review the changelog and the complete output of `npm pack --dry-run`. Inspect the tarball for exactly the expected library files, metadata, README, changelog and license.
3. For an approved release, review a change removing `private: true` and setting the approved version. Configure npm trusted publishing for this repository, the `release.yml` workflow and the `npm-release` GitHub environment. Restrict that environment to authorized maintainers with required approvals. First publication may require an npm owner's interactive setup.
4. Dispatch **Publish approved release** on main with the exact approved version. The job validates the version and privacy flag, tests the packed artifact, then publishes it using `npm publish <tarball> --access public --provenance`. No npm token is stored in the repository.
5. After publication, verify the registry metadata, install the public version in fresh consumers and rerun the smoke tests. Record that evidence before marking release verification complete.

The separate live-test workflow runs only by manual dispatch on main. Configure GNANI_API_KEY in the gnani-live environment if maintainers want hosted live checks. Pull requests never receive it.
