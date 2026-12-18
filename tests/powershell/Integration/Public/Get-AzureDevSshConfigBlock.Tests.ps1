#requires -Version 7.4

Set-StrictMode -Version Latest

BeforeDiscovery {
  $script:integrationEnabled =
    [System.Environment]::GetEnvironmentVariable(
      'KRAVHANTERING_PESTER_INTEGRATION',
      'Process'
    ) -ceq '1'
}

Describe `
  'Get-AzureDevSshConfigBlock' `
  -Tag 'Integration' `
  -Skip:(-not $script:integrationEnabled) {
  BeforeAll {
    $script:moduleName = 'AzureDev.Ssh'
    $PSDefaultParameterValues = @{
      'Mock:ModuleName' = $script:moduleName
    }
    $script:repositoryRoot = [System.IO.Path]::GetFullPath(
      (Join-Path $PSScriptRoot '../../../..')
    )
    Import-Module (
      Join-Path $script:repositoryRoot 'scripts/azure-dev/AzureDev.Ssh.psm1'
    ) -Force -ErrorAction Stop
    Mock -CommandName Get-AzureDevSshConfigPath -MockWith {
      Join-Path $TestDrive 'config'
    }
  }

  AfterAll {
    Get-Module $script:moduleName -All | Remove-Module -Force
  }

  Context 'When applying the preview over an existing managed block' {
    It 'Should update both aliases once and preserve unrelated hosts' {
      $context = [System.Management.Automation.PSObject]@{
        Yes = $false
        Apply = $true
        Config = @{
          SshHostAlias = 'kravhantering-azure-dev'
          SshPrivateKeyPath = Join-Path $TestDrive 'identity'
          SshKnownHostsPath = Join-Path $TestDrive 'known_hosts'
        }
      }
      $path = Join-Path $TestDrive 'config'
      $original = @(
        'Host before'
        '# >>> kravhantering-azure-dev managed'
        'Host kravhantering-azure-dev'
        '    HostName old.example'
        '# <<< kravhantering-azure-dev managed'
        'Host after'
      )
      Set-Content -LiteralPath $path -Value $original
      $parameters = @{ Context = $context; HostName = 'new.example' }

      $preview = Get-AzureDevSshConfigBlock @parameters
      $null = Set-AzureDevManagedSshConfig @parameters
      $null = Set-AzureDevManagedSshConfig @parameters

      $preview.Contains('Host kravhantering-azure-dev-container') |
        Should-BeTrue
      [regex]::Matches($preview, '(?m)^    HostName new\.example\r?$').Count |
        Should-Be -Expected 2
      $expected = @('Host before', $preview, 'Host after') -join `
        [Environment]::NewLine
      $actual = (Get-Content -LiteralPath $path -Raw).TrimEnd()
      $actual | Should-BeString -Expected $expected -CaseSensitive
    }
  }
}
