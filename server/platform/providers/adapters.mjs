import { requireThat } from '../http.mjs';

// Each adapter translates both directions. No provider-defined account or operator is trusted.
const action = (code, operations) => {
    requireThat(typeof code === 'string' && Object.hasOwn(operations, code));
    return operations[code];
};
function minor(text) {
    requireThat(typeof text === 'string' && /^\d{1,7}\.\d{2}$/.test(text));
    return Number(text.replace('.', ''));
}
export const adapters = {
    alpha: {
        game: 'roulette',
        normalize(body) {
            requireThat(body.gameCode === 'RLT01' && body.currency === 'CHIP');
            return {
                action: action(body.type, { BET: 'bet', WIN: 'settle', VOID: 'refund' }),
                reference: body.roundId,
                amount: body.value,
                transaction: body.transactionId,
            };
        },
        reply(result) {
            return { round: result.id, status: result.status };
        },
    },
    beta: {
        game: 'slots',
        normalize(body) {
            requireThat(body.product === 781 && body.unit === 'DEMO');
            return {
                action: action(body.operation, { DEBIT: 'bet', CREDIT: 'settle', ROLLBACK: 'refund' }),
                reference: body.spin,
                amount: minor(body.sum),
                transaction: body.ref,
            };
        },
        reply(result) {
            return { reference: result.id, state: result.status.toUpperCase() };
        },
    },
};
