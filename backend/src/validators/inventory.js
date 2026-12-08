const { z } = require('zod');

const id = z.coerce.number().int().positive().max(4294967295);
const pageFields = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/)
  .refine((value) =>
    Number.isFinite(Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value)),
  );

const inventoryQuery = z
  .object({
    ...pageFields,
    search: z.string().trim().max(100).default(''),
    categoryId: id.optional(),
    status: z.enum(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']).optional(),
    is_active: z.enum(['0', '1', 'true', 'false']).optional(),
  })
  .strict();
const movementQuery = z
  .object({
    ...pageFields,
    productId: id.optional(),
    movementType: z
      .enum(['opening_stock', 'stock_in', 'stock_out', 'sale', 'return', 'adjustment', 'void'])
      .optional(),
    userId: id.optional(),
    from: date.optional(),
    to: date.optional(),
  })
  .strict()
  .refine(
    (v) =>
      !v.from ||
      !v.to ||
      Date.parse(v.from.length === 10 ? `${v.from}T00:00:00Z` : v.from) <=
        Date.parse(v.to.length === 10 ? `${v.to}T23:59:59Z` : v.to),
    'Invalid date range',
  );
const adjustment = z
  .object({
    productId: id,
    movementType: z.enum(['opening_stock', 'stock_in', 'stock_out', 'adjustment']),
    quantity: z.number().int().positive().max(2147483647),
    direction: z.enum(['increase', 'decrease']).optional(),
    reason: z.string().trim().min(1).max(5000),
    referenceNumber: z.string().trim().max(150).nullable().optional(),
    idempotencyKey: z.string().trim().min(8).max(100),
  })
  .strict()
  .refine(
    (v) => (v.movementType === 'adjustment' ? Boolean(v.direction) : v.direction === undefined),
    {
      message: 'Direction is required only for manual adjustments',
      path: ['direction'],
    },
  );

module.exports = { idParams: z.object({ id }), inventoryQuery, movementQuery, adjustment };
