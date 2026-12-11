Set-StrictMode -Version Latest

function Get-AzureDevQuadletUnitNames {
  [CmdletBinding()]
  param()

  return @(
    'krav-support.network',
    'krav-sqlserver.volume',
    'krav-hsa-mtls-state.volume',
    'krav-hsa-mtls-kong.volume',
    'krav-hsa-mtls-adapter.volume',
    'krav-hsa-mtls-mock.volume',
    'krav-db.container',
    'krav-idp.container',
    'krav-otel.network',
    'krav-otel-grafana.volume',
    'krav-otel-grafana.container',
    'krav-otel-loki.volume',
    'krav-otel-loki.container',
    'krav-otel-tempo.volume',
    'krav-otel-tempo.container',
    'krav-otel-prometheus.volume',
    'krav-otel-prometheus.container',
    'krav-otel-collector.container',
    'krav-hsa-mtls-provisioner.container',
    'krav-hsa-directory-mock.container',
    'krav-hsa-person-lookup-adapter.container',
    'krav-kong.container'
  )
}

function Get-AzureDevSupportPorts {
  [CmdletBinding()]
  param()

  return [ordered]@{
    sqlServer = '127.0.0.1:1433'
    keycloak = '127.0.0.1:8080'
    grafana = '127.0.0.1:3300'
    otlpGrpc = '127.0.0.1:14317'
    otlpHttp = '127.0.0.1:14318'
    kongProxy = '127.0.0.1:18443'
  }
}

function Test-AzureDevLoopbackBinding {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)]
    [string]$PublishPort
  )

  if ($PublishPort -notmatch '^127\.0\.0\.1:\d+:\d+$') {
    throw "Support-service ports must bind to loopback only: $PublishPort"
  }
  return $true
}

Export-ModuleMember -Function `
  Get-AzureDevQuadletUnitNames, `
  Get-AzureDevSupportPorts, `
  Test-AzureDevLoopbackBinding
