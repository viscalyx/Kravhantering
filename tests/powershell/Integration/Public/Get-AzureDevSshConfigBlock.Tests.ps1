#requires -Version 7.4

Set-StrictMode -Version Latest

BeforeDiscovery {
  $script:integrationEnabled =
    [System.Environment]::GetEnvironmentVariable('KRAVHANTERING_PESTER_INTEGRATION') -ceq '1'
}

Describe 'Get-AzureDevSshConfigBlock' -Tag 'Integration' -Skip:(-not $script:integrationEnabled) {
  BeforeAll {
    $modulePath = Join-Path $PSScriptRoot '../../../../scripts/azure-dev/AzureDev.Ssh.psm1'
    Import-Module $modulePath -Force -ErrorAction Stop
  }

  AfterAll {
    Get-Module 'AzureDev.Ssh' -All | Remove-Module -Force
  }

  Context 'When a workstation connects to the capacity dashboard' {
    It 'Should generate a loopback Grafana tunnel accepted by OpenSSH' {
      $context = [System.Management.Automation.PSObject]@{
        Config = [System.Management.Automation.PSObject]@{
          SshPrivateKeyPath = Join-Path $TestDrive 'identity'
          SshKnownHostsPath = Join-Path $TestDrive 'known_hosts'
          SshHostAlias = 'test-vm'
        }
      }

      $block = Get-AzureDevSshConfigBlock -Context $context -HostName 'example.test'

      $configFile = Join-Path $TestDrive 'config'
      Set-Content -LiteralPath $configFile -Value $block
      $effective = & ssh -G -F $configFile test-vm 2>$null

      $LASTEXITCODE | Should-Be 0
      ($effective -join "`n") | Should-MatchString 'localforward \[127\.0\.0\.1\]:3300 \[127\.0\.0\.1\]:3300'
      ($effective -join "`n") | Should-NotMatchString 'localforward [^\r\n]*:1431[78]'
    }
  }
}
