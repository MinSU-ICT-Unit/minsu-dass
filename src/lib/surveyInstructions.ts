export function visibleSurveyInstructions(instructions: string | null | undefined) {
  if (instructions?.trimStart().startsWith('Read each statement and select how much it applied to you over the past week. There are no right or wrong answers.')) return ''
  return instructions
}
