// lib/types.ts
export interface Service {
  id: string;
  name: string;
  price: number;
  duration: number;
  salon_id: string;
}

export interface ServicePayload {
  name: string;
  price: number;
  duration: number;
  salon_id?: string;
}