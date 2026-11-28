import { z } from 'zod';

export const createEventSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title is too long'),
  description: z.string().trim().min(1, 'Description is required'),
  category: z.string().trim().min(1, 'Category is required').max(100, 'Category is too long'),
  date: z
    .string()
    .trim()
    .min(1, 'Date is required')
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Valid date is required'),
  location: z.string().trim().min(1, 'Location is required').max(255, 'Location is too long'),
  total_seats: z
    .number()
    .int('Total seats must be an integer')
    .positive('Total seats must be greater than 0'),
  price: z.number().nonnegative('Price must be 0 or greater'),
  organizer_id: z.number().int().positive().optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(200, 'Title is too long').optional(),
    description: z.string().trim().min(1, 'Description is required').optional(),
    category: z.string().trim().min(1, 'Category is required').max(100, 'Category is too long').optional(),
    date: z
      .string()
      .trim()
      .min(1, 'Date is required')
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Valid date is required')
      .optional(),
    location: z.string().trim().min(1, 'Location is required').max(255, 'Location is too long').optional(),
    total_seats: z
      .number()
      .int('Total seats must be an integer')
      .positive('Total seats must be greater than 0')
      .optional(),
    price: z.number().nonnegative('Price must be 0 or greater').optional(),
  })
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    message: 'At least one field is required to update',
  });

export type UpdateEventInput = z.infer<typeof updateEventSchema>;
