import enMessages from '@/messages/en.json'
import svMessages from '@/messages/sv.json'

export const accessReviewPermissionLabels = {
  en: enMessages.admin.accessReview.permissionTypes,
  sv: svMessages.admin.accessReview.permissionTypes,
}

export function getAccessReviewPermissionLabel(
  permissionType: string,
  locale: 'en' | 'sv',
): string | undefined {
  const labels: Record<string, string> = accessReviewPermissionLabels[locale]
  return Object.hasOwn(labels, permissionType)
    ? labels[permissionType]
    : undefined
}
