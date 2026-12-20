import { z } from 'zod';

export const serviceCategorySchema = z.enum(['Manicura', 'Peluquería']);

export const appointmentStatusSchema = z.enum([
  'Confirmado',
  'En Atención',
  'Completado',
  'Cancelado',
]);

export const transactionTypeSchema = z.enum(['Ingreso', 'Egreso']);

export const paymentMethodSchema = z.enum([
  'Efectivo',
  'Transferencia',
  'Tarjeta / Mercado Pago',
]);

export const transactionCategorySchema = z.enum([
  'Manicura',
  'Peluquería',
  'Insumos',
  'Otros',
  'Egreso',
]);

export const serviceInputSchema = z.object({
  name: z.string().trim().min(2, 'Ingresá un nombre de servicio'),
  category: serviceCategorySchema,
  price: z.coerce.number().int().min(0, 'El precio no puede ser negativo'),
  duration: z.coerce
    .number()
    .int()
    .min(15, 'La duración mínima es de 15 minutos'),
  desc: z.string().trim().max(300).optional().default(''),
});

export const clientInputSchema = z.object({
  name: z.string().trim().min(2, 'Ingresá nombre y apellido'),
  phone: z.string().trim().min(6, 'Ingresá un teléfono o WhatsApp válido'),
  instagram: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
});

export const appointmentInputSchema = z.object({
  clientId: z.string().min(1, 'Seleccioná una clienta'),
  serviceId: z.string().min(1, 'Seleccioná un servicio'),
  price: z.coerce.number().int().min(0, 'El precio no puede ser negativo'),
  duration: z.coerce.number().int().min(15, 'Duración mínima 15 min'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Horario inválido (HH:mm)'),
  professional: z.string().trim().min(2, 'Seleccioná una profesional'),
  status: appointmentStatusSchema.default('Confirmado'),
  notes: z.string().trim().max(500).optional().default(''),
});

export const appointmentStatusPatchSchema = z.object({
  status: appointmentStatusSchema,
});

export const checkoutInputSchema = z.object({
  amount: z.coerce.number().int().min(0, 'El monto debe ser mayor o igual a 0'),
  method: paymentMethodSchema,
});

export const transactionInputSchema = z.object({
  type: transactionTypeSchema,
  concept: z.string().trim().min(2, 'Ingresá un concepto'),
  amount: z.coerce.number().int().min(1, 'El monto debe ser mayor a 0'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  method: paymentMethodSchema,
  category: transactionCategorySchema.optional(),
});

export type ServiceFormInput = z.infer<typeof serviceInputSchema>;
export type ClientFormInput = z.infer<typeof clientInputSchema>;
export type AppointmentFormInput = z.infer<typeof appointmentInputSchema>;
export type CheckoutFormInput = z.infer<typeof checkoutInputSchema>;
export type TransactionFormInput = z.infer<typeof transactionInputSchema>;
