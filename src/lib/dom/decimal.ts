/**
 * What a box for a plain decimal takes while it is typed in, such as a mark or a percentage: up to `wholeDigits`
 * digits, a point and two decimals. A key that would break that is not taken, so the box never holds a number the API
 * would refuse for its shape.
 */
export const decimalShape = (wholeDigits: number) => new RegExp(`^\\d{0,${wholeDigits}}(\\.\\d{0,2})?$`);
