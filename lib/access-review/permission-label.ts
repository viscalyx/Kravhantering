import enMessages from '@/messages/en.json'
import svMessages from '@/messages/sv.json'

export function getAccessReviewPermissionLabel(
  permissionType: string,
  locale: 'en' | 'sv',
): string | undefined {
  const labels: Record<string, string> =
    locale === 'en'
      ? enMessages.admin.accessReview.permissionTypes
      : svMessages.admin.accessReview.permissionTypes
  return Object.hasOwn(labels, permissionType)
    ? labels[permissionType]
    : undefined
}
