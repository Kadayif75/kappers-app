// lib/types.ts
export interface Service extends ServicePayload {
  id: string;
  salon_id: string;
}

export interface ServicePayload {
  name: string;
  price: number;
  duration: number;
  description: string;
  active: boolean;
  reminder_days: number;
  employee_ids: string[];
}
