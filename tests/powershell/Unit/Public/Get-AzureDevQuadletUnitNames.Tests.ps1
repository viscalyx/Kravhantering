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

      $value | Should-ContainCollection 'krav-otel.container'
      $value | Should-ContainCollection 'krav-otel-data.volume'
    }
  }
}
