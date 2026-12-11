# Provision monitoring for a release

Use the Grafana files in the verified production deployment archive for
the version you deploy. Follow the
[archive verification procedure](release-artifact-and-image-verification.md)
before using these files.

## Provision Grafana

Import the dashboard and provision any applicable rules from the files
below. Use the data source UIDs in the files to bind them to your approved
receivers. Follow each monitoring procedure in the
[Operator Upgrade Notes](operator-upgrade-notes.md) for access, thresholds,
notification routing and verification.

<!-- markdownlint-disable MD013 -->

| Area | Dashboard | Alert rules |
| --- | --- | --- |
| Application access | [Access](../../dev/grafana/provisioning/dashboards/kravhantering-access.json) | [Access](../../dev/grafana/provisioning/alerting/access.yml) |
| Administration writes | [Administration](../../dev/grafana/provisioning/dashboards/kravhantering-administration.json) | [Administration](../../dev/grafana/provisioning/alerting/administration.yml) |
| AI controls | [AI controls](../../dev/grafana/provisioning/dashboards/kravhantering-ai-controls.json) | [AI controls](../../dev/grafana/provisioning/alerting/ai-controls.yml) |
| AI runs | [AI runs](../../dev/grafana/provisioning/dashboards/kravhantering-ai-runs.json) | [AI runs](../../dev/grafana/provisioning/alerting/ai-run.yml) |
| Capacity | [Capacity](../../dev/grafana/provisioning/dashboards/kravhantering-capacity-observability.json) | |
| CSP collector and edge | [CSP collector](../../dev/grafana/provisioning/dashboards/kravhantering-csp-collector.json) | |
| CSP reports | [Received CSP reports](../../dev/grafana/restricted-security/kravhantering-csp-security.json) | |
| Governance | [Protected governance](../../dev/grafana/private-dashboards/kravhantering-governance.json) | |
| HSA verification | [HSA](../../dev/grafana/provisioning/dashboards/kravhantering-hsa.json) | [HSA](../../dev/grafana/provisioning/alerting/hsa-verification.yml) |
| Interactive login | [Login](../../dev/grafana/provisioning/dashboards/kravhantering-interactive-login.json) | |
| MCP tools | [MCP](../../dev/grafana/provisioning/dashboards/kravhantering-mcp-tools.json) | [MCP](../../dev/grafana/provisioning/alerting/mcp-tools.yml) |
| Readiness and traffic | [Readiness](../../dev/grafana/provisioning/dashboards/kravhantering-readiness.json) | [Readiness](../../dev/grafana/provisioning/alerting/readiness.yml) |
| Reports and exports | [Reports](../../dev/grafana/provisioning/dashboards/kravhantering-reports.json) | [Generated output](../../dev/grafana/provisioning/alerting/generated-output.yml) |
| Requirement imports | [Imports](../../dev/grafana/provisioning/dashboards/kravhantering-imports.json) | [Imports](../../dev/grafana/provisioning/alerting/requirement-import.yml) |
| Requirements Library | [Library](../../dev/grafana/provisioning/dashboards/kravhantering-library.json) | [Library opening](../../dev/grafana/provisioning/alerting/requirements-library-opening.yml) |
| Scheduled cleanup | [Cleanup](../../dev/grafana/provisioning/dashboards/kravhantering-cleanup.json) | [Cleanup](../../dev/grafana/provisioning/alerting/cleanup.yml) |
| Security log delivery | | [Security log delivery](../../dev/grafana/provisioning/alerting/security-log-delivery.yml) |
| Specification, publication, review and stewardship writes | [Writes](../../dev/grafana/provisioning/dashboards/kravhantering-writes.json) | [Requirement publication](../../dev/grafana/provisioning/alerting/requirement-publication.yml) |

<!-- markdownlint-enable MD013 -->

Import the **Received CSP reports** and **Protected governance** dashboards
only into the Grafana instances approved for those signals. Use their private
data sources and verify access with each approved reader role.

Use **Administration** to verify saves for AI connections, attestations,
model revisions and run profiles. Select the matching operation and time
window. Compare the response and write outcomes. For a failed save, use the
support reference and UTC time to inspect the protected write diagnostic,
then check the saved configuration and the Action log before retrying.
Use **AI controls** for model verification and health probes.

## Prepare host tools

Use the release source for the host readiness monitor, cleanup monitor and
platform logging service. The `commitSha` in the verified archive's
`DEPLOYMENT-MANIFEST.json` identifies the exact source. Set `BUNDLE` to the
absolute path to the extracted bundle and `RELEASE_SOURCE` to a new checkout
directory.

```bash
release_commit=$(jq -er '.commitSha' "$BUNDLE/DEPLOYMENT-MANIFEST.json")
git clone --no-checkout https://github.com/viscalyx/Kravhantering.git \
  "$RELEASE_SOURCE"
git -C "$RELEASE_SOURCE" checkout --detach "$release_commit"
```

Use the Node major version in the checkout's `.nvmrc`. Install the locked
dependencies with `npm --prefix "$RELEASE_SOURCE" ci --omit=dev` for the
readiness and cleanup monitors. Set the source checkout as the working
directory for each host tool when running its procedure.

For a disconnected environment, prepare the exact checkout, Node runtime
and monitor dependencies on a connected host with the same operating
system and architecture. Transfer them with the deployment archive using
the site's approved process. Use the same checkout to read linked
architecture and developer references when needed.
