export const requiredProfileFields = ['Name', 'Birthday', 'Gender'] as const

export function surveyProfileFields(configured: string[] | null | undefined) {
  return [...new Set([...requiredProfileFields, ...(configured ?? []).filter(field => field !== 'Age' && field !== 'Email')])]
}
