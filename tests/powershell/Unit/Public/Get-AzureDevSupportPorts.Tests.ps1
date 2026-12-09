#requires -Version 7.4

Set-StrictMode -Version Latest

Describe 'Get-AzureDevSupportPorts' -Tag 'Unit' {
  BeforeAll {
    $modulePath = Join-Path $PSScriptRoot '../../../../scripts/azure-dev/AzureDev.Podman.psm1'
    Import-Module $modulePath -Force -ErrorAction Stop
  }

  AfterAll {
    Get-Module 'AzureDev.Podman' -All | Remove-Module -Force
  }

  Context 'When the developer uses the optional capacity collector' {
    It 'Should identify the collector resources' {
      $value = Get-AzureDevSupportPorts

      $value.grafana | Should-Be '127.0.0.1:3300'
      $value.otlpGrpc | Should-Be '127.0.0.1:14317'
      $value.otlpHttp | Should-Be '127.0.0.1:14318'
    }
  }
}
