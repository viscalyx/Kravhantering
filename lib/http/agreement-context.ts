import { z } from 'zod'
import {
  positiveIntegerSchema,
  readJsonWithSchema,
} from '@/lib/http/validation'

const agreementContextSchema = z
  .object({ agreementId: positiveIntegerSchema.optional() })
  .strict()

/** Case actions outside a specification view have no selected agreement. */
export async function readOptionalAgreementContext({
  request,
}: {
  request: Request
}) {
  // Node can supply an empty stream for a POST without a body.
  return readJsonWithSchema(request, agreementContextSchema, {
    allowEmptyObject: true,
  })
}
