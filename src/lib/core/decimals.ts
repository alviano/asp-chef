// Numbers of clingo 6 with clingo6/decimals.patch: integers without a limit, and exact decimals (1.5)

// a number, possibly a percentage: sign, digits before and after the point, exponent, %
const NUMBER = /^([-+]?)(?=\.?\d)(\d*)(?:\.(\d*))?(?:[eE]([-+]?\d{1,3}))?(%?)$/;
const MAX_DECIMALS = 30;    // of clingo 6 with decimals.patch

// The number of clingo that is written in the text, with all its digits (they would be lost in a number of Javascript).
// It is a decimal if there are digits after the point, or for the exponent or the percentage, also if its value is an integer:
// 341.0 is 341.0, 100% is 1.0. Undefined if the text is not a number.
export function text2number(text: string): string | undefined {
    const match = NUMBER.exec(text.trim());
    if (match === null) {
        return undefined;
    }
    const [, sign, before, after = '', exponent = '0', percentage] = match;
    let digits = BigInt(before + after);
    let decimals = after.length - Number(exponent) + (percentage ? 2 : 0);      // the number is digits / 10^decimals
    if (decimals < 0) {
        digits *= 10n ** BigInt(-decimals);
        decimals = 0;
    }
    if (decimals > MAX_DECIMALS) {
        const unit = 10n ** BigInt(decimals - MAX_DECIMALS);
        digits = (digits + unit / 2n) / unit;       // half away from zero, as @round
        decimals = MAX_DECIMALS;
    }
    const all = digits.toString().padStart(decimals + 1, '0');
    const integer = all.slice(0, all.length - decimals);
    const fraction = all.slice(all.length - decimals).replace(/0+$/, '');
    const is_decimal = after !== '' || percentage !== '' || decimals > 0;
    return (sign === '-' && digits !== 0n ? '-' : '') + integer + (is_decimal ? '.' + (fraction || '0') : '');
}

/** A number of Javascript as a term. `is_float`: it is a decimal also if it is an integer (3 is 3.0). */
export function number2term(value: number, is_float = false): string {
    const text = text2number(String(value));
    if (text === undefined) {
        return `real("${value}")`;     // Infinity and NaN: as those of @expr, they are not numbers of clingo
    }
    return is_float && !text.includes('.') ? `${text}.0` : text;
}

/** A number computed by Prolog or MiniZinc as a term: 15 digits, as for @expr, so that 0.1+0.2 is 0.3. */
export function computed2term(value: number, is_float = false): string {
    return Number.isInteger(value) || !Number.isFinite(value) ? number2term(value, is_float) :
        number2term(Number(value.toPrecision(15)), true);
}
