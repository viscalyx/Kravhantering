#requires -Version 7.4

Set-StrictMode -Version Latest

Describe 'Get-AzureDevSshConfigBlock' -Tag 'Unit' {
  BeforeAll {
    $modulePath = Join-Path $PSScriptRoot '../../../../scripts/azure-dev/AzureDev.Ssh.psm1'
    Import-Module $modulePath -Force -ErrorAction Stop
  }

  AfterAll {
    Get-Module 'AzureDev.Ssh' -All | Remove-Module -Force
  }

  Context 'When a workstation connects to the capacity dashboard' {
    It 'Should forward Grafana over loopback and keep OTLP on the VM' {
      $context = [System.Management.Automation.PSObject]@{
        Config = [System.Management.Automation.PSObject]@{
          SshPrivateKeyPath = Join-Path $TestDrive 'identity'
          SshKnownHostsPath = Join-Path $TestDrive 'known_hosts'
          SshHostAlias = 'test-vm'
        }
      }

      $block = Get-AzureDevSshConfigBlock -Context $context -HostName 'example.test'

      $block | Should-MatchString '(?m)^    LocalForward 127\.0\.0\.1:3300 127\.0\.0\.1:3300\r?$'
      $block | Should-NotMatchString 'LocalForward [^\r\n]*:1431[78]'
    }
  }
}
