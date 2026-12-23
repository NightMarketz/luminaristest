import { z } from 'zod';
import { ITableSchema } from '../models/DynamicTable.model';
import { createDocumentFormatRegistry, ENGINE_FORMATS, type DocumentFormatRegistry } from '../ports/DocumentFormatRegistry';
import { isValidDateOnly } from '../../../lib/dateOnly';
import { ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';

/** Data + hora sem `Z` nem offset (separador `T` ou espaço). */
const WALL_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/**
 * Texto que começa por um dia inexistente (`2027-02-30`). O `new Date` não o recusa: grava 2 de março. Tem de ser
 * conferido antes de converter, porque depois só resta uma data válida.
 */
const startsWithImpossibleDay = (v: unknown): boolean => {
  if (typeof v !== 'string') return false;
  const day = /^\d{4}-\d{2}-\d{2}/.exec(v.trim())?.[0];
  return day !== undefined && !isValidDateOnly(day);
};

const IMPOSSIBLE_DAY = { message: 'Data inexistente no calendário.' };

const UNKNOWN_FIELD_FORMAT = 'UNKNOWN_FIELD_FORMAT';

/**
 * Pure schema-validation engine for dynamic tables.
 *
 * Builds a Zod schema from an `ITableSchema` and validates record payloads against it.
 * Has NO dependency on the repository or policy. `DynamicTableService` delegates here (it is the
 * single implementation — the service keeps no copy).
 */
export class SchemaValidator {
  /**
   * `formats` são os formatos de documento além de `email`, `url` e `custom`, declarados pela borda do país e ligados
   * na factory. O padrão é o registro VAZIO: quem esquece de passar falha alto, em vez de depender de um país.
   */
  constructor(private readonly formats: DocumentFormatRegistry = createDocumentFormatRegistry([])) {}

  /**
   * Validates a data payload against the table schema. When `isPartial` is true (updates),
   * every field becomes optional so only the provided fields are checked — and field defaults are
   * NOT applied: Zod 4's `.partial()` still fills `.default()` for absent keys, which would reset
   * a field the update did not touch (#385, `DynamicTableService.partialUpdateDefaults.test.ts`).
   */
  public validateDataAgainstSchema(data: Record<string, unknown>, tableSchema: ITableSchema, isPartial = false) {
    try {
      let schema = this.buildZodSchema(tableSchema, !isPartial);
      if (isPartial) schema = schema.partial();
      return schema.parse(data);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const fieldErrors = error.flatten().fieldErrors;
        // Só nomes de campo: o payload pode carregar PII (C4 — camada de redação de logs).
        logger.debug('[SchemaValidator] Validation failed', {
          fieldCount: Object.keys(data || {}).length,
          fields: Object.keys(fieldErrors),
        });
        throw new ValidationError('Invalid data provided.', fieldErrors);
      }
      // Definição com formato que ninguém declara: o código e o nome do campo têm de chegar a quem gravou.
      if (error instanceof ValidationError && error.errorCode === UNKNOWN_FIELD_FORMAT) throw error;
      throw new ValidationError('Data validation failed.');
    }
  }

  /**
   * Compiles an `ITableSchema` into a Zod object schema, applying per-field type, format,
   * range and required/default/nullable rules. `applyDefaults=false` skips `.default()` (partial updates).
   */
  public buildZodSchema(tableSchema: ITableSchema, applyDefaults = true): z.ZodObject<z.ZodRawShape> {
    const shape: { [key: string]: z.ZodTypeAny } = {};
    if (!tableSchema || !Array.isArray(tableSchema.fields)) {
      throw new ValidationError('Invalid table schema definition.');
    }

    for (const field of tableSchema.fields) {
      let zodField: z.ZodTypeAny;
      const fieldType = field.type;
      // Falha fechada: sem isto o formato desconhecido gravaria qualquer valor, calado.
      if (field.format && !ENGINE_FORMATS.includes(field.format) && !this.formats.get(field.format)) {
        const message = `Formato desconhecido '${field.format}' no campo '${field.label || field.name}'.`;
        throw new ValidationError(message, { [field.name]: [message] }, UNKNOWN_FIELD_FORMAT);
      }

      switch (fieldType) {
        case 'textarea':
        case 'string': {
          let stringField = z.string();

          // First, apply generic validations that return a ZodString
          if (field.validation?.minLength !== undefined) {
            stringField = stringField.min(field.validation.minLength);
          }
          if (field.validation?.maxLength !== undefined) {
            stringField = stringField.max(field.validation.maxLength);
          }

          // Now, apply format-based validations which may return a ZodEffects
          let finalStringValidation: z.ZodTypeAny = stringField;
          if (field.format) {
            switch (field.format) {
              case 'email':
                finalStringValidation = stringField.email({ message: 'Formato de email inválido.' });
                break;
              case 'url':
                finalStringValidation = stringField.url({ message: 'Formato de URL inválido.' });
                break;
              case 'custom':
                if (field.regex) {
                  try {
                    const customRegex = new RegExp(field.regex);
                    finalStringValidation = stringField.regex(customRegex, { message: `O valor não corresponde ao formato exigido para o campo '${field.label || field.name}'.` });
                  } catch {
                    throw new ValidationError(`Regex inválida fornecida para o campo '${field.name}'.`);
                  }
                }
                break;
              default: {
                const documentFormat = this.formats.get(field.format);
                if (documentFormat) {
                  finalStringValidation = stringField.refine((v) => documentFormat.isValid(v), { message: documentFormat.message });
                }
              }
            }
          }

          zodField = finalStringValidation;
          break;
        }
        case 'number': {
          let numberField = z.coerce.number();
          if (field.validation?.minValue !== undefined) {
            numberField = numberField.min(field.validation.minValue);
          }
          if (field.validation?.maxValue !== undefined) {
            numberField = numberField.max(field.validation.maxValue);
          }
          zodField = numberField;
          break;
        }
        case 'boolean':
          zodField = z.boolean();
          break;
        case 'date':
          zodField = z
            .unknown()
            .refine((v) => !startsWithImpossibleDay(v), IMPOSSIBLE_DAY)
            .pipe(z.coerce.date());
          break;
        case 'datetime':
          // Hora de parede sem fuso ('2026-10-24T12:30') o `new Date` lê no fuso do processo: o instante gravado
          // dependeria do TZ do servidor. Rejeita (dono, 2026-10-24: "Rejeitar com 400"); com Z/offset, Date e epoch passam.
          zodField = z
            .unknown()
            .refine((v) => !(typeof v === 'string' && WALL_DATETIME.test(v.trim())), {
              message: 'Data/hora sem fuso horário: envie ISO 8601 com Z ou offset (ex.: 2026-10-24T15:30:00.000Z).',
            })
            .refine((v) => !startsWithImpossibleDay(v), IMPOSSIBLE_DAY)
            .pipe(z.coerce.date());
          break;
        case 'relation': {
          const base = z.string().cuid({ message: 'ID de relação inválido.' });
          if (field.relation?.allowMultiple) {
            zodField = z.array(base).min(1, { message: 'Selecione ao menos um item na relação.' });
          } else {
            zodField = base;
          }
          break;
        }
        case 'select':
          if (!field.options || field.options.length === 0) {
            throw new ValidationError(`O campo de seleção '${field.name}' não possui opções definidas no schema.`);
          }
          // Garante que o array de opções não esteja vazio para o z.enum
          zodField = z.enum(field.options as [string, ...string[]]);
          break;
        case 'json': {
          // Accept any JSON-compatible object
          zodField = z.any();
          break;
        }
        default:
          throw new ValidationError(`Tipo de campo desconhecido: ${field.type}`);
      }

      if (applyDefaults && field.defaultValue !== undefined) {
        zodField = zodField.default(field.defaultValue);
      }

      if (!field.required) {
        if (field.defaultValue === undefined) {
          zodField = zodField.optional();
        }
        zodField = zodField.nullable();
      }

      shape[field.name] = zodField;
    }
    return z.object(shape);
  }
}
