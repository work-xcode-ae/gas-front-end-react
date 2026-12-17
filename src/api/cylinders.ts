import { api, type Paged } from './client';

/** M-10: gas cylinders of restaurants — client for /api/cylinders. */
export interface CylinderPrice { id?: number; sizeId: number; size?: string; price: number; openingQty: number; held?: number }
export interface CylinderDeliveryRow {
  id: number; deliveryNo: string; deliveryDate: string; premisesId: number; premisesCode: string; premises?: string; vehicle?: string | null; driver?: string | null;
  receivedBy?: string | null; notes?: string | null; status: 'delivered' | 'cancelled'; lines: { sizeId: number; size?: string; delivered: number; returned: number; unitPrice: number }[];
  delivered: number; returned: number; amount: number; invoiceId?: number | null; invoiceNo?: string | null; invoiceTotal?: number | null; readyToInvoice: boolean;
}
export const cylindersApi = {
  prices: (premisesId: number) => api<{ premisesId: number; supplyMode: string; items: CylinderPrice[] }>(`/cylinders/prices/${premisesId}`),
  savePrices: (premisesId: number, rows: { sizeId: number; price: number; openingQty: number }[]) => api(`/cylinders/prices/${premisesId}`, { method: 'PUT', body: rows }),
  deliveries: (q: { premisesId?: number; readyOnly?: boolean; page?: number; pageSize?: number; search?: string }) => api<Paged<CylinderDeliveryRow>>('/cylinders/deliveries', { query: { ...q } }),
  deliver: (b: any) => api<{ id: number; deliveryNo: string }>('/cylinders/deliveries', { method: 'POST', body: b }),
  invoice: (id: number, issueDate?: string | null, notes?: string | null) =>
    api<{ id: number; invoiceNo: string; totalAmount: number }>(`/cylinders/deliveries/${id}/invoice`, { method: 'POST', body: { issueDate: issueDate ?? null, notes: notes ?? null } }),
  cancel: (id: number, reason: string) => api(`/cylinders/deliveries/${id}/cancel`, { method: 'POST', body: { reason } }),
};
