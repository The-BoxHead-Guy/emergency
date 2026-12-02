/** Internal, English payment rail shared by the wizard and the destination API. */
export type CheckoutMethod = 'mobile_payment' | 'bank_transfer';

/** Checkout `payment.method` wire values accepted by the BFF. */
export type CheckoutWireMethod = 'pago_movil' | 'transferencia';
