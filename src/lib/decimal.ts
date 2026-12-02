import Decimal from 'decimal.js';

// Precisão alta e arredondamento comercial: nada de float em conta de dinheiro.
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export default Decimal;
export const ZERO = new Decimal(0);
