import { SyntaxKind } from 'typescript/ast'
import { isJsxAttribute } from 'typescript/ast/is'
import { createScanner } from 'typescript/ast/scanner'
import { API } from 'typescript/sync'

export function withLintSourceFile(api, filePath, text, scriptKind, inspect) {
  using localApi = api ? undefined : new API()
  // The native API drops a leading BOM from the decoded text but counts it
  // in node positions. A space preserves both its width and its trivia role.
  const source = text.replace(/^\uFEFF/u, ' ')
  using retained = (api ?? localApi).createSourceFile(filePath, source, {
    scriptKind,
  })
  return inspect(retained.sourceFile)
}

export function getLintLiteralText(node, rawText = node.getText()) {
  // The decoder also consumes a BOM at the start of a decoded token segment.
  // Rescan possible occurrences so concatenation and literal offsets retain it.
  if (!rawText.includes('\uFEFF') && !rawText.includes('\\u')) return node.text
  const scanner = createScanner(false, undefined, rawText)
  if (isJsxAttribute(node.parent)) {
    scanner.scanJsxAttributeValue()
  } else if (scanner.scan() === SyntaxKind.CloseBraceToken) {
    scanner.reScanTemplateToken(false)
  }
  const value = scanner.getTokenValue()
  return value.includes('\uFEFF') ? value : node.text
}
