#requires -Version 7.4

Set-StrictMode -Version Latest

Describe 'Get-AzureDevQuadletUnitNames' -Tag 'Unit' {
  BeforeAll {
    $modulePath = Join-Path $PSScriptRoot '../../../../scripts/azure-dev/AzureDev.Podman.psm1'
    Import-Module $modulePath -Force -ErrorAction Stop
  }

  AfterAll {
    Get-Module 'AzureDev.Podman' -All | Remove-Module -Force
  }

  Context 'When the developer uses the optional capacity collector' {
    It 'Should identify the collector resources' {
      $value = Get-AzureDevQuadletUnitNames

      foreach ($resource in @(
        'krav-otel.network',
        'krav-otel-grafana.volume',
        'krav-otel-grafana.container',
        'krav-otel-loki.volume',
        'krav-otel-loki.container',
        'krav-otel-tempo.volume',
        'krav-otel-tempo.container',
        'krav-otel-prometheus.volume',
        'krav-otel-prometheus.container',
        'krav-otel-collector.container'
      )) {
        $value | Should-ContainCollection $resource
      }
    }
  }
}
