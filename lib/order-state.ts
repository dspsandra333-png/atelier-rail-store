import type { OrderState } from "@/types/store";

export const ORDER_STATES: OrderState[] = [
  "created",
  "payment_pending",
  "paid",
  "cod_confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
  "refunded",
];

const ALLOWED_TRANSITIONS: Record<OrderState, OrderState[]> = {
  created: ["payment_pending", "paid", "cod_confirmed", "cancelled"],
  payment_pending: ["paid", "cancelled"],
  paid: ["packed", "cancelled", "refunded"],
  cod_confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered"],
  delivered: ["return_requested"],
  cancelled: ["refunded"],
  return_requested: ["returned", "delivered"],
  returned: ["refunded"],
  refunded: [],
};

export function canTransitionOrderState(from: OrderState, to: OrderState): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function getAllowedNextOrderStates(from: OrderState): OrderState[] {
  return [...ALLOWED_TRANSITIONS[from]];
}

export function assertOrderTransition(from: OrderState, to: OrderState): void {
  if (!canTransitionOrderState(from, to)) {
    throw new Error(`Invalid order state transition from "${from}" to "${to}".`);
  }
}

