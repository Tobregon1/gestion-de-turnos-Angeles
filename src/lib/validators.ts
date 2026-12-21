import { z } from 'zod';

export const serviceCategorySchema = z.enum(['Manicura', 'Peluquería']);

export const userRoleSchema = z.enum([
  'admin',
  'manicurista',
  'peluquera',
  'ambos',
]);

export const appointmentStatusSchema = z.enum([
  'Confirmado',
  'En Atención',
  'Completado',
  'Cancelado',
  'No asistió',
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

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'El usuario debe tener al menos 3 caracteres')
  .max(32, 'El usuario no puede superar 32 caracteres')
  .regex(
    /^[a-z0-9._-]+$/,
    'Solo se permiten letras minúsculas, números, punto, guión o guión bajo'
  );

export const loginInputSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .transform((val) => val.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .pipe(z.string().min(2, 'Ingresá tu nombre de usuario')),
  password: z.string().min(1, 'Ingresá tu contraseña'),
});

export const createUserInputSchema = z.object({
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Ingresá un nombre visible')
    .max(60, 'El nombre no puede superar 60 caracteres'),
  password: z
    .string()
    .min(4, 'La contraseña debe tener al menos 4 caracteres')
    .max(72, 'La contraseña es demasiado larga'),
  role: userRoleSchema,
  active: z.boolean().default(true),
});

export const updateUserInputSchema = z.object({
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Ingresá un nombre visible')
    .max(60, 'El nombre no puede superar 60 caracteres'),
  password: z
    .string()
    .max(72, 'La contraseña es demasiado larga')
    .optional()
    .default('')
    .refine(
      (val) => val.length === 0 || val.length >= 4,
      'Si cambiás la contraseña, debe tener al menos 4 caracteres'
    ),
  role: userRoleSchema,
  active: z.boolean().default(true),
});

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

export const appointmentInputSchema = z
  .object({
    clientId: z.string().min(1, 'Seleccioná una clienta'),
    serviceId: z.string().min(1, 'Seleccioná un servicio'),
    price: z.coerce.number().int().min(0, 'El precio no puede ser negativo'),
    deposit: z.coerce
      .number()
      .int()
      .min(0, 'La seña no puede ser negativa')
      .optional()
      .default(0),
    depositMethod: paymentMethodSchema.nullable().optional().default(null),
    duration: z.coerce.number().int().min(15, 'Duración mínima 15 min'),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'Horario inválido (HH:mm)'),
    professional: z.string().trim().min(2, 'Seleccioná una profesional'),
    status: appointmentStatusSchema.default('Confirmado'),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .refine((data) => data.deposit <= data.price, {
    message: 'La seña no puede superar el precio del turno',
  })
  .transform((data) => ({
    ...data,
    depositMethod:
      data.deposit > 0 ? (data.depositMethod ?? 'Transferencia') : null,
  }));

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

export const publicBookingItemSchema = z.object({
  serviceId: z.string().min(1, 'Seleccioná un servicio'),
  professional: z.string().trim().min(2, 'Seleccioná una profesional'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Horario inválido (HH:mm)'),
});

export const publicBookingCreateSchema = z.object({
  serviceId: z.string().min(1, 'Seleccioná un servicio'),
  professional: z.string().trim().min(2, 'Seleccioná una profesional'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Horario inválido (HH:mm)'),
  clientName: z
    .string()
    .trim()
    .min(2, 'Ingresá tu nombre y apellido')
    .max(80, 'El nombre es demasiado largo'),
  phone: z
    .string()
    .trim()
    .min(6, 'Ingresá un número de WhatsApp o teléfono válido')
    .max(30, 'Número de teléfono demasiado largo'),
  instagram: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const publicBookingComboCreateSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  items: z
    .array(publicBookingItemSchema)
    .min(1, 'Seleccioná al menos un servicio')
    .max(2, 'Podés combinar hasta 2 servicios por reserva'),
  clientName: z
    .string()
    .trim()
    .min(2, 'Ingresá tu nombre y apellido')
    .max(80, 'El nombre es demasiado largo'),
  phone: z
    .string()
    .trim()
    .min(6, 'Ingresá un número de WhatsApp o teléfono válido')
    .max(30, 'Número de teléfono demasiado largo'),
  instagram: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const publicBookingRequestSchema = z.union([
  publicBookingComboCreateSchema,
  publicBookingCreateSchema,
]);

export const publicBookingLookupSchema = z.object({
  bookingCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, 'Ingresá tu código de reserva (ej. ANG-7K4M)')
    .max(20, 'Código de reserva inválido'),
  phone: z
    .string()
    .trim()
    .min(6, 'Ingresá tu WhatsApp o teléfono')
    .max(30, 'Número de teléfono inválido'),
});

export const publicBookingCancelSchema = publicBookingLookupSchema;

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const dayScheduleSchema = z
  .object({
    enabled: z.boolean(),
    start: z
      .string()
      .regex(hhmmRegex, 'Horario de apertura inválido (HH:mm)'),
    end: z.string().regex(hhmmRegex, 'Horario de cierre inválido (HH:mm)'),
  })
  .refine((day) => !day.enabled || day.end > day.start, {
    message: 'El horario de cierre debe ser posterior al de apertura',
  });

export const weeklyScheduleSchema = z
  .object({
    minSlotMinutes: z.coerce
      .number()
      .int()
      .min(15, 'La duración mínima de turno es 15 minutos')
      .max(180, 'La duración mínima no puede superar 180 minutos'),
    days: z.object({
      '0': dayScheduleSchema,
      '1': dayScheduleSchema,
      '2': dayScheduleSchema,
      '3': dayScheduleSchema,
      '4': dayScheduleSchema,
      '5': dayScheduleSchema,
      '6': dayScheduleSchema,
    }),
  })
  .refine((s) => Object.values(s.days).some((day) => day.enabled), {
    message: 'Debe quedar al menos un día laboral habilitado',
  });

export const blockedDateInputSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  professional: z
    .string()
    .trim()
    .max(60, 'Profesional inválida')
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  reason: z
    .string()
    .trim()
    .max(120, 'El motivo no puede superar 120 caracteres')
    .optional()
    .default(''),
});

export type LoginFormInput = z.infer<typeof loginInputSchema>;
export type CreateUserFormInput = z.infer<typeof createUserInputSchema>;
export type UpdateUserFormInput = z.infer<typeof updateUserInputSchema>;
export type ServiceFormInput = z.infer<typeof serviceInputSchema>;
export type ClientFormInput = z.infer<typeof clientInputSchema>;
export type AppointmentFormInput = z.infer<typeof appointmentInputSchema>;
export type CheckoutFormInput = z.infer<typeof checkoutInputSchema>;
export type TransactionFormInput = z.infer<typeof transactionInputSchema>;
export type PublicBookingItemInput = z.infer<typeof publicBookingItemSchema>;
export type PublicBookingCreateInput = z.infer<
  typeof publicBookingCreateSchema
>;
export type PublicBookingComboCreateInput = z.infer<
  typeof publicBookingComboCreateSchema
>;
export type PublicBookingRequestInput = z.infer<
  typeof publicBookingRequestSchema
>;
export type PublicBookingLookupInput = z.infer<
  typeof publicBookingLookupSchema
>;
export type WeeklyScheduleInput = z.infer<typeof weeklyScheduleSchema>;
export type BlockedDateFormInput = z.infer<typeof blockedDateInputSchema>;
