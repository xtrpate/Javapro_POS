const { z } = require('zod');

const decimalPrice = z
  .string()
  .trim()
  .regex(
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/,
    'Use a nonnegative amount with up to two decimal places',
  );
const categoryId = z.number().int().positive().max(4294967295).nullable();
const categoryFields = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(5000).nullable().default(null),
};
const categoryCreate = z
  .object({ ...categoryFields, isActive: z.boolean().default(true) })
  .strict();
const categoryUpdate = z
  .object({
    name: categoryFields.name.optional(),
    description: categoryFields.description.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const categoryStatus = z.object({ isActive: z.boolean() }).strict();

const productFields = {
  categoryId: categoryId.default(null),
  sku: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .transform((value) => value.toUpperCase())
    .pipe(z.string().max(100)),
  barcode: z.string().trim().max(100).nullable().default(null),
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(10000).nullable().default(null),
  unit: z.string().trim().min(1).max(50).default('piece'),
  costPrice: decimalPrice,
  sellingPrice: decimalPrice,
  reorderLevel: z.number().int().min(0).max(4294967295).default(5),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .url()
    .refine((value) => /^https?:\/\//i.test(value))
    .nullable()
    .default(null),
};
const productCreate = z.object({ ...productFields, isActive: z.boolean().default(true) }).strict();
const productUpdate = z
  .object({
    categoryId: productFields.categoryId.optional(),
    sku: productFields.sku.optional(),
    barcode: productFields.barcode.optional(),
    name: productFields.name.optional(),
    description: productFields.description.optional(),
    unit: productFields.unit.optional(),
    costPrice: productFields.costPrice.optional(),
    sellingPrice: productFields.sellingPrice.optional(),
    reorderLevel: productFields.reorderLevel.optional(),
    imageUrl: productFields.imageUrl.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const productStatus = z.object({ isActive: z.boolean() }).strict();
const listFields = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).default(''),
  is_active: z.enum(['0', '1', 'true', 'false']).optional(),
};
const categoryListQuery = z.object(listFields).strict();
const productListQuery = z
  .object({ ...listFields, categoryId: z.coerce.number().int().positive().optional() })
  .strict();
const idParams = z.object({ id: z.coerce.number().int().positive() });

module.exports = {
  categoryCreate,
  categoryUpdate,
  categoryStatus,
  productCreate,
  productUpdate,
  productStatus,
  categoryListQuery,
  productListQuery,
  idParams,
};
