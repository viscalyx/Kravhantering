# Older Browser Compatibility

Kravhantering supports the latest stable releases of Chrome, Edge, Firefox,
and Safari. Compatibility fixes, legacy fallbacks, and upgrade warnings solely
for older browser versions are outside the project's scope.

## Why This Is Out of Scope

The supported browsers provide the Navigation API the requirement editor
uses to protect unsaved changes. Some devices can still receive security
updates while their browser remains below the supported version. Security
updates alone do not bring those browsers into the project's support scope.

When triaging a browser compatibility report, check whether the behavior
occurs in the latest stable release of the affected browser. Investigate
failures on those releases through the normal triage process.

## Prior Requests

- [#1402: Show a clear message when a browser lacks required navigation support](https://github.com/viscalyx/Kravhantering/issues/1402)
