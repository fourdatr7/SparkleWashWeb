import {z} from 'zod';
export const serviceSchema=z.object({name:z.string().trim().min(2).max(120),description:z.string().trim().max(500),duration_min:z.number().int().min(1).max(1440),price_minor:z.number().int().min(0).max(100000000),currency:z.literal('INR'),waterless:z.boolean(),active:z.boolean()}).strict();
