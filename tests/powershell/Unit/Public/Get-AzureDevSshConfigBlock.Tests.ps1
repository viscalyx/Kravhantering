#requires -Version 7.4

Set-StrictMode -Version Latest

Describe 'Get-AzureDevSshConfigBlock' -Tag 'Unit' {
  BeforeAll {
    $script:moduleName = 'AzureDev.Ssh'
    Import-Module (
      Join-Path $PSScriptRoot '../../../../scripts/azure-dev/AzureDev.Ssh.psm1'
    ) -Force -ErrorAction Stop
  }

  AfterAll {
    Get-Module $script:moduleName -All | Remove-Module -Force
  }

  Context 'When the workstation uses a custom SSH alias' {
    It 'Should reserve ports only for the direct VM alias' {
      $context = [System.Management.Automation.PSObject]@{
        Config = @{
          SshHostAlias = 'my-vm'
          SshPrivateKeyPath = Join-Path $TestDrive 'identity'
          SshKnownHostsPath = Join-Path $TestDrive 'known_hosts'
        }
      }

      $block = Get-AzureDevSshConfigBlock `
        -Context $context -HostName 'vm.example'
      $sections = $block -split '(?m)^Host '
      $sections.Count | Should-Be -Expected 3
      $vm = $sections[1] -split '\r?\n' | Where-Object { $_ }
      $container = $sections[2] -split '\r?\n' |
        Where-Object { $_ -and $_ -notmatch '^#' }

      $vm[0] | Should-BeString -Expected 'my-vm'
      $container[0] | Should-BeString -Expected 'my-vm-container'
      $forwards = $vm -match '^\s+LocalForward '
      $ports = @(3000, 3001, 4443, 1433, 8080, 18000, 9323, 51204)
      $expected = foreach ($port in $ports) {
        "    LocalForward 127.0.0.1:$port 127.0.0.1:$port"
      }
      ($forwards -join "`n") | Should-BeString -Expected ($expected -join "`n")

      $settings = $vm[1..($vm.Count - 1)] -notmatch '^\s+LocalForward '
      $containerSettings = $container[1..($container.Count - 1)]
      ($containerSettings -join "`n") |
        Should-BeString -Expected ($settings -join "`n") -CaseSensitive
    }
  }
}
