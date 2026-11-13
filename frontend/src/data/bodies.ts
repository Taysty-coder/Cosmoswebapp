/**
 * Sahnede odaklanılabilen gök cisimlerinin kimlikleri.
 *
 * Bu liste sözleşmenin parçasıdır: komut şeması (`commands/schema.ts`) ve
 * backend'deki tool tanımları aynı kimlikleri kullanır. Değiştirmeden önce
 * kullanıcıya sor.
 *
 * Gezegenlere ait bilimsel değerler (kaynaklarıyla) sonraki fazlarda bu
 * klasöre eklenecek; burada yalnızca kimlikler var.
 */
export const BODY_IDS = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
] as const

export type BodyId = (typeof BODY_IDS)[number]

export function isBodyId(value: unknown): value is BodyId {
  return typeof value === 'string' && (BODY_IDS as readonly string[]).includes(value)
}
